/**
 * Captura o quadro atual de um `<video>` como PNG (base64), na resolução
 * original do vídeo. Exige `crossOrigin="anonymous"` no elemento e CORS no
 * protocolo de mídia; sem isso o canvas fica "contaminado" e não exporta.
 */
export async function captureVideoFrame(
  video: HTMLVideoElement | null,
): Promise<{ pngBase64: string; positionSeconds: number } | null> {
  if (!video || video.readyState < 2 || !video.videoWidth || !video.videoHeight) return null;
  const canvas = document.createElement('canvas');
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext('2d');
  if (!context) return null;
  context.drawImage(video, 0, 0, canvas.width, canvas.height);
  let dataUrl: string;
  try {
    dataUrl = canvas.toDataURL('image/png');
  } catch {
    throw new Error(
      'Não foi possível capturar este vídeo (o arquivo não permite leitura do quadro)',
    );
  }
  return {
    pngBase64: dataUrl.slice(dataUrl.indexOf(',') + 1),
    positionSeconds: video.currentTime,
  };
}
