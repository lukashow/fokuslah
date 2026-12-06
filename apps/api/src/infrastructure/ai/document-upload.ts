import {
  FIXED_COMMITMENT_UPLOAD_MAX_BYTES,
  FIXED_COMMITMENT_UPLOAD_MAX_FILES,
  FIXED_COMMITMENT_UPLOAD_TYPES,
} from '@fokuslah/shared';
import { AppException } from '../../common/errors/app.exception';
import type { AiFileInput } from './ai-provider';

/** One validated, memory-only multipart upload. */
export type DocumentUpload = {
  buffer: Buffer;
  mimetype: string;
  size: number;
  originalname: string;
};

/** Shared validation for the fixed-commitment and task-plan document uploads. */
export function validateDocumentUploads(
  uploads: readonly DocumentUpload[],
  limits: { maxFiles?: number; maxBytes?: number } = {},
): AiFileInput[] {
  const maxFiles = limits.maxFiles ?? FIXED_COMMITMENT_UPLOAD_MAX_FILES;
  const maxBytes = limits.maxBytes ?? FIXED_COMMITMENT_UPLOAD_MAX_BYTES;
  if (!uploads.length || uploads.length > maxFiles) {
    throw new AppException('VALIDATION_FAILED');
  }
  return uploads.map((upload) => {
    if (upload.size > maxBytes) throw new AppException('DOCUMENT_TOO_LARGE');
    const mediaType = upload.mimetype.toLowerCase();
    if (
      !FIXED_COMMITMENT_UPLOAD_TYPES.includes(
        mediaType as (typeof FIXED_COMMITMENT_UPLOAD_TYPES)[number],
      )
    ) {
      throw new AppException('DOCUMENT_TYPE_UNSUPPORTED');
    }
    if (!signatureMatches(upload.buffer, mediaType)) {
      throw new AppException('DOCUMENT_TYPE_UNSUPPORTED');
    }
    return {
      data: new Uint8Array(upload.buffer),
      mediaType: mediaType as AiFileInput['mediaType'],
      filename: upload.originalname,
    };
  });
}

function signatureMatches(buffer: Buffer, mediaType: string): boolean {
  if (mediaType === 'application/pdf') return buffer.subarray(0, 5).toString() === '%PDF-';
  if (mediaType === 'image/jpeg') return buffer[0] === 0xff && buffer[1] === 0xd8;
  if (mediaType === 'image/png')
    return buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
  return false;
}
