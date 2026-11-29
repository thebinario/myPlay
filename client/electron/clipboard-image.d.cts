export interface ClipboardImageDeps {
  clipboard: { write(items: unknown[]): Promise<void> };
  ClipboardItem: new (items: Record<string, Blob>) => unknown;
}

export function writePngToClipboard(deps: ClipboardImageDeps, pngBase64: unknown): Promise<void>;
