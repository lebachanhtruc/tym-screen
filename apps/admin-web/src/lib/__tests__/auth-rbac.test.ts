import { describe, expect, it } from 'vitest';
import {
  computeSessionToken,
  hashPassword,
  parseSignedSessionToken,
  signSessionToken,
  verifyPassword,
} from '../auth';

describe('Sprint 4 RBAC Auth — scrypt passwords & signed HMAC role cookies', () => {
  it('hashes and verifies passwords with unique random salts', () => {
    const h1 = hashPassword('patisserie2026');
    const h2 = hashPassword('patisserie2026');
    expect(h1).not.toBe(h2);
    expect(h1.startsWith('scrypt:')).toBe(true);
    expect(verifyPassword('patisserie2026', h1)).toBe(true);
    expect(verifyPassword('wrong-pass', h1)).toBe(false);
    expect(verifyPassword('patisserie2026', 'malformed')).toBe(false);
  });

  it('signs and validates venue_owner sessions and rejects tampered payloads', () => {
    const token = signSessionToken({
      role: 'venue_owner',
      userId: 'user-1',
      email: 'owner@patisseriedzung.ca',
      displayName: 'Pâtisserie Dzung',
      venueId: 'venue-123',
    });

    const parsed = parseSignedSessionToken(token);
    expect(parsed?.role).toBe('venue_owner');
    expect(parsed?.venueId).toBe('venue-123');
    expect(parsed?.email).toBe('owner@patisseriedzung.ca');

    // Tampered signature must fail cleanly
    const parts = token.split('.');
    const tampered = `${parts[0]}.${parts[1]}.${'0'.repeat(64)}`;
    expect(parseSignedSessionToken(tampered)).toBeNull();
  });

  it('maintains backward compatibility with legacy master passcode admin cookie', () => {
    const legacy = computeSessionToken();
    const parsed = parseSignedSessionToken(legacy);
    expect(parsed?.role).toBe('admin');
    expect(parsed?.venueId).toBeNull();
  });

  it('enforces server-side session token expiration (exp claim)', () => {
    const now = 1_750_000_000_000;
    const token = signSessionToken({
      role: 'venue_owner',
      userId: 'user-exp',
      email: 'owner@venue.ca',
      displayName: 'Owner',
      venueId: 'venue-1',
      exp: now + 60_000,
    });

    expect(parseSignedSessionToken(token, now + 30_000)?.userId).toBe('user-exp');
    expect(parseSignedSessionToken(token, now + 120_000)).toBeNull();
  });
});
