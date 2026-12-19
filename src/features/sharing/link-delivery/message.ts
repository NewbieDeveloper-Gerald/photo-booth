import type { LinkChannel } from './types';

export type LinkMessageInput = {
  channel: LinkChannel;
  eventName: string;
  link: string;
  expiresAt: string;
  contactText?: string;
};

/**
 * The words the guest receives: short, one link, and an expiry date they can act on.
 */
export function composeLinkMessage({ eventName, link, expiresAt, contactText = '' }: LinkMessageInput): string {
  const date = formatExpiry(expiresAt);
  const lines = [
    `Your photos from ${eventName} are ready to download:`,
    link,
    '',
    `The link works until ${date}.`,
  ];
  if (contactText.trim()) lines.push('', `Questions? ${contactText.trim()}`);
  return lines.join('\n');
}

/** Dates are written the way a guest reads them, not as an ISO string. */
export function formatExpiry(expiresAt: string): string {
  const date = new Date(expiresAt);
  if (Number.isNaN(date.getTime())) return 'the date shown on screen';
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
}
