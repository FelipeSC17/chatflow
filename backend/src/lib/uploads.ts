import { randomBytes } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AppError } from './errors.js';

/** Pasta das fotos enviadas pelos clientes (fora do código; não vai para o Git). */
export const UPLOADS_DIR = process.env.UPLOADS_DIR ?? path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'uploads');

const MAX_BYTES = 5 * 1024 * 1024;

/** Reconhece o tipo pela "assinatura" dos primeiros bytes (não confia na extensão nem no que o remetente diz). */
function detectImage(bytes: Buffer): { ext: string } | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { ext: 'jpg' };
  if (bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return { ext: 'png' };
  if (bytes.length > 12 && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return { ext: 'webp' };
  return null;
}

export const CONTENT_TYPE: Record<string, string> = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

/** Nome de arquivo gerado por nós: só letras, números e a extensão (nunca um caminho). */
export const SAFE_FILE_NAME = /^[a-f0-9]{32}\.(jpg|png|webp)$/;

/** Grava uma imagem recebida em base64 e devolve o nome do arquivo. */
export async function saveImage(base64: string): Promise<string> {
  const raw = base64.replace(/^data:[^;,]+;base64,/, '');
  const bytes = Buffer.from(raw, 'base64');
  if (bytes.length === 0) throw new AppError('Imagem vazia', 400);
  if (bytes.length > MAX_BYTES) throw new AppError('A foto é grande demais (máximo de 5 MB)', 413);
  const kind = detectImage(bytes);
  if (!kind) throw new AppError('Envie a foto em JPG, PNG ou WebP', 400);

  const name = `${randomBytes(16).toString('hex')}.${kind.ext}`;
  await mkdir(UPLOADS_DIR, { recursive: true });
  await writeFile(path.join(UPLOADS_DIR, name), bytes);
  return name;
}

export async function deleteImage(name: string): Promise<void> {
  if (!SAFE_FILE_NAME.test(name)) return;
  await unlink(path.join(UPLOADS_DIR, name)).catch(() => undefined);
}
