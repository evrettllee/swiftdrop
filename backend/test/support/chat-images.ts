import sharp from 'sharp';

const JPEG_SOI_LENGTH = 2;

function makeJpegSegment(markerSecondByte: number, payload: Buffer): Buffer {
  const header = Buffer.alloc(4);
  header[0] = 0xff;
  header[1] = markerSecondByte;
  header.writeUInt16BE(payload.byteLength + 2, 2);
  return Buffer.concat([header, payload]);
}

export async function createSolidPng(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 30, g: 120, b: 210 } },
  })
    .png()
    .toBuffer();
}

export async function createSolidWebp(width: number, height: number): Promise<Buffer> {
  return sharp({
    create: { width, height, channels: 3, background: { r: 210, g: 80, b: 40 } },
  })
    .webp()
    .toBuffer();
}

export async function createOrientationFixtureJpeg(): Promise<Buffer> {
  const width = 12;
  const height = 8;
  const pixels = Buffer.alloc(width * height * 3);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const offset = (y * width + x) * 3;
      const isLeftHalf = x < width / 2;
      pixels[offset] = isLeftHalf ? 240 : 20;
      pixels[offset + 1] = 20;
      pixels[offset + 2] = isLeftHalf ? 20 : 240;
    }
  }

  const baseJpeg = await sharp(pixels, { raw: { width, height, channels: 3 } })
    .withMetadata({ orientation: 6 })
    .withExif({
      IFD0: { Make: 'SwiftDropCam', Orientation: '6' },
      IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '53/1 54/1 0/1', GPSLongitudeRef: 'E' },
    })
    .jpeg({ quality: 95 })
    .toBuffer();

  const xmpPayload = Buffer.from(
    'http://ns.adobe.com/xap/1.0/\x00<?xpacket begin="" id="W5M0MpCehiHzreSzNTczkc9d"?><x:xmpmeta xmlns:x="adobe:ns:meta/">GPS-Secret-XMP</x:xmpmeta><?xpacket end="w"?>',
    'utf8',
  );
  const iptcPayload = Buffer.from(
    'Photoshop 3.0\x008BIM\x04\x04\x00\x00\x00\x00IPTC-Secret',
    'latin1',
  );
  const commentPayload = Buffer.from('secret-exif-comment', 'utf8');

  return Buffer.concat([
    baseJpeg.subarray(0, JPEG_SOI_LENGTH),
    makeJpegSegment(0xe1, xmpPayload),
    makeJpegSegment(0xed, iptcPayload),
    makeJpegSegment(0xfe, commentPayload),
    baseJpeg.subarray(JPEG_SOI_LENGTH),
  ]);
}
