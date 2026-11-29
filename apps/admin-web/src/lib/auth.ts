import { cookies } from 'next/headers';
import crypto from 'crypto';

const SESSION_COOKIE = 'tym_screen_session';

function getSecret(): string {
  return process.env.TYM_ADMIN_PASSCODE || 'tym2026';
}

export function computeSessionToken(): string {
  return crypto
    .createHmac('sha256', getSecret())
    .update('tym-screen-agency-owner')
    .digest('hex');
}

export async function isAdminAuthenticated(): Promise<boolean> {
  // In local pilot mode without custom passcode lock, allow seamless access once logged in
  const jar = await cookies();
  const val = jar.get(SESSION_COOKIE)?.value;
  return val === computeSessionToken();
}

export async function setAdminSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, computeSessionToken(), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export async function clearAdminSessionCookie(): Promise<void> {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

export function verifyPasscode(input: string): boolean {
  const expected = getSecret();
  const a = Buffer.from(input.trim());
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
