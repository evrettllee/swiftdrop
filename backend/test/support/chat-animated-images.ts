import { createSolidPng, createSolidWebp } from './chat-images';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_IHDR_TYPE = 'IHDR';
const PNG_IDAT_TYPE = 'IDAT';
const PNG_IEND_TYPE = 'IEND';

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function makePngChunk(type: string, data: Buffer): Buffer {
  const typeBuffer = Buffer.from(type, 'ascii');
  const lengthBuffer = Buffer.alloc(4);
  lengthBuffer.writeUInt32BE(data.byteLength, 0);
  const crcBuffer = Buffer.alloc(4);
  crcBuffer.writeUInt32BE(crc32(Buffer.concat([typeBuffer, data])), 0);
  return Buffer.concat([lengthBuffer, typeBuffer, data, crcBuffer]);
}

function makeRiffChunk(tag: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.write(tag, 0, 'ascii');
  header.writeUInt32LE(payload.byteLength, 4);
  return payload.byteLength % 2 === 1
    ? Buffer.concat([header, payload, Buffer.alloc(1)])
    : Buffer.concat([header, payload]);
}

export async function createApngFixture(): Promise<Buffer> {
  const png = await createSolidPng(4, 4);
  let offset = PNG_SIGNATURE.byteLength;
  let ihdrChunk: Buffer = Buffer.alloc(0);
  const idatPayloads: Buffer[] = [];

  while (offset + 8 <= png.byteLength) {
    const length = png.readUInt32BE(offset);
    const type = png.subarray(offset + 4, offset + 8).toString('ascii');
    const data = png.subarray(offset + 8, offset + 8 + length);
    if (type === PNG_IHDR_TYPE) {
      ihdrChunk = png.subarray(offset, offset + 12 + length);
    } else if (type === PNG_IDAT_TYPE) {
      idatPayloads.push(data);
    }
    offset += 12 + length;
  }

  const idatData = Buffer.concat(idatPayloads);
  const actlData = Buffer.alloc(8);
  actlData.writeUInt32BE(2, 0);

  const makeFctl = (seq: number) => {
    const buf = Buffer.alloc(26);
    buf.writeUInt32BE(seq, 0);
    buf.writeUInt32BE(4, 4);
    buf.writeUInt32BE(4, 8);
    buf.writeUInt16BE(1, 20);
    buf.writeUInt16BE(10, 22);
    return makePngChunk('fcTL', buf);
  };

  const seqBuf = Buffer.alloc(4);
  seqBuf.writeUInt32BE(2, 0);

  return Buffer.concat([
    PNG_SIGNATURE,
    ihdrChunk,
    makePngChunk('acTL', actlData),
    makeFctl(0),
    makePngChunk(PNG_IDAT_TYPE, idatData),
    makeFctl(1),
    makePngChunk('fdAT', Buffer.concat([seqBuf, idatData])),
    makePngChunk(PNG_IEND_TYPE, Buffer.alloc(0)),
  ]);
}

export async function createAnimatedWebpFixture(): Promise<Buffer> {
  const frameWebp = await createSolidWebp(4, 4);
  const framePayload = frameWebp.subarray(12);
  const vp8xData = Buffer.alloc(10);
  vp8xData[0] = 0x02;
  vp8xData.writeUIntLE(3, 4, 3);
  vp8xData.writeUIntLE(3, 7, 3);

  const anmfHeader = Buffer.alloc(16);
  anmfHeader.writeUIntLE(3, 6, 3);
  anmfHeader.writeUIntLE(3, 9, 3);
  anmfHeader.writeUIntLE(100, 12, 3);
  const anmfData = Buffer.concat([anmfHeader, framePayload]);

  const body = Buffer.concat([
    makeRiffChunk('VP8X', vp8xData),
    makeRiffChunk('ANIM', Buffer.alloc(6)),
    makeRiffChunk('ANMF', anmfData),
    makeRiffChunk('ANMF', anmfData),
  ]);
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(body.byteLength + 4, 4);
  riff.write('WEBP', 8, 'ascii');
  return Buffer.concat([riff, body]);
}

export function createOversizedDimensionPngHeader(): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(9000, 0);
  ihdr.writeUInt32BE(9000, 4);
  ihdr[8] = 8;
  ihdr[9] = 2;
  return Buffer.concat([
    PNG_SIGNATURE,
    makePngChunk(PNG_IHDR_TYPE, ihdr),
    makePngChunk(PNG_IEND_TYPE, Buffer.alloc(0)),
  ]);
}
