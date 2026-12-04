import { ipcMain } from 'electron';
import type { IpcContext } from './context.js';

/**
 * The three buttons in the booth's own title strip. Close is not one of them: the window's close
 * handler already turns that into the PIN exit prompt, so the renderer simply calls window.close().
 * Minimise and full-screen are safe for a guest to reach — neither leaves the booth.
 */
export function registerWindowHandlers(context: IpcContext): void {
  ipcMain.handle('window:minimize', () => {
    context.getMainWindow()?.minimize();
  });
  ipcMain.handle('window:toggleFullScreen', () => {
    const window = context.getMainWindow();
    if (!window) return;
    window.setFullScreen(!window.isFullScreen());
  });
}
