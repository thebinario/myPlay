import React from 'react';
import { File } from 'lucide-react';
import type { CourseFile } from '@/core/domain/library';

interface UnsupportedFileRowProps {
  file: CourseFile;
}

const sizeFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 });

function formatSize(bytes: number | null): string | null {
  if (bytes === null) return null;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 ** 2) return `${sizeFormat.format(bytes / 1024)} KB`;
  if (bytes < 1024 ** 3) return `${sizeFormat.format(bytes / 1024 ** 2)} MB`;
  return `${sizeFormat.format(bytes / 1024 ** 3)} GB`;
}

/** Arquivo da pasta do curso que a Midoteca não abre: aparece, mas avisado. */
export const UnsupportedFileRow: React.FC<UnsupportedFileRowProps> = ({ file }) => {
  const kind = file.extension ? file.extension.slice(1).toUpperCase() : 'ARQUIVO';
  const size = formatSize(file.sizeBytes);
  return (
    <div
      data-testid="unsupported-file"
      title={
        file.extension
          ? `A Midoteca ainda não abre arquivos ${file.extension}`
          : 'A Midoteca ainda não abre este tipo de arquivo'
      }
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: '10px',
        padding: '12px 20px 12px 46px',
        borderBottom: '1px solid rgba(255, 255, 255, 0.04)',
        color: '#64748B',
      }}
    >
      <File size={16} color="#475569" />
      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {file.fileName}
      </span>
      <span
        style={{
          marginLeft: 'auto',
          display: 'flex',
          alignItems: 'center',
          gap: '10px',
          flexShrink: 0,
          fontSize: '12px',
        }}
      >
        <span>{kind}</span>
        {size && <span>{size}</span>}
        <span
          style={{
            backgroundColor: 'rgba(245, 158, 11, 0.12)',
            color: '#F59E0B',
            fontSize: '11px',
            padding: '2px 8px',
            borderRadius: '4px',
          }}
        >
          Sem suporte
        </span>
      </span>
    </div>
  );
};
