// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BOOTH_THUMB_WIDTH, makeBoothThumbnail } from './booth-thumbnail';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe('the Browse thumbnail', () => {
  it('draws the finish at the menu width and keeps its shape', async () => {
    const close = vi.fn();
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 1200, height: 1800, close })));
    const drawImage = vi.fn();
    vi.spyOn(document, 'createElement').mockImplementation(((tag: string) => ({
      width: 0, height: 0,
      getContext: () => ({ drawImage }),
      toBlob: (callback: (blob: Blob | null) => void) => callback({ arrayBuffer: async () => new Uint8Array([7, 8, 9]).buffer } as unknown as Blob),
      tagName: tag,
    })) as unknown as typeof document.createElement);

    const bytes = await makeBoothThumbnail(new Blob(['x'], { type: 'image/jpeg' }));
    expect([...bytes]).toEqual([7, 8, 9]);
    expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, BOOTH_THUMB_WIDTH, 540);
    expect(close).toHaveBeenCalled();
  });

  it('fails loudly rather than saving an empty thumbnail', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn(async () => ({ width: 100, height: 100, close: vi.fn() })));
    vi.spyOn(document, 'createElement').mockImplementation((() => ({
      getContext: () => ({ drawImage: () => undefined }),
      toBlob: (callback: (blob: Blob | null) => void) => callback(null),
    })) as unknown as typeof document.createElement);
    await expect(makeBoothThumbnail(new Blob(['x']))).rejects.toThrow('could not be encoded');
  });
});
