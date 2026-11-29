import type { EventBus } from '../../domain/events';
import { placeModuleAudios } from '../../domain/audio-placement';
import { placeCourseFiles } from '../../domain/course-files';
import { organize, type OrganizePlan } from '../../domain/organization';
import type { IndexingStore, ManifestLoader } from '../../domain/ports';
import type { DiscoveredFile } from '../../domain/types';

export interface ApplyOrganizationDependencies {
  store: IndexingStore;
  events: EventBus;
  manifestLoader?: ManifestLoader;
  tracks: { execute(sourceId: string, plan: OrganizePlan): void };
}

/**
 * Rebuilds the logical course tree (collections → courses → sections → modules →
 * lessons → documents, module audios) from the discovered files and the optional
 * `.midoteca/course.json` manifest, then links subtitle tracks. Everything is
 * written in a single transaction.
 */
export class ApplyOrganization {
  constructor(private readonly deps: ApplyOrganizationDependencies) {}

  async execute(
    sourceId: string,
    source: { id: string; rootPath: string; libraryType: 'course' | 'movie' },
    discovered: DiscoveredFile[],
  ): Promise<void> {
    const { store, manifestLoader } = this.deps;
    const plan = organize(discovered, {
      rootLabel: source.rootPath.split('/').pop() || source.rootPath,
      libraryType: source.libraryType,
    });

    const manifests = new Map<string, Awaited<ReturnType<ManifestLoader['load']>>>();
    if (manifestLoader) {
      for (const course of plan.courses) {
        const dir =
          course.relativePath === ''
            ? source.rootPath
            : joinPath(source.rootPath, course.relativePath);
        manifests.set(course.relativePath, await manifestLoader.load(dir));
      }
    }

    store.transaction(() => {
      const collectionIds = new Map<string, string>();
      const moduleIds = new Map<string, string>();
      const courseIds = new Map<string, string>();
      for (const collection of plan.collections) {
        const result = store.upsertCollection({
          sourceId,
          relativePath: collection.relativePath,
          detectedTitle: collection.title,
          sortOrder: collection.order,
        });
        collectionIds.set(collection.relativePath, result.id);
      }

      for (const course of plan.courses) {
        const manifest = manifests.get(course.relativePath) ?? null;
        const courseResult = store.upsertCourse({
          sourceId,
          relativePath: course.relativePath,
          detectedTitle: course.title,
          manifestTitle: manifest?.course?.title ?? null,
          collectionId:
            course.collectionPath !== null
              ? (collectionIds.get(course.collectionPath) ?? null)
              : null,
          category: course.category,
          provider: course.provider,
        });
        courseIds.set(course.relativePath, courseResult.id);
        this.deps.events.emit('course:organized', {
          courseId: courseResult.id,
          sourceId,
          relativePath: course.relativePath,
          created: courseResult.created,
        });

        store.adoptMovedLessons(
          courseResult.id,
          course.sections.flatMap((section) =>
            section.modules.flatMap((module) =>
              module.lessons.map((lesson) => ({
                relativePath: lesson.relativePath,
                mediaFileIds: lesson.videos.flatMap(
                  (video) => store.findMediaByPath(sourceId, video)?.id ?? [],
                ),
              })),
            ),
          ),
        );

        for (const section of course.sections) {
          const sectionResult = store.upsertSection({
            courseId: courseResult.id,
            relativePath: section.relativePath,
            detectedTitle: section.title,
            sortOrder: section.order,
          });

          for (const module of section.modules) {
            // The user (or an applied AI suggestion) already placed every lesson
            // of this not-yet-catalogued module elsewhere: recreating it would
            // only bring back an empty module and duplicate its materials.
            if (
              module.lessons.length > 0 &&
              !store.hasModule(courseResult.id, module.relativePath) &&
              module.lessons.every((lesson) =>
                store.isLessonPinned(courseResult.id, lesson.relativePath),
              )
            ) {
              continue;
            }
            const moduleResult = store.upsertModule({
              courseId: courseResult.id,
              sectionId: sectionResult.id,
              relativePath: module.relativePath,
              detectedTitle: module.title,
              manifestTitle: manifest?.modules?.[module.relativePath]?.title ?? null,
              sortOrder: module.order,
            });
            moduleIds.set(module.relativePath, moduleResult.id);

            for (const lesson of module.lessons) {
              const lessonResult = store.upsertLesson({
                courseId: courseResult.id,
                moduleId: moduleResult.id,
                relativePath: lesson.relativePath,
                detectedTitle: lesson.title,
                manifestTitle: manifest?.lessons?.[lesson.relativePath]?.title ?? null,
                sortOrder: lesson.order,
              });
              for (const videoPath of lesson.videos) {
                const media = store.findMediaByPath(sourceId, videoPath);
                if (media) {
                  store.linkLessonMedia(lessonResult.id, media.id, 'primary');
                }
              }
            }

            for (const document of module.documents) {
              const media = store.findMediaByPath(sourceId, document.relativePath);
              if (!media) continue;
              const docResult = store.upsertDocument({
                mediaFileId: media.id,
                detectedTitle: document.title,
              });
              store.linkDocument({
                documentId: docResult.id,
                moduleId: moduleResult.id,
              });
            }
          }
        }

        store.removeEmptyDetectedModules(
          courseResult.id,
          course.sections.flatMap((section) => section.modules.map((m) => m.relativePath)),
        );
        store.removeLessonsWithoutVideo(
          courseResult.id,
          course.sections.flatMap((section) =>
            section.modules.flatMap((module) =>
              module.lessons.map((lesson) => lesson.relativePath),
            ),
          ),
        );
        store.removeEmptyAiModules(courseResult.id);

        for (const document of course.documents) {
          const media = store.findMediaByPath(sourceId, document.relativePath);
          if (!media) continue;
          const docResult = store.upsertDocument({
            mediaFileId: media.id,
            detectedTitle: document.title,
          });
          store.linkDocument({
            documentId: docResult.id,
            courseId: courseResult.id,
          });
        }
      }

      // Courses the new plan absorbed (e.g. module folders once indexed as
      // courses) give their progress to the new lessons and leave the catalog.
      store.retireAbsorbedCourses(
        sourceId,
        plan.courses.map((course) => course.relativePath),
      );

      for (const document of plan.looseDocuments) {
        const media = store.findMediaByPath(sourceId, document.relativePath);
        if (!media) continue;
        store.upsertDocument({
          mediaFileId: media.id,
          detectedTitle: document.title,
        });
      }

      this.linkModuleAudios(sourceId, discovered, moduleIds);
      this.linkCourseFiles(sourceId, discovered, courseIds, moduleIds);
      this.deps.tracks.execute(sourceId, plan);
    });
  }

  /** Every unsupported file is listed in its module, or at course level. */
  private linkCourseFiles(
    sourceId: string,
    discovered: readonly DiscoveredFile[],
    courseIds: ReadonlyMap<string, string>,
    moduleIds: ReadonlyMap<string, string>,
  ): void {
    const others = discovered.filter((file) => file.kind === 'other');
    const links = placeCourseFiles(others, [...moduleIds.keys()], [...courseIds.keys()]).flatMap(
      (placed) => {
        const media = this.deps.store.findMediaByPath(sourceId, placed.relativePath);
        const courseId = courseIds.get(placed.coursePath);
        if (!media || !courseId) return [];
        const moduleId =
          placed.modulePath === null ? null : (moduleIds.get(placed.modulePath) ?? null);
        return [
          {
            mediaFileId: media.id,
            courseId,
            moduleId,
            fileName: placed.fileName,
            extension: placed.extension,
            sortOrder: placed.order,
          },
        ];
      },
    );
    this.deps.store.replaceCourseFiles(sourceId, links);
  }

  /** Each audio goes to the module folder that contains it (rebuilt on every scan). */
  private linkModuleAudios(
    sourceId: string,
    discovered: readonly DiscoveredFile[],
    moduleIds: ReadonlyMap<string, string>,
  ): void {
    const audios = discovered.filter((file) => file.kind === 'audio');
    const links = placeModuleAudios(audios, [...moduleIds.keys()]).flatMap((placed) => {
      const media = this.deps.store.findMediaByPath(sourceId, placed.relativePath);
      const moduleId = moduleIds.get(placed.modulePath);
      return media && moduleId
        ? [{ mediaFileId: media.id, moduleId, title: placed.title, sortOrder: placed.order }]
        : [];
    });
    this.deps.store.replaceModuleAudios(sourceId, links);
  }
}

function joinPath(root: string, relative: string): string {
  const separator = root.endsWith('/') ? '' : '/';
  return `${root}${separator}${relative}`;
}
