import type { CSSProperties } from 'react';

/** Paleta do player (tema escuro) compartilhada pelos componentes do caderno. */
export const notebookColors = {
  panel: '#121622',
  surface: '#0D111B',
  border: 'rgba(255, 255, 255, 0.08)',
  text: '#F0F4FC',
  muted: '#94A3B8',
  faint: '#64748B',
  accent: '#A594FF',
  danger: '#F87171',
  success: '#10B981',
};

export const inputStyle: CSSProperties = {
  flex: 1,
  minWidth: 0,
  backgroundColor: notebookColors.surface,
  border: `1px solid ${notebookColors.border}`,
  borderRadius: '6px',
  color: notebookColors.text,
  fontSize: '13px',
  padding: '7px 10px',
  outline: 'none',
};

export const iconButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  justifyContent: 'center',
  background: 'transparent',
  border: 'none',
  color: notebookColors.faint,
  cursor: 'pointer',
  padding: '4px',
  borderRadius: '4px',
};

export const primaryButtonStyle: CSSProperties = {
  display: 'inline-flex',
  alignItems: 'center',
  gap: '6px',
  backgroundColor: notebookColors.accent,
  border: 'none',
  borderRadius: '6px',
  color: '#0D111B',
  cursor: 'pointer',
  fontSize: '12px',
  fontWeight: 700,
  padding: '7px 10px',
};

export const errorStyle: CSSProperties = {
  color: notebookColors.danger,
  fontSize: '12px',
  margin: 0,
};
