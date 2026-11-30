import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import type { StudioSession } from './types';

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

export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPassword(plain: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const derived = crypto.scryptSync(plain, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function signSessionToken(session: StudioSession): string {
  const payload = Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(`v2.${payload}`)
    .digest('hex');
  return `v2.${payload}.${sig}`;
}

export function parseSignedSessionToken(token: string | undefined | null): StudioSession | null {
  if (!token) return null;

  // Backward compatibility: existing legacy master passcode cookie remains valid as TYM Admin
  if (token === computeSessionToken()) {
    return {
      role: 'admin',
      userId: 'agency-master',
      email: 'admin@tymproduction.ca',
      displayName: 'TYM Production Admin',
      venueId: null,
    };
  }

  if (!token.startsWith('v2.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(`v2.${payload}`)
    .digest('hex');

  const sigBuf = Buffer.from(sig, 'utf8');
  const expBuf = Buffer.from(expectedSig, 'utf8');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as StudioSession;
    if (parsed.role !== 'admin' && parsed.role !== 'venue_owner') return null;
    return parsed;
  } catch {
    return null;
  }
}

export async function getStudioSession(): Promise<StudioSession | null> {
  const jar = await cookies();
  const val = jar.get(SESSION_COOKIE)?.value;
  return parseSignedSessionToken(val);
}

export async function requireStudioSession(
  requiredRole?: 'admin'
): Promise<
  | { session: StudioSession; errorResponse: null }
  | { session: null; errorResponse: NextResponse }
> {
  const session = await getStudioSession();
  if (!session) {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: 'Chưa đăng nhập. Vui lòng đăng nhập vào TYM Screen Studio.' },
        { status: 401 }
      ),
    };
  }
  if (requiredRole === 'admin' && session.role !== 'admin') {
    return {
      session: null,
      errorResponse: NextResponse.json(
        { error: 'Chỉ tài khoản TYM Admin mới có quyền thực hiện thao tác này.' },
        { status: 403 }
      ),
    };
  }
  return { session, errorResponse: null };
}

export function isCronAuthorized(req: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get('authorization')?.trim();
  const url = new URL(req.url);
  const querySecret = url.searchParams.get('secret')?.trim();

  // Official Vercel Cron sends x-vercel-cron header (and Authorization: Bearer CRON_SECRET if configured)
  if (secret) {
    return authHeader === `Bearer ${secret}` || querySecret === secret;
  }
  return req.headers.get('x-vercel-cron') === '1';
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const session = await getStudioSession();
  return Boolean(session);
}

export async function setStudioSessionCookie(session: StudioSession): Promise<void> {
  const jar = await cookies();
  jar.set(SESSION_COOKIE, signSessionToken(session), {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 24 * 14, // 14 days
  });
}

export async function setAdminSessionCookie(): Promise<void> {
  await setStudioSessionCookie({
    role: 'admin',
    userId: 'agency-master',
    email: 'admin@tymproduction.ca',
    displayName: 'TYM Production Admin',
    venueId: null,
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
