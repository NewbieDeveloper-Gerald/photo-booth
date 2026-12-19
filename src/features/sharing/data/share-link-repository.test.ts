import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { initializeStorage } from '../../storage/database/initialize';
import { createSession, saveOriginalPhoto } from '../../capture/node';
import { createSessionShareLink } from './share-link-repository';

const directories: string[] = [];
afterEach(() => { for (const directory of directories.splice(0)) fs.rmSync(directory, { recursive: true, force: true }); });

const tinyJpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);

async function completedSession(): Promise<{ directory: string; sessionId: string }> {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'photobooth-share-link-'));
  directories.push(directory);
  initializeStorage(directory);
  const { sessionId } = createSession(directory);
  for (const slot of [1, 2, 3]) await saveOriginalPhoto(directory, sessionId, slot, tinyJpeg, 640, 480);
  return { directory, sessionId };
}

describe('createSessionShareLink', () => {
  it('permits RFC-1918 private LAN HTTP origins when allowLocalOrigin is true', async () => {
    const { directory, sessionId } = await completedSession();
    const first = createSessionShareLink(directory, sessionId, 'http://192.168.1.50:47625', { allowLocalOrigin: true });
    expect(first.url).toMatch(/^http:\/\/192\.168\.1\.50:47625\/d\/[A-Za-z0-9_-]{22}$/);
    expect(first.local).toBe(true);

    const second = createSessionShareLink(directory, sessionId, 'http://10.0.0.5:47625', { allowLocalOrigin: true });
    expect(second.url).toMatch(/^http:\/\/10\.0\.0\.5:47625\/d\/[A-Za-z0-9_-]{22}$/);
    expect(second.local).toBe(true);

    const third = createSessionShareLink(directory, sessionId, 'http://172.16.0.1:47625', { allowLocalOrigin: true });
    expect(third.local).toBe(true);

    const loopback = createSessionShareLink(directory, sessionId, 'http://localhost:47625', { allowLocalOrigin: true });
    expect(loopback.local).toBe(true);
  });

  it('rejects public or non-LAN HTTP origins even when allowLocalOrigin is true', async () => {
    const { directory, sessionId } = await completedSession();
    for (const origin of ['http://example.com', 'http://8.8.8.8:47625', 'http://172.15.0.1:47625', 'http://172.32.0.1:47625']) {
      expect(() => createSessionShareLink(directory, sessionId, origin, { allowLocalOrigin: true }))
        .toThrow('Download URL must be an HTTPS site origin');
    }
    expect(() => createSessionShareLink(directory, sessionId, 'http://192.168.1.50:47625/sub', { allowLocalOrigin: true }))
      .toThrow('Download URL must be an HTTPS site origin');
  });

  it('rejects private LAN HTTP origins by default when allowLocalOrigin is omitted or false', async () => {
    const { directory, sessionId } = await completedSession();
    expect(() => createSessionShareLink(directory, sessionId, 'http://192.168.1.50:47625'))
      .toThrow('Download URL must be an HTTPS site origin');
    expect(() => createSessionShareLink(directory, sessionId, 'http://192.168.1.50:47625', { allowLocalOrigin: false }))
      .toThrow('Download URL must be an HTTPS site origin');
  });

  it('keeps HTTPS origins backwards-compatible without local flag', async () => {
    const { directory, sessionId } = await completedSession();
    const result = createSessionShareLink(directory, sessionId, 'https://photos.example.com');
    expect(result.url).toMatch(/^https:\/\/photos\.example\.com\/d\/[A-Za-z0-9_-]{22}$/);
    expect(result.local).toBeUndefined();
  });
});
