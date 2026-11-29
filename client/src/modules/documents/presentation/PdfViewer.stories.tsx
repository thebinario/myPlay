import { useState, type ReactNode } from 'react';
import type { Meta, StoryObj } from '@storybook/react';
import { PdfViewer } from '@/modules/documents/presentation/PdfViewer';
import { Document } from '@/core/domain/library';
import { expect, userEvent, waitFor, within } from 'storybook/test';
import { AnnotationsProvider } from '@/modules/documents/presentation/providers/AnnotationsProvider';
import {
  createFakeAnnotationsRepository,
  sampleAnnotations,
} from '@/modules/documents/presentation/stories/annotation-fixtures';

const mockDocument: Document = {
  id: 'doc-clean-architecture',
  type: 'document',
  title: 'Clean Architecture para Aplicações Frontend.pdf',
  description:
    'Guia de desacoplamento, inversão de controle e estruturação de serviços independentes.',
  category: 'Livros',
  coverUrl:
    'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80',
  totalPages: 120,
  lastReadPage: 34,
  fileUrl: '/media/docs/think-python.pdf',
  tags: ['Arquitetura', 'Clean Code'],
  createdAt: '2026-01-10T11:00:00Z',
};

/** Um repositório de anotações por story (o estado sobrevive aos re-renders). */
function WithAnnotations({ children }: { children: ReactNode }) {
  const [repository] = useState(() =>
    createFakeAnnotationsRepository(sampleAnnotations(mockDocument.id, 1)),
  );
  return (
    <AnnotationsProvider repository={repository}>
      <div style={{ height: '100vh' }}>{children}</div>
    </AnnotationsProvider>
  );
}

const meta: Meta<typeof PdfViewer> = {
  title: 'PDF/PDFViewer',
  component: PdfViewer,
  tags: ['autodocs'],
  parameters: {
    controls: { sortBy: ['required', 'default'] },
    background: { default: '#0D111B' },
  },
  argTypes: {
    document: { control: false },
    onBack: { action: 'back' },
  },
};

export default meta;
type Story = StoryObj<typeof PdfViewer>;

export const Default: Story = {
  args: {
    document: mockDocument,
    onBack: () => {},
  },
};

export const LoadingState: Story = {
  parameters: {
    backgrounds: { default: 'custom' },
    background: {
      name: 'dark',
      value: '#0D111B',
    },
  },
  args: {
    document: mockDocument,
    onBack: () => {},
  },
};

export const ErrorState: Story = {
  parameters: {
    backgrounds: { default: 'custom' },
    background: {
      name: 'dark',
      value: '#0D111B',
    },
  },
  args: {
    document: {
      ...mockDocument,
      isUnavailable: true,
    },
    onBack: () => {},
  },
};

/** Exercício anotado: marcação, texto e caneta salvos (o PDF original não muda). */
export const Annotated: Story = {
  args: { document: { ...mockDocument, lastReadPage: 1 }, onBack: () => {}, initialPage: 1 },
  decorators: [
    (Story) => (
      <WithAnnotations>
        <Story />
      </WithAnnotations>
    ),
  ],
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await expect(
      canvas.getByRole('toolbar', { name: 'Ferramentas de anotação' }),
    ).toBeInTheDocument();
    await expect(await canvas.findByText('Resposta: 42')).toBeInTheDocument();
  },
};

/** Ferramenta Escrever ativa: clicar na página abre a caixa de texto. */
export const WritingTool: Story = {
  args: { document: { ...mockDocument, lastReadPage: 1 }, onBack: () => {}, initialPage: 1 },
  decorators: Annotated.decorators,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole('button', { name: 'Escrever' }));
    const layer = await canvas.findByTestId('pdf-annotation-layer');
    const rect = layer.getBoundingClientRect();
    await userEvent.pointer({
      keys: '[MouseLeft]',
      target: layer,
      coords: { clientX: rect.left + rect.width * 0.3, clientY: rect.top + rect.height * 0.6 },
    });
    const input = await canvas.findByRole('textbox', { name: 'Texto da anotação' });
    await userEvent.type(input, 'Resposta: b{Enter}');
    await waitFor(() => expect(canvas.getByText('Resposta: b')).toBeInTheDocument());
  },
};
