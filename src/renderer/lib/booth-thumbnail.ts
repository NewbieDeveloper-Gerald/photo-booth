import { blobToBytes } from '../../shared/dom/blob';

/**
 * The small copy of a finished layout that the Browse grid shows. It is drawn from the same blob
 * the print was made from, so the grid can never disagree with what came out of the printer.
 */
export const BOOTH_THUMB_WIDTH = 360;

export async function makeBoothThumbnail(blob: Blob, width = BOOTH_THUMB_WIDTH): Promise<Uint8Array> {
  const bitmap = await createImageBitmap(blob);
  try {
    const height = Math.max(1, Math.round((bitmap.height / bitmap.width) * width));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('The thumbnail could not be drawn.');
    context.drawImage(bitmap, 0, 0, width, height);
    const encoded = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.8));
    if (!encoded) throw new Error('The thumbnail could not be encoded.');
    return blobToBytes(encoded);
  } finally {
    bitmap.close();
  }
}
