import { app, BrowserWindow, dialog, session } from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import type { Server } from 'node:http';
import { DATABASE_FILE_NAME, initializeStorage } from '../src/features/storage/node.js';
import { ensureBuiltinTemplates } from '../src/features/layouts/node.js';
import { mockUploadAdapter, recoverInterruptedUploads, startUploadScheduler } from '../src/features/sharing/node.js';
import { startRetentionScheduler } from '../src/features/retention/node.js';
import { recoverInterruptedPrintJobs, startPrintQueueScheduler } from '../src/features/printing/node.js';
import { registerIpcHandlers } from './ipc/registry.js';
import { startDownloadServer } from './services/download-service.js';
import { startRemoteGuestService, type RemoteGuestService } from './services/remote-service.js';
import { ElectronSystemPrinter } from './devices/system-printer.js';
import { startDslrService, type DslrService } from './services/dslr-service.js';
import { startAndroidUsbService } from './services/android-usb-service.js';
import { readRemoteToken } from '../src/features/remote-guest/node.js';
import { createBoothWindowController } from './windows/booth-window.js';
import { startCameraService, type CameraService } from './services/camera-service.js';
import { chooseUserDataFolder } from '../src/shared/paths/user-data-path.js';
import { hasAdminPin } from '../src/features/security/node.js';

// Identity (Boothwright) and data folder. The product name is new; the folder a booth has been
// writing to is not something a rename gets to change, so the existing one wins when it is there.
app.setName('Boothwright');
app.setPath('userData', path.join(app.getPath('appData'), chooseUserDataFolder({
  exists: (folder) => fs.existsSync(path.join(app.getPath('appData'), folder)),
})));

const singleInstance = app.requestSingleInstanceLock();
if (!singleInstance) {
  app.quit();
}

const boothWindow = createBoothWindowController({
  canCloseWithoutPin: () => {
    try { return !hasAdminPin(app.getPath('userData')); } catch { return true; }
  },
});
let mainWindow: BrowserWindow | null = null;
let downloadServer: Server | null = null;
let remoteGuest: RemoteGuestService | null = null;
let dslr: DslrService | null = null;
let camera: CameraService | null = null;

function createAndTrackMainWindow(): BrowserWindow {
  const window = boothWindow.create();
  window.on('closed', () => { if (mainWindow === window) mainWindow = null; });
  return window;
}

app.on('second-instance', () => {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.focus();
});

/**
 * A failure this early has no window to show it in, and an unhandled rejection leaves a blank
 * window and a stack trace in the terminal — which is exactly how the `table templates already
 * exists` upgrade failure looked. Say what went wrong, where the database is, and stop.
 */
function reportStartupFailure(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  const userDataPath = app.getPath('userData');
  const databasePath = path.join(userDataPath, DATABASE_FILE_NAME);
  console.error(error);
  let details = '';
  try {
    const logPath = path.join(userDataPath, 'startup-error.log');
    fs.writeFileSync(logPath, `${new Date().toISOString()}\n${message}\n\n${error instanceof Error ? error.stack ?? '' : ''}\n`);
    details = `\n\nDetails written to ${logPath}`;
  } catch {
    // The dialog carries the message either way; a log we cannot write is not worth failing over.
  }
  dialog.showErrorBox('Boothwright could not start', `${message}\n\nDatabase: ${databasePath}${details}`);
  // Quit through the normal path: terminating straight from inside the message box left the
  // Electron process in a fast-fail crash on Windows.
  process.exitCode = 1;
  app.quit();
}

if (singleInstance) app.whenReady().then(async () => {
  const userDataPath = app.getPath('userData');
  // An older database may have been adopted or rebuilt on the way; say so in the terminal.
  for (const repair of initializeStorage(userDataPath)) console.warn(`schema: ${repair}`);
  ensureBuiltinTemplates(userDataPath);
  recoverInterruptedUploads(userDataPath);
  recoverInterruptedPrintJobs(userDataPath);
  // Background sync (F14): resumes queued uploads at startup and retries with backoff.
  const stopUploadScheduler = startUploadScheduler({ userDataPath, adapter: mockUploadAdapter, onError: (message) => console.warn(message) });
  app.on('will-quit', stopUploadScheduler);
  // Daily retention sweep (F15): expired guest links take their photos with them.
  const stopRetentionScheduler = startRetentionScheduler({ userDataPath, onError: (message) => console.warn(message) });
  app.on('will-quit', stopRetentionScheduler);
  downloadServer = await startDownloadServer(userDataPath);
  // The tablet guest screen (F22): started now, switched on by the operator, token in the URL.
  remoteGuest = await startRemoteGuestService({
    userDataPath,
    onClientsChanged: () => {
      const info = remoteGuest?.info();
      if (info && mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('remote:status', info);
    },
  });

  // The print worker (F18): queued sheets print in order, retried after a pause or a restart.
  const printQueue = startPrintQueueScheduler({
    userDataPath, printer: new ElectronSystemPrinter(), onError: (message) => console.warn(message),
  });
  app.on('will-quit', printQueue.stop);

  // The USB cable link (F22 extension): adb reverse maps the tablet port, so a phone on a cable
  // shows the guest screen with no internet, no router and no typing.
  const usbLink = startAndroidUsbService(() => readRemoteToken(userDataPath));

  // The tether camera (F26): the helper only runs while live view or a capture asks for it.
  dslr = startDslrService(() => mainWindow);
  app.on('will-quit', () => dslr?.dispose());

  // The EDSDK camera (Phase 1): a supervised host process that owns Canon's SDK. Absent host or
  // missing EDSDK files are not failures — the booth simply keeps using a webcam.
  camera = startCameraService(() => mainWindow);
  app.on('will-quit', () => camera?.dispose());

  registerIpcHandlers({
    userDataPath,
    wakePrintQueue: printQueue.wake,
    getMainWindow: () => mainWindow,
    getDownloadServer: () => downloadServer,
    requestAppQuit: () => {
      // A close only goes through once the controller allows it; the exit prompt already checked the PIN.
      boothWindow.permitClose();
      app.quit();
    },
    remote: remoteGuest,
    dslr,
    usbLink,
    camera,
  });

  session.defaultSession.setPermissionRequestHandler((_webContents, permission, callback) => {
    callback(permission === 'media');
  });

  mainWindow = createAndTrackMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) mainWindow = createAndTrackMainWindow();
  });
}).catch(reportStartupFailure);

// Tear down HTTP/WS servers in will-quit (after close has been permitted), never in before-quit
// where a blocked kiosk close would leave the running booth with dead servers.
app.on('will-quit', () => {
  if (downloadServer) {
    downloadServer.closeAllConnections?.();
    downloadServer.close();
    downloadServer = null;
  }
  if (remoteGuest) {
    void remoteGuest.stop().catch(() => undefined);
    remoteGuest = null;
  }
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
