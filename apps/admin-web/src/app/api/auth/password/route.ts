import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { changeStudioUserPassword, recordAuditLog } from '@/lib/store';
import { checkRateLimit, getClientIp } from '@/lib/rate-limit';

export async function POST(req: Request) {
  try {
    const { session, errorResponse } = await requireStudioSession();
    if (errorResponse || !session) return errorResponse!;

    if (session.role === 'admin' && session.userId === 'agency-master') {
      return NextResponse.json(
        {
          error:
            'Mã truy cập TYM Admin Master được quản lý bằng biến môi trường mật TYM_ADMIN_PASSCODE trên Vercel.',
        },
        { status: 400 }
      );
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit(`pw-change:${session.userId}:${ip}`, 8, 15 * 60_000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: 'Thử đổi mật khẩu quá nhiều lần. Vui lòng thử lại sau 15 phút.' },
        { status: 429 }
      );
    }

    const body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };

    if (!body.currentPassword || !body.newPassword) {
      return NextResponse.json(
        { error: 'Vui lòng nhập đầy đủ mật khẩu hiện tại và mật khẩu mới.' },
        { status: 400 }
      );
    }

    await changeStudioUserPassword({
      userId: session.userId,
      currentPassword: body.currentPassword,
      newPassword: body.newPassword,
    });

    await recordAuditLog({
      session,
      action: 'user.password_change',
      targetType: 'user',
      targetId: session.userId,
      targetName: session.email,
      summary: `${session.displayName} đã tự đổi mật khẩu tài khoản.`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Đổi mật khẩu thất bại.' },
      { status: 400 }
    );
  }
}
