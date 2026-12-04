import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initializeStorage } from '../../storage/database/initialize';
import { createSession, listBoothGallery, readSessionThumbnail, saveOriginalPhoto, saveSessionOutput, saveSessionThumbnail } from '../node';
import { loadTemplate } from '../../layouts/node';

const directories: string[] = [];
function setup(): string {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'photobooth-gallery-'));
  directories.push(directory);
  initializeStorage(directory);
  return directory;
}
const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

afterEach(() => {
  for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true });
});

/** A finished session with one saved layout, which is what Browse lists. */
async function finishedSession(directory: string): Promise<{ sessionId: string; outputPath: string }> {
  const { sessionId } = createSession(directory);
  const template = loadTemplate(directory, 'double-strip-3');
  // The session completes when the last slot is saved, which is what makes it listable.
  for (let slot = 1; slot <= template.shots; slot += 1) await saveOriginalPhoto(directory, sessionId, slot, tinyJpeg, 640, 480);
  const outputPath = await saveSessionOutput(directory, sessionId, tinyJpeg, template.page.widthPx, template.page.heightPx);
  return { sessionId, outputPath };
}

describe('the Browse gallery', () => {
  it('lists finished layouts of the event with the thumbnail that sits beside them', async () => {
    const directory = setup();
    const { sessionId, outputPath } = await finishedSession(directory);
    const entries = listBoothGallery(directory, 'default-event', 10);
    expect(entries).toHaveLength(1);
    expect(entries[0]!.sessionId).toBe(sessionId);
    expect(entries[0]!.thumbnailPath).toBe(path.join(path.dirname(outputPath), `thumb-${path.basename(outputPath)}`));
  });

  it('stores and reads the thumbnail the grid draws, and skips a missing one', async () => {
    const directory = setup();
    const { outputPath } = await finishedSession(directory);
    const thumbnailPath = await saveSessionThumbnail(directory, outputPath, tinyJpeg);
    expect(thumbnailPath).not.toBeNull();
    expect([...(await readSessionThumbnail(directory, thumbnailPath))!]).toEqual([...tinyJpeg]);
    expect(await readSessionThumbnail(directory, path.join(path.dirname(outputPath), 'thumb-missing.jpg'))).toBeNull();
  });

  it('refuses to write a thumbnail anywhere outside the photos folder', async () => {
    const directory = setup();
    await expect(saveSessionThumbnail(directory, path.join(directory, 'settings.json'), tinyJpeg)).rejects.toThrow();
  });

  it('does not invent a gallery for another event, and caps how many it returns', async () => {
    const directory = setup();
    await finishedSession(directory);
    expect(listBoothGallery(directory, 'someone-elses-event', 10)).toEqual([]);
    expect(listBoothGallery(directory, 'default-event', 0)).toHaveLength(1);
  });
});
