export type ImageMagicFormat = 'jpeg' | 'png' | 'webp';

const JPEG_HEADER = [0xff, 0xd8, 0xff] as const;
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const RIFF_HEADER = [0x52, 0x49, 0x46, 0x46] as const;
const WEBP_MARKER = [0x57, 0x45, 0x42, 0x50] as const;
const FTYP_MARKER = 'ftyp';
const PNG_ANIMATED_CHUNKS = new Set(['acTL', 'fcTL', 'fdAT']);
const WEBP_ANIMATION_CHUNKS = new Set(['ANIM', 'ANMF']);
const WEBP_EXTENDED_CHUNK = 'VP8X';
const WEBP_ANIMATION_FLAG = 0x02;
const HEIC_BRANDS = new Set([
  'heic',
  'heix',
  'hevc',
  'hevx',
  'heim',
  'heis',
  'hevm',
  'hevs',
  'mif1',
  'msf1',
]);

function matchesBytes(bytes: Uint8Array, offset: number, pattern: readonly number[]): boolean {
  if (bytes.byteLength < offset + pattern.length) {
    return false;
  }

  for (let i = 0; i < pattern.length; i += 1) {
    if (bytes[offset + i] !== pattern[i]) {
      return false;
    }
  }

  return true;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  let out = '';

  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[start + i] ?? 0);
  }

  return out;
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

export function detectImageMagicFormat(bytes: Uint8Array): ImageMagicFormat | null {
  if (matchesBytes(bytes, 0, JPEG_HEADER)) {
    return 'jpeg';
  }

  if (matchesBytes(bytes, 0, PNG_HEADER)) {
    return 'png';
  }

  if (
    bytes.byteLength >= 12 &&
    matchesBytes(bytes, 0, RIFF_HEADER) &&
    matchesBytes(bytes, 8, WEBP_MARKER)
  ) {
    return 'webp';
  }

  return null;
}

export function isHeicBytes(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12 || readAscii(bytes, 4, 4) !== FTYP_MARKER) {
    return false;
  }

  const boxSize = Math.min(bytes.byteLength, Math.max(12, readUint32BE(bytes, 0)));

  if (HEIC_BRANDS.has(readAscii(bytes, 8, 4).toLowerCase())) {
    return true;
  }

  for (let offset = 16; offset + 4 <= boxSize; offset += 4) {
    if (HEIC_BRANDS.has(readAscii(bytes, offset, 4).toLowerCase())) {
      return true;
    }
  }

  return false;
}

export function isAnimatedPngBytes(bytes: Uint8Array): boolean {
  let offset = 8;

  while (offset + 8 <= bytes.byteLength) {
    const length = readUint32BE(bytes, offset);
    const type = readAscii(bytes, offset + 4, 4);

    if (PNG_ANIMATED_CHUNKS.has(type)) {
      return true;
    }

    if (type === 'IEND' || offset + 12 + length > bytes.byteLength) {
      break;
    }

    offset += 12 + length;
  }

  return false;
}

export function isAnimatedWebpBytes(bytes: Uint8Array): boolean {
  let offset = 12;

  while (offset + 8 <= bytes.byteLength) {
    const chunkType = readAscii(bytes, offset, 4);
    const chunkSize = readUint32LE(bytes, offset + 4);
    const dataStart = offset + 8;

    if (WEBP_ANIMATION_CHUNKS.has(chunkType)) {
      return true;
    }

    if (
      chunkType === WEBP_EXTENDED_CHUNK &&
      dataStart < bytes.byteLength &&
      (bytes[dataStart] & WEBP_ANIMATION_FLAG) !== 0
    ) {
      return true;
    }

    const nextOffset = dataStart + chunkSize + (chunkSize % 2);

    if (nextOffset <= offset) {
      break;
    }

    offset = nextOffset;
  }

  return false;
}
