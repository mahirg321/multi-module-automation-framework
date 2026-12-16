/** A small PDF made in code, so no real documents are stored in the repo. */
export const pdf = (name: string, sizeKb = 1) => ({
  name,
  mimeType: 'application/pdf',
  buffer: Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(sizeKb * 1024, ' '), Buffer.from('\n%%EOF')]),
});

export const textFile = (name: string) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from('just text') });
