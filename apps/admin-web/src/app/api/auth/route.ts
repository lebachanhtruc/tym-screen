import { NextResponse } from 'next/server';
import {
  clearAdminSessionCookie,
  isAdminAuthenticated,
  setAdminSessionCookie,
  verifyPasscode,
} from '@/lib/auth';

export async function GET() {
  const authed = await isAdminAuthenticated();
  return NextResponse.json({ authenticated: authed });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as { passcode?: string };
    if (!body.passcode || !verifyPasscode(body.passcode)) {
      return NextResponse.json({ error: 'Mã truy cập không đúng.' }, { status: 401 });
    }
    await setAdminSessionCookie();
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE() {
  await clearAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
