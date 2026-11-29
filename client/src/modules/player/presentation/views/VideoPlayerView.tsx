import React, { useState } from 'react';
import { ArrowLeft, NotebookPen } from 'lucide-react';
import type { Course, Document } from '@/core/domain/library';
import { useVideoPlayer } from '@/modules/player/presentation/hooks/useVideoPlayer';
import { PlayerSurface } from '@/modules/player/presentation/components/PlayerSurface';
import { CourseNotebookPanel } from '@/modules/notebook/presentation/components/CourseNotebookPanel';
import { useNotebookRepository } from '@/modules/notebook/presentation/providers/NotebookProvider';
import { captureVideoFrame } from '@/modules/player/infrastructure/video-frame-capture';
import { LessonAudioPanel } from '@/modules/audio/presentation/components/LessonAudioPanel';

interface VideoPlayerViewProps {
  course: Course;
  initialLessonId: string;
  onBack: () => void;
  /** Tempo de inatividade antes de ocultar os controles durante a reprodução (ms). */
  controlsAutoHideDelayMs?: number;
  /** Posição de retomada (sobrepõe o progresso persistido), em segundos. */
  resumeTime?: number;
  /** Inicia a reprodução automaticamente ao carregar (usado ao restaurar o mini player). */
  autoPlay?: boolean;
  /** Reporta o estado de reprodução atual (usado pelo mini player). */
  onProgress?: (snapshot: { currentTime: number; isPlaying: boolean }) => void;
  /** Leitor de PDF mostrado na aba PDFs do caderno (composição no app). */
  renderDocument?: (document: Document, onClose: () => void) => React.ReactNode;
}

export const VideoPlayerView: React.FC<VideoPlayerViewProps> = ({
  course,
  initialLessonId,
  onBack,
  controlsAutoHideDelayMs,
  resumeTime,
  autoPlay,
  onProgress,
  renderDocument,
}) => {
  const player = useVideoPlayer({
    course,
    initialLessonId,
    controlsAutoHideDelayMs,
    resumeTime,
    autoPlay,
    onProgress,
  });
  const notebookAvailable = useNotebookRepository().available;
  const [notebookOpen, setNotebookOpen] = useState(true);
  const [notebookExpanded, setNotebookExpanded] = useState(false);
  const showNotebook = notebookAvailable && notebookOpen;
  const lessonModule = course.modules.find((module) => module.id === player.currentLesson.moduleId);
  const lessonDocuments = lessonModule?.documents ?? [];
  const moduleDocuments = lessonDocuments.map(({ id, title }) => ({ id, title }));
  const renderModuleDocument = (documentId: string, onClose: () => void) => {
    const document = lessonDocuments.find((entry) => entry.id === documentId);
    return document && renderDocument ? renderDocument(document, onClose) : null;
  };

  const statusLabel = player.hasError
    ? 'Indisponível'
    : player.hasEnded
      ? player.currentLesson.completed
        ? 'Concluída'
        : 'Fim do vídeo'
      : player.isLoading
        ? 'Carregando'
        : player.isBuffering
          ? 'Armazenando'
          : player.isSeeking
            ? 'Buscando'
            : player.isPlaying
              ? 'Reproduzindo'
              : 'Pausado';

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        width: '100%',
        backgroundColor: '#0D111B',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
          backgroundColor: '#121622',
        }}
      >
        <button
          onClick={onBack}
          aria-label="Voltar para detalhes do curso"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'transparent',
            border: 'none',
            color: '#94A3B8',
            fontSize: '13px',
            fontWeight: 500,
            cursor: 'pointer',
            padding: '6px 10px',
            borderRadius: '6px',
          }}
        >
          <ArrowLeft size={16} />
          Voltar
        </button>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <span style={{ fontSize: '12px', color: '#A594FF', fontWeight: 600 }}>
            {course.title}
          </span>
          <h2 style={{ fontSize: '15px', color: '#F0F4FC', fontWeight: 700, margin: 0 }}>
            {player.currentLesson.title}
          </h2>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span
            data-testid="player-status"
            style={{
              fontSize: '10px',
              fontWeight: 700,
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
              color: player.hasError
                ? '#F87171'
                : player.hasEnded
                  ? '#10B981'
                  : player.isPlaying
                    ? '#A594FF'
                    : '#64748B',
            }}
          >
            {statusLabel}
          </span>
          <span style={{ fontSize: '12px', color: '#64748B' }}>
            Aula {player.currentLessonIndex + 1} de {player.totalLessons}
          </span>
          {notebookAvailable && (
            <button
              type="button"
              aria-pressed={notebookOpen}
              title={notebookOpen ? 'Ocultar o caderno do curso' : 'Mostrar o caderno do curso'}
              onClick={() => setNotebookOpen((open) => !open)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                backgroundColor: notebookOpen ? 'rgba(165, 148, 255, 0.14)' : 'transparent',
                border: '1px solid rgba(255, 255, 255, 0.08)',
                borderRadius: '6px',
                color: notebookOpen ? '#A594FF' : '#94A3B8',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: 600,
                padding: '6px 10px',
              }}
            >
              <NotebookPen size={14} />
              Caderno
            </button>
          )}
        </div>
      </div>

      <div style={{ flex: 1, display: 'flex', minHeight: 0 }}>
        <div
          data-testid="player-stage"
          style={{
            flex: 1,
            minWidth: 0,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            padding: '24px',
            overflowX: 'hidden',
            overflowY: 'auto',
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '1060px',
              display: 'flex',
              flexDirection: 'column',
              gap: '16px',
              margin: 'auto 0',
            }}
          >
            <PlayerSurface player={player} />
            <LessonAudioPanel key={player.currentLesson.id} lessonId={player.currentLesson.id} />
          </div>
        </div>
        {showNotebook && (
          <div
            style={{
              width: notebookExpanded ? 'min(55vw, 880px)' : 'clamp(280px, 28vw, 400px)',
              flexShrink: 0,
              minHeight: 0,
              transition: 'width 0.2s ease',
            }}
          >
            <CourseNotebookPanel
              courseId={course.id}
              lesson={{ id: player.currentLesson.id, title: player.currentLesson.title }}
              captureFrame={() => captureVideoFrame(player.videoRef.current)}
              moduleDocuments={renderDocument ? moduleDocuments : undefined}
              renderDocument={renderDocument ? renderModuleDocument : undefined}
              expanded={notebookExpanded}
              onToggleExpanded={() => setNotebookExpanded((value) => !value)}
            />
          </div>
        )}
      </div>
    </div>
  );
};
