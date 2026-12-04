import { ipcMain } from 'electron';
import type { IpcContext } from './context.js';
import {
  listBoothGallery, readSessionThumbnail, saveSessionThumbnail,
} from '../../src/features/capture/data/output-repository.js';

/**
 * The booth flow's own channels. Two jobs only: the Browse grid asks for the recent finished
 * layouts of the active event, and the capture path hands over the small preview for the grid.
 * Thumbnails are read here and sent as data URLs, so the renderer never touches the disk and never
 * has to keep a hundred blob URLs alive.
 */
export function registerBoothHandlers(context: IpcContext): void {
  ipcMain.handle('booth:gallery', async (_event, eventId: unknown, limit: unknown) => {
    const entries = listBoothGallery(context.userDataPath, eventId, limit);
    const items: Array<{ id: string; sessionId: string; createdAt: string; url: string }> = [];
    for (const entry of entries) {
      if (!entry.thumbnailPath) continue;
      const bytes = await readSessionThumbnail(context.userDataPath, entry.thumbnailPath).catch(() => null);
      if (!bytes || bytes.length === 0) continue;
      items.push({ id: entry.id, sessionId: entry.sessionId, createdAt: entry.createdAt, url: `data:image/jpeg;base64,${Buffer.from(bytes).toString('base64')}` });
    }
    return items;
  });

  ipcMain.handle('booth:saveThumbnail', async (_event, outputPath: unknown, data: unknown) => {
    await saveSessionThumbnail(context.userDataPath, outputPath, data);
  });
}
