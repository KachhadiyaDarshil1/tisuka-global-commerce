import { BadRequestException } from '@nestjs/common';

export interface UploadedImageFile {
  buffer?: Buffer;
  originalname?: string;
  mimetype?: string;
  size?: number;
}

const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

export function detectImageMimeAndExt(
  buf: Buffer,
): { mimeType: string; ext: string } | null {
  if (buf.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47
  ) {
    return { mimeType: 'image/png', ext: 'png' };
  }

  // JPEG: FF D8 FF
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
    return { mimeType: 'image/jpeg', ext: 'jpg' };
  }

  // GIF: GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38
  ) {
    return { mimeType: 'image/gif', ext: 'gif' };
  }

  // WebP: RIFF....WEBP
  if (
    buf.toString('ascii', 0, 4) === 'RIFF' &&
    buf.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return { mimeType: 'image/webp', ext: 'webp' };
  }

  return null;
}

export function validateUploadedImage(file?: UploadedImageFile): {
  buffer: Buffer;
  mimeType: string;
  safeFilename: string;
  sizeBytes: number;
} {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException('Please choose a valid image file to upload');
  }
  if (file.buffer.length > MAX_IMAGE_BYTES) {
    throw new BadRequestException('Image file exceeds 4 MB limit');
  }

  const detected = detectImageMimeAndExt(file.buffer);
  if (!detected) {
    throw new BadRequestException(
      'Unsupported file format. Please upload PNG, JPG, WebP, or GIF.',
    );
  }

  const rawBase = (file.originalname || 'product-image')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeFilename = `${rawBase || 'image'}.${detected.ext}`;

  return {
    buffer: file.buffer,
    mimeType: detected.mimeType,
    safeFilename,
    sizeBytes: file.buffer.length,
  };
}

export function validateImageUrlInput(rawUrl?: string): string {
  const url = (rawUrl || '').trim();
  if (!url) {
    throw new BadRequestException('Media URL is required');
  }
  if (
    !url.startsWith('/') &&
    !/^https?:\/\/.+/i.test(url)
  ) {
    throw new BadRequestException(
      'Media URL must start with https://, http://, or /',
    );
  }
  return url;
}

const MAX_REVIEW_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_REVIEW_VIDEO_BYTES = 25 * 1024 * 1024;

export function detectVideoMimeAndExt(
  buf: Buffer,
): { mimeType: string; ext: string } | null {
  if (buf.length < 12) return null;

  // WebM / Matroska: 1A 45 DF A3
  if (
    buf[0] === 0x1a &&
    buf[1] === 0x45 &&
    buf[2] === 0xdf &&
    buf[3] === 0xa3
  ) {
    return { mimeType: 'video/webm', ext: 'webm' };
  }

  // ISO Base Media File Format (MP4 / QuickTime MOV): bytes 4..7 === 'ftyp'
  if (buf.toString('ascii', 4, 8) === 'ftyp') {
    const brand = buf.toString('ascii', 8, 12);
    if (brand === 'qt  ') {
      return { mimeType: 'video/quicktime', ext: 'mov' };
    }
    return { mimeType: 'video/mp4', ext: 'mp4' };
  }

  return null;
}

export function validateUploadedReviewMedia(file?: UploadedImageFile): {
  mediaType: 'IMAGE' | 'VIDEO';
  buffer: Buffer;
  mimeType: string;
  safeFilename: string;
  sizeBytes: number;
} {
  if (!file || !file.buffer || file.buffer.length === 0) {
    throw new BadRequestException('Please select a valid photo or video file to upload');
  }

  const img = detectImageMimeAndExt(file.buffer);
  const vid = img ? null : detectVideoMimeAndExt(file.buffer);
  const detected = img || vid;

  if (!detected) {
    throw new BadRequestException(
      'Unsupported file format. Please upload PNG, JPG, WebP, GIF photos or MP4, WebM, MOV videos.',
    );
  }

  const mediaType: 'IMAGE' | 'VIDEO' = img ? 'IMAGE' : 'VIDEO';
  const maxBytes = mediaType === 'IMAGE' ? MAX_REVIEW_IMAGE_BYTES : MAX_REVIEW_VIDEO_BYTES;
  if (file.buffer.length > maxBytes) {
    throw new BadRequestException(
      mediaType === 'IMAGE'
        ? 'Review photo exceeds 5 MB limit'
        : 'Review video exceeds 25 MB limit',
    );
  }

  const rawBase = (file.originalname || 'review-media')
    .replace(/\.[^.]+$/, '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const safeFilename = `${rawBase || 'review-media'}.${detected.ext}`;

  return {
    mediaType,
    buffer: file.buffer,
    mimeType: detected.mimeType,
    safeFilename,
    sizeBytes: file.buffer.length,
  };
}
