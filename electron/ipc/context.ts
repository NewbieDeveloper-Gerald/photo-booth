import type { BrowserWindow } from 'electron';
import type { Server } from 'node:http';
import type { UsbLinkService } from '../../src/features/remote-guest/node.js';
import type { CameraService } from '../services/camera-service.js';
import type { DslrService } from '../services/dslr-service.js';
import type { RemoteGuestService } from '../services/remote-service.js';

/** Everything the IPC modules need from the app shell, so they own no global state. */
export type IpcContext = {
  userDataPath: string;
  getMainWindow: () => BrowserWindow | null;
  getDownloadServer: () => Server | null;
  requestAppQuit: () => void;
  /** Kicks the print worker right after a job is queued (F18). */
  wakePrintQueue: () => void;
  remote?: RemoteGuestService | null;
  dslr?: DslrService | null;
  usbLink?: UsbLinkService | null;
  camera?: CameraService | null;
};
