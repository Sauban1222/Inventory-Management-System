import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { Request, Response } from 'express';
import { z } from 'zod';
import { AppError, sendSuccess } from '../utils/apiResponse.ts';

const UPLOADS_DIR = path.resolve(process.cwd(), 'uploads');

const uploadImageSchema = z.object({
  filename: z.string().trim().min(1).max(120),
  mimeType: z.enum(['image/png', 'image/jpeg', 'image/webp']),
  base64Data: z.string().min(16).max(3_000_000),
});

const MIME_TO_EXT: Record<'image/png' | 'image/jpeg' | 'image/webp', string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
};

function verifyMagicBytes(
  buffer: Buffer,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp'
): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

export async function postUploadImage(req: Request, res: Response) {
  const parsed = uploadImageSchema.parse(req.body);
  const cleanedBase64 = parsed.base64Data.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(cleanedBase64, 'base64');

  if (buffer.length === 0 || buffer.length > 2 * 1024 * 1024) {
    throw new AppError(400, 'INVALID_FILE_SIZE', 'Image must be between 1 byte and 2 MB.');
  }

  if (!verifyMagicBytes(buffer, parsed.mimeType)) {
    throw new AppError(400, 'INVALID_IMAGE_CONTENT', 'Uploaded file signature does not match declared image type.');
  }

  if (!fs.existsSync(UPLOADS_DIR)) {
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
  }

  const ext = MIME_TO_EXT[parsed.mimeType];
  const fileName = `nx_${Date.now()}_${crypto.randomUUID().slice(0, 8)}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, fileName);

  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    throw new AppError(400, 'INVALID_PATH', 'Invalid upload destination.');
  }

  await fs.promises.writeFile(targetPath, buffer);
  return sendSuccess(res, { url: `/uploads/${fileName}` }, 201);
}
