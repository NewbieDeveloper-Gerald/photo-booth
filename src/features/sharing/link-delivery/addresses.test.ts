import { describe, expect, it } from 'vitest';
import { isLinkChannel, maskTarget, normaliseEmail, normaliseTarget } from './addresses';

describe('link delivery addresses (F28)', () => {
  it('accepts ordinary email addresses and rejects things that are not one', () => {
    expect(normaliseEmail('  guest@example.com ')).toBe('guest@example.com');
    expect(normaliseEmail('a.b+tag@photo.example.ph')).toBe('a.b+tag@photo.example.ph');
    expect(() => normaliseEmail('')).toThrow('Type the email address');
    expect(() => normaliseEmail('guest.example.com')).toThrow('does not look like an email address');
    expect(() => normaliseEmail('guest@example')).toThrow('does not look like an email address');
    expect(() => normaliseEmail(`${'a'.repeat(250)}@example.com`)).toThrow('too long');
  });

  it('validates targets for email delivery only', () => {
    expect(normaliseTarget('email', 'guest@example.com')).toBe('guest@example.com');
    expect(() => normaliseTarget('email', undefined)).toThrow('Type the email address');
    expect(isLinkChannel('email')).toBe(true);
    expect(isLinkChannel('sms')).toBe(false);
    expect(isLinkChannel('whatsapp')).toBe(false);
  });

  it('masks what it shows back, so a bystander cannot read the address', () => {
    expect(maskTarget('email', 'guest@example.com')).toBe('g••••@example.com');
    expect(maskTarget('email', 'a@b.co')).toBe('a••@b.co');
  });
});
