export type FilePart = { field: string; bytes: Uint8Array; filename: string; type: string };

/**
 * Builds a multipart/form-data body with one or more file fields, byte for byte.
 * Used on Android/iOS so the upload does not depend on how expo/fetch converts FormData parts.
 */
export function buildMultipart(files: FilePart[], boundary = createBoundary()): { body: Uint8Array<ArrayBuffer>; contentType: string } {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = files.flatMap((file) => [
    encoder.encode(
      `--${boundary}\r\n` +
      `Content-Disposition: form-data; name="${file.field}"; filename="${file.filename.replace(/["\r\n]/g, '_')}"\r\n` +
      `Content-Type: ${file.type}\r\n\r\n`,
    ),
    file.bytes,
    encoder.encode('\r\n'),
  ]);
  chunks.push(encoder.encode(`--${boundary}--\r\n`));
  const body = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let at = 0;
  chunks.forEach((chunk) => { body.set(chunk, at); at += chunk.length; });
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** One file field. */
export const buildMultipartFile = (field: string, bytes: Uint8Array, filename: string, type: string, boundary?: string) => buildMultipart([{ field, bytes, filename, type }], boundary);

function createBoundary(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let boundary = '----UrbanAgriCareBoundary';
  for (let i = 0; i < 16; i++) boundary += chars.charAt(Math.floor(Math.random() * chars.length));
  return boundary;
}
