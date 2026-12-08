export function clearMulterBuffers(files: readonly (Express.Multer.File | undefined)[]): void {
  for (const file of files) {
    if (file && file.buffer.byteLength > 0) {
      file.buffer = Buffer.alloc(0);
    }
  }
}
