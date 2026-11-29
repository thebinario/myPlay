// @ts-check
const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const { Readable } = require('node:stream');
const path = require('node:path');

const CONTENT_TYPES = {
  '.aac': 'audio/aac',
  '.avi': 'video/x-msvideo',
  '.flac': 'audio/flac',
  '.m4a': 'audio/mp4',
  '.m4v': 'video/x-m4v',
  '.mkv': 'video/x-matroska',
  '.mov': 'video/quicktime',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.mpeg': 'video/mpeg',
  '.mpg': 'video/mpeg',
  '.oga': 'audio/ogg',
  '.ogg': 'audio/ogg',
  '.ogv': 'video/ogg',
  '.opus': 'audio/ogg',
  '.pdf': 'application/pdf',
  '.srt': 'text/plain; charset=utf-8',
  '.ts': 'video/mp2t',
  '.vtt': 'text/vtt; charset=utf-8',
  '.wav': 'audio/wav',
  '.webm': 'video/webm',
  '.wmv': 'video/x-ms-wmv',
};

function parseByteRange(header, size) {
  if (!header) return null;
  const match = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!match || size === 0) return false;

  const suffixLength = match[1] ? null : Number(match[2]);
  const start = suffixLength === null ? Number(match[1]) : Math.max(0, size - suffixLength);
  const end = suffixLength === null ? Number(match[2] || size - 1) : size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= size || end < start) {
    return false;
  }
  return { start, end: Math.min(end, size - 1) };
}

async function createLibraryMediaResponse(filePath, request) {
  const file = await stat(filePath);
  const range = parseByteRange(request.headers.get('range'), file.size);
  const headers = new Headers({
    // The player draws the current frame into a canvas (lesson captures); the
    // <video crossOrigin="anonymous"> needs CORS or the canvas is tainted.
    // The scheme only serves files inside the library roots (see main.cjs).
    'Access-Control-Allow-Origin': '*',
    'Accept-Ranges': 'bytes',
    'Content-Type':
      CONTENT_TYPES[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
  });

  if (range === false) {
    headers.set('Content-Range', `bytes */${file.size}`);
    return new Response(null, { status: 416, headers });
  }
  if (request.method === 'HEAD') {
    headers.set('Content-Length', String(file.size));
    return new Response(null, { status: 200, headers });
  }

  const start = range?.start ?? 0;
  const end = range?.end ?? file.size - 1;
  headers.set('Content-Length', String(file.size === 0 ? 0 : end - start + 1));
  if (range) headers.set('Content-Range', `bytes ${start}-${end}/${file.size}`);
  const body = file.size === 0 ? null : Readable.toWeb(createReadStream(filePath, { start, end }));
  return new Response(body, { status: range ? 206 : 200, headers });
}

module.exports = { createLibraryMediaResponse };
