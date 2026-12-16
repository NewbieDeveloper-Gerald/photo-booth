import type { IpcContext } from './context.js';
import { registerEventHandlers } from './event-handlers.js';
import { registerLayoutHandlers } from './layout-handlers.js';
import { registerPrintingHandlers } from './printing-handlers.js';
import { registerSecurityHandlers } from './security-handlers.js';
import { registerSessionHandlers } from './session-handlers.js';
import { registerSettingsHandlers } from './settings-handlers.js';
import { registerSharingHandlers } from './sharing-handlers.js';
import { registerRetentionHandlers } from './retention-handlers.js';
import { registerStorageHandlers } from './storage-handlers.js';
import { registerRemoteHandlers } from './remote-handlers.js';
import { registerDslrHandlers } from './dslr-handlers.js';
import { registerCameraHostHandlers } from './camera-host-handlers.js';
import { registerBoothHandlers } from './booth-handlers.js';

/** One place to see every IPC channel the renderer may call, grouped by feature. */
export function registerIpcHandlers(context: IpcContext): void {
  registerSettingsHandlers(context);
  registerBoothHandlers(context);
  registerSecurityHandlers(context);
  registerEventHandlers(context);
  registerSessionHandlers(context);
  registerLayoutHandlers(context);
  registerSharingHandlers(context);
  registerPrintingHandlers(context);
  if (context.dslr) registerDslrHandlers(context.dslr);
  if (context.camera) registerCameraHostHandlers(context.camera);
  registerRetentionHandlers(context);
  registerStorageHandlers(context);
  registerRemoteHandlers(context, context.remote ?? null, context.usbLink ?? null);
}
