import { AVATAR_MAX_DIMENSION, AVATAR_MAX_PIXELS } from '../config/avatar';
import type { AvatarImageFormat } from './avatar-binary-checks';

export type AvatarDimensions = {
  width: number;
  height: number;
};

const WEBP_EXTENDED_CHUNK = 'VP8X';

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i] ?? 0);
  }
  return out;
}

function readUint16BE(bytes: Uint8Array, offset: number): number {
  return (bytes[offset] << 8) | bytes[offset + 1];
}

function readUint16LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8);
}

function readUint24LE(bytes: Uint8Array, offset: number): number {
  return bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16);
}

function readUint32BE(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function readUint32LE(bytes: Uint8Array, offset: number): number {
  return (
    (bytes[offset] |
      (bytes[offset + 1] << 8) |
      (bytes[offset + 2] << 16) |
      (bytes[offset + 3] << 24)) >>>
    0
  );
}

export function areAvatarDimensionsValid(width: number, height: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 1 &&
    height >= 1 &&
    width <= AVATAR_MAX_DIMENSION &&
    height <= AVATAR_MAX_DIMENSION &&
    width * height <= AVATAR_MAX_PIXELS
  );
}

export function readHeaderDimensions(
  bytes: Uint8Array,
  format: AvatarImageFormat,
): AvatarDimensions | null {
  if (format === 'png') {
    if (bytes.byteLength < 24 || readAscii(bytes, 12, 4) !== 'IHDR') {
      return null;
    }
    return { width: readUint32BE(bytes, 16), height: readUint32BE(bytes, 20) };
  }
  if (format === 'webp') {
    return readWebpDimensions(bytes);
  }
  return readJpegDimensions(bytes);
}

function readWebpDimensions(bytes: Uint8Array): AvatarDimensions | null {
  let offset = 12;
  while (offset + 8 <= bytes.byteLength) {
    const chunkType = readAscii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const dataStart = offset + 8;
    if (chunkType === WEBP_EXTENDED_CHUNK && dataStart + 10 <= bytes.byteLength) {
      return {
        width: readUint24LE(bytes, dataStart + 4) + 1,
        height: readUint24LE(bytes, dataStart + 7) + 1,
      };
    }
    if (chunkType === 'VP8 ' && dataStart + 10 <= bytes.byteLength) {
      return {
        width: readUint16LE(bytes, dataStart + 6) & 0x3fff,
        height: readUint16LE(bytes, dataStart + 8) & 0x3fff,
      };
    }
    if (chunkType === 'VP8L' && dataStart + 5 <= bytes.byteLength && bytes[dataStart] === 0x2f) {
      const bits = readUint32LE(bytes, dataStart + 1);
      return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    const nextOffset = dataStart + chunkSize + (chunkSize % 2);
    if (nextOffset <= offset) {
      break;
    }
    offset = nextOffset;
  }
  return null;
}

function isJpegSofMarker(marker: number): boolean {
  return (
    (marker >= 0xc0 && marker <= 0xc3) ||
    (marker >= 0xc5 && marker <= 0xc7) ||
    (marker >= 0xc9 && marker <= 0xcb) ||
    (marker >= 0xcd && marker <= 0xcf)
  );
}

function readJpegDimensions(bytes: Uint8Array): AvatarDimensions | null {
  let offset = 2;
  while (offset + 4 <= bytes.byteLength) {
    if (bytes[offset] !== 0xff) {
      return null;
    }
    while (offset < bytes.byteLength && bytes[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= bytes.byteLength) {
      return null;
    }
    const marker = bytes[offset];
    offset += 1;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) {
      continue;
    }
    if (marker === 0xda || offset + 2 > bytes.byteLength) {
      return null;
    }
    const segmentLength = readUint16BE(bytes, offset);
    if (segmentLength < 2 || offset + segmentLength > bytes.byteLength) {
      return null;
    }
    if (isJpegSofMarker(marker) && offset + 7 <= bytes.byteLength) {
      return { width: readUint16BE(bytes, offset + 5), height: readUint16BE(bytes, offset + 3) };
    }
    offset += segmentLength;
  }
  return null;
}
