import { HttpStatus, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import {
  MEDIA_CACHE_CONTROL_NO_STORE,
  MEDIA_RESPONSE_HEADERS,
} from '../constants/media.constants';
import { streamPrivateImageResponse } from './http-image-stream.util';

const PRIVATE_REVALIDATE = 'private, max-age=0, must-revalidate';

function createMockResponse(ifNoneMatch?: string) {
  const headers = new Map<string, string>();
  const emitter = new EventEmitter();
  let statusCode = HttpStatus.OK;
  let ended = false;

  const response = Object.assign(emitter, {
    req: ifNoneMatch === undefined ? undefined : { headers: { 'if-none-match': ifNoneMatch } },
    setHeader: (name: string, value: string) => {
      headers.set(name.toLowerCase(), value);
    },
    status: (code: number) => {
      statusCode = code;
      return response;
    },
    end: () => {
      ended = true;
      return response;
    },
  });

  return {
    response: response as unknown as Response,
    emitter,
    headers,
    getStatus: () => statusCode,
    isEnded: () => ended,
  };
}

describe('streamPrivateImageResponse', () => {
  it('should set security, Vary, and ETag headers and destroy stream on close when serving revalidatable private image', () => {
    const stream = Readable.from([Buffer.from('image-bytes')]);
    const mock = createMockResponse();

    const result = streamPrivateImageResponse(
      mock.response,
      {
        stream,
        contentType: 'image/webp',
        sizeBytes: 11,
        filename: 'photo.webp',
        etag: 'abc123',
      },
      PRIVATE_REVALIDATE,
    );

    expect(result).toBeInstanceOf(StreamableFile);
    expect(mock.headers.get('vary')).toBe(MEDIA_RESPONSE_HEADERS.VARY_COOKIE);
    expect(mock.headers.get('x-content-type-options')).toBe('nosniff');
    expect(mock.headers.get('cache-control')).toBe(PRIVATE_REVALIDATE);
    expect(mock.headers.get('etag')).toBe('"abc123"');
    expect(mock.headers.get('content-length')).toBe('11');
    expect(mock.headers.get('content-disposition')).toBe('inline; filename="photo.webp"');

    mock.emitter.emit('close');
    expect(stream.destroyed).toBe(true);
  });

  it('should return 304 Not Modified and destroy underlying stream when If-None-Match matches', () => {
    const stream = Readable.from([Buffer.from('image-bytes')]);
    const mock = createMockResponse('W/"abc123"');

    const result = streamPrivateImageResponse(
      mock.response,
      {
        stream,
        contentType: 'image/png',
        sizeBytes: 11,
        filename: 'photo.png',
        etag: '"abc123"',
      },
      PRIVATE_REVALIDATE,
    );

    expect(result).toBeUndefined();
    expect(mock.getStatus()).toBe(HttpStatus.NOT_MODIFIED);
    expect(mock.isEnded()).toBe(false);
    expect(stream.destroyed).toBe(true);
  });

  it('should suppress ETag and 304 shortcuts when cache control is private, no-store', () => {
    const stream = Readable.from([Buffer.from('avatar')]);
    const mock = createMockResponse('"abc123"');

    const result = streamPrivateImageResponse(
      mock.response,
      {
        stream,
        contentType: 'image/webp',
        sizeBytes: 0,
        filename: 'avatar.webp',
        etag: '"abc123"',
      },
      MEDIA_CACHE_CONTROL_NO_STORE,
    );

    expect(result).toBeInstanceOf(StreamableFile);
    expect(mock.headers.get('cache-control')).toBe(MEDIA_CACHE_CONTROL_NO_STORE);
    expect(mock.headers.get('vary')).toBe(MEDIA_RESPONSE_HEADERS.VARY_COOKIE);
    expect(mock.headers.has('etag')).toBe(false);
    expect(mock.headers.has('content-length')).toBe(false);
    expect(stream.destroyed).toBe(false);
    stream.destroy();
  });
});
