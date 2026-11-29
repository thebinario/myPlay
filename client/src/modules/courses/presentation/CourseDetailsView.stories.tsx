import type { Meta, StoryObj } from '@storybook/react';
import { expect, within } from 'storybook/test';
import { CourseDetailsView } from '@/modules/courses/presentation/CourseDetailsView';
import { MOCK_COURSES } from '@/modules/library/infrastructure/mock-library-repository';
import { MOCK_COLLECTION_COURSES } from '@/modules/library/infrastructure/mock-collections';
import { Course } from '@/core/domain/library';

const baseCourse = MOCK_COURSES[0];

const emptyCourse: Course = {
  ...baseCourse,
  id: 'course-empty',
  title: 'Curso sem módulos',
  description: 'Exemplo de curso ainda sem conteúdo cadastrado.',
  modules: [],
  totalDuration: 0,
  progress: 0,
};

const completedCourse: Course = {
  ...baseCourse,
  id: 'course-completed',
  title: 'Curso 100% concluído',
  progress: 100,
  modules: baseCourse.modules.map((module) => ({
    ...module,
    lessons: module.lessons.map((lesson) => ({ ...lesson, completed: true })),
  })),
};

const meta: Meta<typeof CourseDetailsView> = {
  title: 'Course/CourseDetailsView',
  component: CourseDetailsView,
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    controls: { sortBy: ['required', 'default'] },
    background: { default: '#0D111B' },
  },
  argTypes: {
    course: { control: false },
    onBack: { action: 'back' },
    onToggleLesson: { action: 'toggle-lesson' },
    onPlayLesson: { action: 'play-lesson' },
    onOpenMaterial: { action: 'open-material' },
    onOpenDocument: { action: 'open-document' },
    onToggleDocumentRead: { action: 'toggle-document-read' },
    onEditCourse: { action: 'edit-course' },
  },
};

export default meta;
type Story = StoryObj<typeof CourseDetailsView>;

const defaultArgs = {
  course: baseCourse,
  onBack: () => {},
  onToggleLesson: () => {},
};

export const Default: Story = {
  args: {
    ...defaultArgs,
  },
};

export const NoModules: Story = {
  args: {
    ...defaultArgs,
    course: emptyCourse,
  },
};

export const FullyCompleted: Story = {
  args: {
    ...defaultArgs,
    course: completedCourse,
  },
};

/** Curso com seções: os módulos aparecem agrupados sob cada seção. */
export const ComSecoes: Story = {
  args: {
    ...defaultArgs,
    course: MOCK_COLLECTION_COURSES.find((course) => course.id === 'course-unico')!,
  },
};

const courseWithFiles: Course = {
  ...baseCourse,
  id: 'course-files',
  title: 'Curso com áudios e arquivos sem suporte',
  otherFiles: [
    {
      id: 'f-root',
      fileName: 'senha rest.txt',
      extension: '.txt',
      sizeBytes: 120,
      supported: false,
    },
  ],
  modules: baseCourse.modules.map((module, index) =>
    index === 0
      ? {
          ...module,
          audioCount: 3,
          otherFiles: [
            {
              id: 'f-zip',
              fileName: 'Footprint.zip',
              extension: '.zip',
              sizeBytes: 5_400_000,
              supported: false,
            },
            {
              id: 'f-xlsx',
              fileName: 'Planilha de Valuation.xlsx',
              extension: '.xlsx',
              sizeBytes: 48_000,
              supported: false,
            },
          ],
        }
      : module,
  ),
};

/**
 * Todo arquivo das pastas aparece: o cabeçalho do módulo conta os áudios e os
 * arquivos sem suporte, que ficam listados (sem abrir) ao fim do módulo.
 */
export const ComAudiosEArquivosSemSuporte: Story = {
  args: { ...defaultArgs, course: courseWithFiles },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(canvas.getByText(/3 áudios · 3 arquivos sem suporte/)).toBeInTheDocument();
    const rows = await canvas.findAllByTestId('unsupported-file');
    await expect(rows.map((row) => row.textContent)).toEqual([
      expect.stringContaining('Footprint.zip'),
      expect.stringContaining('Planilha de Valuation.xlsx'),
      expect.stringContaining('senha rest.txt'),
    ]);
    await expect(rows[0]).toHaveTextContent('Sem suporte');
  },
};
