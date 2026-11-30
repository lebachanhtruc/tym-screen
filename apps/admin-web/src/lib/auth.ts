import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import crypto from 'crypto';
import type { StudioSession } from './types';

const SESSION_COOKIE = 'tym_screen_session';
export const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 14; // 14 days

/** Production deployments set TYM_ADMIN_PASSCODE, TYM_SESSION_SECRET, and CRON_SECRET as Vercel Secrets. */
function getPasscodeSecret(): string {
  return process.env.TYM_ADMIN_PASSCODE || 'tym2026';
}

function getSigningSecret(): string {
  return process.env.TYM_SESSION_SECRET?.trim() || getPasscodeSecret();
}

function safeTimingEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function computeSessionToken(): string {
  return crypto
    .createHmac('sha256', getSigningSecret())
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

export function signSessionToken(session: StudioSession, ttlMs = SESSION_TTL_MS): string {
  const withExp: StudioSession = {
    ...session,
    exp: typeof session.exp === 'number' ? session.exp : Date.now() + ttlMs,
  };
  const payload = Buffer.from(JSON.stringify(withExp), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSigningSecret())
    .update(`v2.${payload}`)
    .digest('hex');
  return `v2.${payload}.${sig}`;
}

export function parseSignedSessionToken(
  token: string | undefined | null,
  nowMs = Date.now()
): StudioSession | null {
  if (!token) return null;

  // Backward compatibility: existing legacy master passcode cookie remains valid as TYM Admin
  if (safeTimingEqualString(token, computeSessionToken())) {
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
    .createHmac('sha256', getSigningSecret())
    .update(`v2.${payload}`)
    .digest('hex');

  if (!safeTimingEqualString(sig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as StudioSession;
    if (parsed.role !== 'admin' && parsed.role !== 'venue_owner') return null;
    if (typeof parsed.exp === 'number' && parsed.exp < nowMs) {
      return null;
    }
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
    const bearerMatch = authHeader ? safeTimingEqualString(authHeader, `Bearer ${secret}`) : false;
    const queryMatch = querySecret ? safeTimingEqualString(querySecret, secret) : false;
    return bearerMatch || queryMatch;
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
    secure: process.env.NODE_ENV === 'production',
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
  const expected = getPasscodeSecret();
  return safeTimingEqualString(input.trim(), expected);
}
