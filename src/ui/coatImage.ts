const TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_BYTES = 10 * 1024 * 1024;
const MAX_SIDE = 1024;

/** Validates an uploaded picture and shrinks it to what the coat needs. */
export async function prepareImage(file: File): Promise<Blob> {
  if (!TYPES.includes(file.type)) throw new Error('Please choose a PNG, JPEG or WebP image.');
  if (file.size > MAX_BYTES) throw new Error('That image is larger than 10 MB.');

  const source = await createImageBitmap(file).catch(() => {
    throw new Error('That file could not be read as an image.');
  });
  const scale = Math.min(1, MAX_SIDE / Math.max(source.width, source.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(source.width * scale));
  canvas.height = Math.max(1, Math.round(source.height * scale));
  canvas.getContext('2d')!.drawImage(source, 0, 0, canvas.width, canvas.height);
  source.close();

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The image could not be processed.'))), 'image/webp', 0.9),
  );
}
