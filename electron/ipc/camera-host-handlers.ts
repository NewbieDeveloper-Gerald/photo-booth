import { ipcMain } from 'electron';
import type { CameraService } from '../services/camera-service.js';

function assertDeviceId(value: unknown): string {
  if (typeof value !== 'string' || !value) throw new Error('Choose a valid camera first.');
  return value;
}

function assertSettingsMap(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid camera settings.');
  const clean: Record<string, string> = {};
  for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
    if (typeof item === 'string') clean[key] = item;
  }
  return clean;
}

/**
 * The camera host channels (Phase 1, Canon EDSDK). Live-view frames are pushed on `camera:frame`;
 * the renderer never spawns a process and never sees a path outside the booth's own temp folder.
 */
export function registerCameraHostHandlers(camera: CameraService): void {
  ipcMain.handle('camera:status', () => camera.status());
  ipcMain.handle('camera:list', () => camera.list());
  ipcMain.handle('camera:capabilities', (_event, deviceId: unknown) => camera.capabilities(assertDeviceId(deviceId)));
  ipcMain.handle('camera:settings', (_event, deviceId: unknown) => camera.settings(assertDeviceId(deviceId)));
  ipcMain.handle('camera:setSettings', (_event, deviceId: unknown, role: unknown, settings: unknown) =>
    camera.setSettings(assertDeviceId(deviceId), role === 'capture' ? 'capture' : 'liveView', assertSettingsMap(settings)));
  ipcMain.handle('camera:liveViewStart', (_event, deviceId: unknown) => camera.startLiveView(assertDeviceId(deviceId)));
  ipcMain.handle('camera:liveViewStop', () => camera.stopLiveView());
  ipcMain.handle('camera:focus', (_event, deviceId: unknown) => camera.focus(assertDeviceId(deviceId)));
  ipcMain.handle('camera:shutter', (_event, deviceId: unknown) => camera.shutter(assertDeviceId(deviceId)));
  ipcMain.handle('camera:download', (_event, deviceId: unknown) => camera.download(assertDeviceId(deviceId)));
}
