import type { LinkChannel } from './types';

export const MAX_EMAIL_LENGTH = 254;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

export function normaliseEmail(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) throw new Error('Type the email address to send the link to');
  if (trimmed.length > MAX_EMAIL_LENGTH) throw new Error('That email address is too long');
  if (!EMAIL_PATTERN.test(trimmed)) throw new Error('That does not look like an email address');
  return trimmed;
}

/** Validates the typed email address and returns it ready to send. */
export function normaliseTarget(_channel: LinkChannel, value: unknown): string {
  if (typeof value !== 'string') throw new Error('Type the email address');
  return normaliseEmail(value);
}

export function isLinkChannel(value: unknown): value is LinkChannel {
  return value === 'email';
}

/**
 * What the panel is allowed to show afterwards. The booth never displays or stores the whole
 * address again — a guest beside them should not learn where the photos went.
 */
export function maskTarget(_channel: LinkChannel, value: string): string {
  const [local = '', domain = ''] = value.split('@');
  const head = local.slice(0, 1);
  return `${head}${'•'.repeat(Math.max(2, local.length - 1))}@${domain}`;
}
