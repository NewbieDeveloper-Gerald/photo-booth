import { openDatabase } from '../../storage/database/connection';
import { isSessionId } from '../../../shared/validation/identifiers';
import { generateSessionToken } from '../share-token';

function isPrivateLanHost(hostname: string): boolean {
  if (hostname === 'localhost' || hostname === '127.0.0.1') return true;
  const parts = hostname.split('.');
  if (parts.length !== 4 || parts.some((part) => !/^(?:0|[1-9]\d{0,2})$/.test(part) || Number(part) > 255)) return false;
  const [a, b] = parts.map(Number) as [number, number, number, number];
  return a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
}

export function createSessionShareLink(
  userDataPath: string,
  sessionIdValue: unknown,
  baseUrlValue: unknown,
  options?: { allowLocalOrigin?: boolean },
): { url: string; expiresAt: string; local?: boolean } {
  if (!isSessionId(sessionIdValue) || typeof baseUrlValue !== 'string') throw new Error('Invalid share-link request');
  let baseUrl: URL;
  try { baseUrl = new URL(baseUrlValue); } catch { throw new Error('Configure a valid HTTPS download URL first'); }
  const isLocalHttp = baseUrl.protocol === 'http:' && options?.allowLocalOrigin === true && isPrivateLanHost(baseUrl.hostname);
  if ((baseUrl.protocol !== 'https:' && !isLocalHttp) || baseUrl.username || baseUrl.password || baseUrl.search || baseUrl.hash || baseUrl.pathname !== '/') {
    throw new Error('Download URL must be an HTTPS site origin');
  }
  const database = openDatabase(userDataPath);
  try {
    const session = database.prepare(`SELECT s.status, e.expiry_days FROM sessions s JOIN events e ON e.id = s.event_id WHERE s.id = ?`).get(sessionIdValue) as { status: string; expiry_days: number } | undefined;
    if (!session || session.status !== 'completed') throw new Error('Only completed sessions can be shared');
    const token = generateSessionToken();
    const expiresAt = new Date(Date.now() + session.expiry_days * 24 * 60 * 60 * 1000).toISOString();
    database.prepare("UPDATE sessions SET public_token = ?, token_expires_at = ?, updated_at = datetime('now') WHERE id = ?")
      .run(token, expiresAt, sessionIdValue);
    return isLocalHttp ? { url: `${baseUrl.origin}/d/${token}`, expiresAt, local: true } : { url: `${baseUrl.origin}/d/${token}`, expiresAt };
  } finally { database.close(); }
}
