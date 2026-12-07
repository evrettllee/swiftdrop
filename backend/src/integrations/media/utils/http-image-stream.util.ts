import { HttpStatus, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import type { Readable } from 'node:stream';
import {
  MEDIA_CACHE_CONTROL_NO_STORE,
  MEDIA_RESPONSE_HEADERS,
} from '../constants/media.constants';

const WEAK_ETAG_PREFIX = 'W/';
const WILDCARD_ETAG = '*';
const ETAG_QUOTE = '"';

export type PrivateImageStream = {
  stream: Readable;
  contentType: string;
  sizeBytes: number;
  filename: string;
  etag?: string;
};

function normalizeEtag(rawEtag: string | undefined): string | null {
  const trimmed = rawEtag?.trim();
  if (!trimmed) {
    return null;
  }

  if (trimmed.startsWith(WEAK_ETAG_PREFIX)) {
    return trimmed;
  }

  return trimmed.startsWith(ETAG_QUOTE) && trimmed.endsWith(ETAG_QUOTE)
    ? trimmed
    : `${ETAG_QUOTE}${trimmed}${ETAG_QUOTE}`;
}

function stripWeakPrefix(etag: string): string {
  const trimmed = etag.trim();
  return trimmed.startsWith(WEAK_ETAG_PREFIX)
    ? trimmed.slice(WEAK_ETAG_PREFIX.length).trim()
    : trimmed;
}

function matchesIfNoneMatch(header: string | string[] | undefined, etag: string): boolean {
  if (!header) {
    return false;
  }

  const raw = Array.isArray(header) ? header.join(',') : header;
  const target = stripWeakPrefix(etag);

  return raw
    .split(',')
    .map((part) => part.trim())
    .some((candidate) => candidate === WILDCARD_ETAG || stripWeakPrefix(candidate) === target);
}

export function streamPrivateImageResponse(
  res: Response,
  image: PrivateImageStream,
  cacheControl: typeof MEDIA_CACHE_CONTROL_NO_STORE,
): StreamableFile;
export function streamPrivateImageResponse(
  res: Response,
  image: PrivateImageStream,
  cacheControl: string,
): StreamableFile | undefined;
export function streamPrivateImageResponse(
  res: Response,
  image: PrivateImageStream,
  cacheControl: string,
): StreamableFile | undefined {
  res.setHeader(MEDIA_RESPONSE_HEADERS.X_CONTENT_TYPE_OPTIONS, MEDIA_RESPONSE_HEADERS.NOSNIFF);
  res.setHeader(MEDIA_RESPONSE_HEADERS.CACHE_CONTROL, cacheControl);
  res.setHeader(MEDIA_RESPONSE_HEADERS.VARY, MEDIA_RESPONSE_HEADERS.VARY_COOKIE);

  const etag =
    cacheControl === MEDIA_CACHE_CONTROL_NO_STORE ? null : normalizeEtag(image.etag);

  if (etag !== null) {
    res.setHeader(MEDIA_RESPONSE_HEADERS.ETAG, etag);
    if (matchesIfNoneMatch(res.req?.headers?.[MEDIA_RESPONSE_HEADERS.IF_NONE_MATCH], etag)) {
      if (!image.stream.destroyed) {
        image.stream.destroy();
      }
      res.status(HttpStatus.NOT_MODIFIED);
      return undefined;
    }
  }

  res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_TYPE, image.contentType);
  if (image.sizeBytes > 0) {
    res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_LENGTH, String(image.sizeBytes));
  }
  res.setHeader(MEDIA_RESPONSE_HEADERS.CONTENT_DISPOSITION, `inline; filename="${image.filename}"`);
  res.on('close', () => {
    if (!image.stream.destroyed) {
      image.stream.destroy();
    }
  });

  return new StreamableFile(image.stream);
}
