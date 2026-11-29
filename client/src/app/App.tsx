import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Sidebar } from '@/modules/home/presentation/Sidebar';
import { LibraryView } from '@/modules/library/presentation/LibraryView';
import { CourseDetailsView } from '@/modules/courses/presentation/CourseDetailsView';
import { CourseEditorView } from '@/modules/courses/presentation/CourseEditorView';
import { VideoPlayerView } from '@/modules/player/presentation/views/VideoPlayerView';
import { MoviePlayerView } from '@/modules/player/presentation/views/MoviePlayerView';
import { MiniPlayer } from '@/modules/player/presentation/views/MiniPlayer';
import { PdfViewer } from '@/modules/documents/presentation/PdfViewer';
import { HomeView } from '@/modules/home/presentation/HomeView';
import { SearchView } from '@/modules/search/presentation/SearchView';
import { SettingsView } from '@/modules/settings/presentation/views/SettingsView';
import { StudyView } from '@/modules/study/presentation/views/StudyView';
import { NavigationTab, Course } from '@/core/domain/library';
import { useLibrary } from '@/modules/library/presentation/LibraryProvider';
import { LibrarySourcesPanel } from '@/modules/sources/presentation/components/LibrarySourcesPanel';
import { DuplicateGroupsPanel } from '@/modules/library/presentation/components/DuplicateGroupsPanel';
import { LocalAiPanel } from '@/modules/settings/presentation/components/LocalAiPanel';
import { AssistantPanel } from '@/modules/assistant/presentation/AssistantPanel';
import { OnboardingView } from '@/modules/onboarding/presentation/views/OnboardingView';
import { useLibrarySources } from '@/modules/sources/presentation/hooks/useLibrarySources';
import { useImportFlow } from '@/modules/sources/presentation/hooks/useImportFlow';
import { useOnboarding } from '@/modules/onboarding/presentation/hooks/useOnboarding';
import { ActivityCenter } from '@/modules/activity/presentation/ActivityCenter';
import { useActivity } from '@/modules/activity/presentation/ActivityProvider';
import { useSidebarCollapsed } from '@/modules/home/presentation/hooks/useSidebarCollapsed';

type PlayerSnapshot = { currentTime: number; isPlaying: boolean };

interface PlaybackSession {
  kind: 'lesson' | 'movie';
  courseId?: string;
  lessonId?: string;
  movieId?: string;
  time: number;
  isPlaying: boolean;
}

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>('home');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [selectedDocPage, setSelectedDocPage] = useState<number | undefined>(undefined);
  const [selectedMovieId, setSelectedMovieId] = useState<string | null>(null);
  const documentReturnTab = useRef<NavigationTab>('library');
  const sidebar = useSidebarCollapsed();
  const activity = useActivity();

  // Catálogo: fonte única de verdade (repositório + assinatura de mudanças)
  const { repository, items, courses, movies, documents, collections } = useLibrary();
  const docs = documents;

  // Fontes + importação (contexto `sources`) e primeiro acesso (contexto `onboarding`).
  const sourcesViewModel = useLibrarySources();
  const importFlow = useImportFlow();
  const onboarding = useOnboarding();
  const [showOnboarding, setShowOnboarding] = useState(() => !onboarding.isCompleted());

  // Sessão de reprodução ativa (tela cheia) e seu estado minimizado (mini player)
  const [session, setSession] = useState<PlaybackSession | null>(null);
  const [isMinimized, setIsMinimized] = useState(false);
  // Posição de retomada transitória aplicada à tela cheia ao expandir o mini player.
  const [resumeTime, setResumeTime] = useState<number | undefined>(undefined);
  const playerSnapshotRef = useRef<PlayerSnapshot>({ currentTime: 0, isPlaying: false });
  const handlePlayerProgress = useCallback((snapshot: PlayerSnapshot) => {
    playerSnapshotRef.current = snapshot;
  }, []);

  // Consome a posição de retomada apenas no primeiro render da tela cheia
  useEffect(() => {
    if (currentTab === 'player' && resumeTime !== undefined) {
      const id = window.setTimeout(() => setResumeTime(undefined), 0);
      return () => window.clearTimeout(id);
    }
  }, [currentTab, resumeTime]);

  const selectedCourse = selectedCourseId
    ? (items.find((i) => i.id === selectedCourseId && i.type === 'course') as Course | undefined)
    : undefined;

  const selectedDoc = selectedDocId
    ? (docs.find((document) => document.id === selectedDocId) ??
      courses
        .flatMap((course) => [
          ...(course.documents ?? []),
          ...course.modules.flatMap((module) => module.documents ?? []),
        ])
        .find((document) => document.id === selectedDocId))
    : undefined;

  const selectedMovie = selectedMovieId ? movies.find((m) => m.id === selectedMovieId) : undefined;

  const homeCourses = courses;
  const homeDocuments = [
    ...new Map(
      [
        ...docs,
        ...courses.flatMap((course) => [
          ...(course.documents ?? []),
          ...course.modules.flatMap((module) => module.documents ?? []),
        ]),
      ].map((document) => [document.id, document]),
    ).values(),
  ].map((document) => {
    const readingState = repository.getDocumentReadingState(document.id);
    return {
      ...document,
      lastReadPage: Math.max(document.lastReadPage, readingState.currentPage),
      readingState,
    };
  });

  // ── Mídia exibida no mini player ─────────────────────────────────────────────
  const miniCourse = session?.courseId
    ? (items.find((i) => i.id === session.courseId && i.type === 'course') as Course | undefined)
    : undefined;
  const miniMovie = session?.movieId ? movies.find((m) => m.id === session.movieId) : undefined;
  const miniLesson =
    miniCourse && session?.lessonId
      ? miniCourse.modules.flatMap((m) => m.lessons).find((l) => l.id === session.lessonId)
      : undefined;
  const showMiniPlayer = !!session && isMinimized && !!(miniLesson || miniMovie);

  const minimizeActiveSession = useCallback(() => {
    const snapshot = playerSnapshotRef.current;
    setSession((prev) =>
      prev ? { ...prev, time: snapshot.currentTime, isPlaying: snapshot.isPlaying } : prev,
    );
    setIsMinimized(true);
  }, []);

  // ── Navegação ──────────────────────────────────────────────────────────────
  const handleNavigate = (tab: NavigationTab) => {
    // Sair da tela do player minimiza a reprodução (continua no mini player)
    if (currentTab === 'player' && session) {
      minimizeActiveSession();
    }
    setCurrentTab(tab);
    if (!['course-details', 'editor', 'player', 'pdf-viewer'].includes(tab)) {
      setSelectedCourseId(null);
      setSelectedLessonId(null);
      setSelectedDocId(null);
      setSelectedMovieId(null);
    }
  };

  const handleSelectCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setCurrentTab('course-details');
  };

  const handleBackToLibrary = () => {
    setSelectedCourseId(null);
    setSelectedLessonId(null);
    setSelectedDocId(null);
    setSelectedMovieId(null);
    setCurrentTab('library');
  };

  const handlePlayLesson = (courseId: string, lessonId: string) => {
    const course = items.find((i) => i.id === courseId && i.type === 'course') as
      Course | undefined;
    const lesson = course?.modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId);
    const time = lesson
      ? repository.getPlaybackPosition(courseId, lessonId) || lesson.lastPlaybackPosition || 0
      : 0;
    setSelectedCourseId(courseId);
    setSelectedLessonId(lessonId);
    setSelectedMovieId(null);
    setSession({ kind: 'lesson', courseId, lessonId, time, isPlaying: true });
    setResumeTime(undefined);
    setIsMinimized(false);
    setCurrentTab('player');
  };

  const handleOpenMovie = (movieId: string) => {
    // Filmes abrem como player standalone (sem curso)
    const movie = movies.find((m) => m.id === movieId);
    const time = movie ? Math.floor((movie.progress / 100) * (movie.duration || 1)) : 0;
    setSelectedMovieId(movieId);
    setSelectedCourseId(null);
    setSelectedLessonId(null);
    setSession({ kind: 'movie', movieId, time, isPlaying: true });
    setResumeTime(undefined);
    setIsMinimized(false);
    setCurrentTab('player');
  };

  // Voltar do player → minimiza em vez de encerrar a reprodução
  const handleBackFromLessonPlayer = () => {
    minimizeActiveSession();
    setCurrentTab('course-details');
  };

  const handleBackFromMoviePlayer = () => {
    minimizeActiveSession();
    setCurrentTab('home');
  };

  // Clique no mini player → restaura a tela cheia retomando a posição
  const handleExpandMiniPlayer = () => {
    if (!session) return;
    const snapshot = playerSnapshotRef.current;
    setSession({ ...session, time: snapshot.currentTime, isPlaying: snapshot.isPlaying });
    setResumeTime(snapshot.currentTime);
    if (session.kind === 'lesson' && session.courseId && session.lessonId) {
      setSelectedCourseId(session.courseId);
      setSelectedLessonId(session.lessonId);
      setSelectedMovieId(null);
    } else if (session.movieId) {
      setSelectedMovieId(session.movieId);
      setSelectedCourseId(null);
      setSelectedLessonId(null);
    }
    setIsMinimized(false);
    setCurrentTab('player');
  };

  const handleCloseMiniPlayer = () => {
    setSession(null);
    setResumeTime(undefined);
    setIsMinimized(false);
  };

  const handleEditCourse = (courseId: string) => {
    setSelectedCourseId(courseId);
    setCurrentTab('editor');
  };

  const handlePlayLessonAt = (courseId: string, lessonId: string, seconds: number) => {
    handlePlayLesson(courseId, lessonId);
    setResumeTime(seconds);
  };

  const handleOpenDocumentAt = (docId: string, page: number) => {
    handleOpenDocument(docId);
    setSelectedDocPage(page);
  };

  const handleOpenDocument = (docId: string) => {
    setSelectedDocPage(undefined);
    documentReturnTab.current = currentTab === 'pdf-viewer' ? 'library' : currentTab;
    setSelectedDocId(docId);
    setCurrentTab('pdf-viewer');
  };

  const handleBackFromDocument = () => {
    setSelectedDocId(null);
    setCurrentTab(documentReturnTab.current);
  };

  const handleSaveEditedCourse = (_updatedCourse: Course) => {
    // O catálogo é atualizado pelo repositório (emit) e reflete via useLibrary().
  };

  const handleToggleLesson = (courseId: string, lessonId: string) => {
    repository.toggleLessonCompletion(courseId, lessonId);
  };

  const handleToggleDocumentRead = (documentId: string) => {
    const state = repository.getDocumentReadingState(documentId);
    repository.saveDocumentReadingState(documentId, {
      ...state,
      completedAt: state.completedAt ? null : new Date().toISOString(),
    });
  };

  // Atalho global Ctrl+K / Cmd+K → abre pesquisa
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setCurrentTab('search');
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const handleFinishOnboarding = () => {
    onboarding.complete();
    setShowOnboarding(false);
    setSelectedCourseId(null);
    setSelectedLessonId(null);
    setSelectedDocId(null);
    setSelectedMovieId(null);
    setCurrentTab('library');
  };

  const handleResetLibrary = () => {
    repository.resetAll();
  };

  // Primeiro acesso (ou reaberto em Configurações) toma a tela inteira, sem
  // bloquear: pode ser pulado a qualquer momento.
  if (showOnboarding) {
    return (
      <OnboardingView
        sources={sourcesViewModel}
        importFlow={importFlow}
        onFinish={handleFinishOnboarding}
        onSkip={handleFinishOnboarding}
      />
    );
  }

  return (
    <div
      className="app-container"
      style={{ display: 'flex', width: '100vw', height: '100vh', backgroundColor: '#0D111B' }}
    >
      <Sidebar
        currentTab={currentTab}
        onNavigate={handleNavigate}
        collapsed={sidebar.collapsed}
        onToggleCollapsed={sidebar.toggle}
        syncing={activity.running > 0}
      />

      <div style={{ flex: 1, minWidth: 0, position: 'relative' }}>
        {currentTab !== 'player' && (
          <div style={{ position: 'absolute', top: '20px', right: '40px', zIndex: 60 }}>
            <ActivityCenter />
          </div>
        )}
        <main className="main-content" style={{ height: '100vh', overflowY: 'auto' }}>
          {currentTab === 'home' && (
            <HomeView
              courses={homeCourses}
              movies={movies}
              documents={homeDocuments}
              onSelectCourse={handleSelectCourse}
              onOpenMovie={handleOpenMovie}
              onOpenDocument={handleOpenDocument}
              onExploreLibrary={() => handleNavigate('library')}
              onSearchOpen={() => handleNavigate('search')}
            />
          )}

          {currentTab === 'library' && (
            <LibraryView
              items={items}
              sources={sourcesViewModel.sources}
              collections={collections}
              onSelectCourse={handleSelectCourse}
              onPlayLesson={handlePlayLesson}
              onOpenMovie={handleOpenMovie}
              onOpenDocument={handleOpenDocument}
              onToggleLesson={handleToggleLesson}
              onToggleDocumentRead={handleToggleDocumentRead}
              onEditCourse={handleEditCourse}
            />
          )}

          {currentTab === 'study' && <StudyView onOpenLesson={handlePlayLesson} />}

          {currentTab === 'search' && (
            <SearchView
              onOpenCourse={handleSelectCourse}
              onOpenLesson={handlePlayLesson}
              onOpenMovie={handleOpenMovie}
              onOpenDocument={handleOpenDocument}
              onOpenLessonAt={handlePlayLessonAt}
              onOpenDocumentAt={handleOpenDocumentAt}
              renderAssistant={(query) => (
                <AssistantPanel
                  initialQuestion={query}
                  onOpenLessonAt={handlePlayLessonAt}
                  onOpenDocumentAt={handleOpenDocumentAt}
                />
              )}
            />
          )}

          {currentTab === 'course-details' && selectedCourse && (
            <CourseDetailsView
              course={selectedCourse}
              libraryDocuments={docs.filter(
                (document) => document.sourceId === selectedCourse.sourceId,
              )}
              onBack={handleBackToLibrary}
              onToggleLesson={handleToggleLesson}
              onMarkDuplicateWatched={(courseId, lessonId, fromLessonId) =>
                repository.markDuplicateAsWatched(courseId, lessonId, fromLessonId)
              }
              onToggleDocumentRead={handleToggleDocumentRead}
              onPlayLesson={handlePlayLesson}
              onOpenDocument={handleOpenDocument}
              onEditCourse={handleEditCourse}
            />
          )}

          {currentTab === 'editor' && selectedCourse && (
            <CourseEditorView
              initialCourse={selectedCourse}
              libraryDocuments={docs.filter(
                (document) => document.sourceId === selectedCourse.sourceId,
              )}
              onSave={handleSaveEditedCourse}
              onBack={() => setCurrentTab('course-details')}
            />
          )}

          {/* Player para aulas de cursos */}
          {currentTab === 'player' && selectedCourse && selectedLessonId && (
            <VideoPlayerView
              course={selectedCourse}
              initialLessonId={selectedLessonId}
              onBack={handleBackFromLessonPlayer}
              resumeTime={resumeTime}
              autoPlay={session?.kind === 'lesson' ? session.isPlaying : false}
              onProgress={handlePlayerProgress}
              renderDocument={(document, onClose) => (
                <PdfViewer document={document} onBack={onClose} />
              )}
            />
          )}

          {/* Player para filmes standalone */}
          {currentTab === 'player' && selectedMovie && !selectedCourse && (
            <MoviePlayerView
              movie={selectedMovie}
              onBack={handleBackFromMoviePlayer}
              resumeTime={resumeTime}
              autoPlay={session?.kind === 'movie' ? session.isPlaying : false}
              onProgress={handlePlayerProgress}
            />
          )}

          {currentTab === 'pdf-viewer' && selectedDoc && (
            <PdfViewer
              key={`${selectedDoc.id}:${selectedDocPage ?? ''}`}
              document={selectedDoc}
              onBack={handleBackFromDocument}
              initialPage={selectedDocPage}
            />
          )}

          {currentTab === 'settings' && (
            <SettingsView
              runtime="desktop"
              sourcesSection={
                <LibrarySourcesPanel
                  viewModel={sourcesViewModel}
                  importFlow={importFlow}
                  runtime="production"
                />
              }
              librarySummary={{
                courses: courses.length,
                movies: movies.length,
                documents: docs.length,
              }}
              onResetLibrary={handleResetLibrary}
              onOpenOnboarding={() => setShowOnboarding(true)}
              processingSection={
                <>
                  <LocalAiPanel />
                  <DuplicateGroupsPanel />
                </>
              }
            />
          )}
        </main>
      </div>

      {showMiniPlayer && miniLesson && (
        <MiniPlayer
          title={miniLesson.title}
          subtitle={miniCourse?.title}
          videoUrl={miniLesson.videoUrl}
          thumbnailUrl={miniCourse?.coverUrl}
          duration={miniLesson.duration || 900}
          initialTime={session?.time}
          autoPlay={session?.isPlaying}
          accentColor="#A594FF"
          onExpand={handleExpandMiniPlayer}
          onClose={handleCloseMiniPlayer}
          onProgress={handlePlayerProgress}
        />
      )}

      {showMiniPlayer && miniMovie && (
        <MiniPlayer
          title={miniMovie.title}
          subtitle={miniMovie.category}
          videoUrl={miniMovie.videoUrl}
          thumbnailUrl={miniMovie.coverUrl}
          duration={miniMovie.duration || 1}
          initialTime={session?.time}
          autoPlay={session?.isPlaying}
          accentColor="#10B981"
          onExpand={handleExpandMiniPlayer}
          onClose={handleCloseMiniPlayer}
          onProgress={handlePlayerProgress}
        />
      )}
    </div>
  );
};

export default App;
