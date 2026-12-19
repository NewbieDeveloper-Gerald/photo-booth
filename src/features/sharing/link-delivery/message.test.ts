import { describe, expect, it } from 'vitest';
import { composeLinkMessage, formatExpiry } from './message';

const link = 'https://photos.example.com/d/abcdefghijklmnopqrstuv';
const expiresAt = '2026-12-24T10:00:00.000Z';

describe('link message (F28)', () => {
  it('writes an email with the link, the event and the expiry', () => {
    const message = composeLinkMessage({ channel: 'email', eventName: 'Gala Night', link, expiresAt, contactText: 'ask@studio.ph' });
    expect(message).toContain('Your photos from Gala Night are ready to download:');
    expect(message).toContain(link);
    expect(message).toContain('The link works until 24 Dec 2026.');
    expect(message).toContain('Questions? ask@studio.ph');
  });

  it('copes with an expiry it cannot read', () => {
    expect(formatExpiry('not a date')).toBe('the date shown on screen');
    expect(formatExpiry(expiresAt)).toBe('24 Dec 2026');
  });
});
