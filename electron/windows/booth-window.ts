import { BrowserWindow, app, shell } from 'electron';
import path from 'node:path';
import { isBlockedKioskShortcut } from '../../src/features/security/index.js';

const WINDOW_BOUNDS = { width: 1280, height: 800, minWidth: 900, minHeight: 600 };
const BACKGROUND_COLOR = '#fafafa';

export type BoothWindowController = {
  create: () => BrowserWindow;
};

/**
 * The desktop booth window. Hardening (F21): DevTools, reload and in-app navigation are closed off
 * once packaged, while safe http/https links open in the system browser. Closing the window always
 * succeeds directly with no operator PIN gate.
 */
export function createBoothWindowController(): BoothWindowController {
  const isPackaged = app.isPackaged;
  const create = (): BrowserWindow => {
    const window = new BrowserWindow({
      ...WINDOW_BOUNDS,
      title: 'Boothwright',
      backgroundColor: BACKGROUND_COLOR,
      webPreferences: {
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        devTools: !isPackaged,
        spellcheck: false,
        preload: path.join(__dirname, '..', 'preload.js'),
      },
    });
    // Keep external http/https links (share preview) usable in the system browser
    // while denying popups and webviews inside the booth window.
    window.webContents.setWindowOpenHandler(({ url }) => {
      try {
        const parsed = new URL(url);
        if (parsed.protocol === 'http:' || parsed.protocol === 'https:') void shell.openExternal(parsed.toString());
      } catch { /* ignore malformed URLs */ }
      return { action: 'deny' };
    });
    window.webContents.on('will-navigate', (event) => { if (isPackaged) event.preventDefault(); });
    window.webContents.on('will-attach-webview', (event) => event.preventDefault());
    window.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return;
      if (!isBlockedKioskShortcut({ key: input.key, control: input.control, shift: input.shift, alt: input.alt, meta: input.meta })) return;
      if (isPackaged) event.preventDefault();
    });
    window.webContents.on('context-menu', (event) => { if (isPackaged) event.preventDefault(); });
    const loadPromise = process.env.VITE_DEV_SERVER_URL
      ? window.loadURL(process.env.VITE_DEV_SERVER_URL)
      : window.loadFile(path.join(app.getAppPath(), 'dist/index.html'));
    loadPromise.catch((error) => console.error('Failed to load booth window:', error));
    return window;
  };
  return { create };
}
