import { NextResponse } from 'next/server';
import {
  clearAdminSessionCookie,
  getStudioSession,
  setAdminSessionCookie,
  setStudioSessionCookie,
  verifyPasscode,
} from '@/lib/auth';
import { authenticateStudioUser } from '@/lib/store';

export async function GET() {
  const session = await getStudioSession();
  return NextResponse.json({
    authenticated: Boolean(session),
    session,
  });
}

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      passcode?: string;
      email?: string;
      password?: string;
    };

    // Mode 1: Client Portal / Staff Email + Password login
    if (body.email && body.password) {
      const session = await authenticateStudioUser(body.email, body.password);
      if (!session) {
        return NextResponse.json(
          { error: 'Email hoặc mật khẩu không đúng (hoặc tài khoản đã bị khóa).' },
          { status: 401 }
        );
      }
      await setStudioSessionCookie(session);
      return NextResponse.json({ ok: true, session });
    }

    // Mode 2: TYM Agency Master Passcode login
    if (!body.passcode || !verifyPasscode(body.passcode)) {
      return NextResponse.json({ error: 'Mã truy cập không đúng.' }, { status: 401 });
    }
    await setAdminSessionCookie();
    const session = await getStudioSession();
    return NextResponse.json({ ok: true, session });
  } catch {
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}

export async function DELETE() {
  await clearAdminSessionCookie();
  return NextResponse.json({ ok: true });
}
