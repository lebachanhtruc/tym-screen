import { NextResponse } from 'next/server';
import { getStudioSession } from '@/lib/auth';
import { createStudioUser, deleteStudioUser, listStudioUsers, recordAuditLog } from '@/lib/store';
import type { StudioUserRole } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await getStudioSession();
  if (!session || session.role !== 'admin') {
    return NextResponse.json({ error: 'Chỉ TYM Admin mới có quyền quản lý tài khoản.' }, { status: 403 });
  }
  const users = await listStudioUsers();
  return NextResponse.json({ users });
}

export async function POST(req: Request) {
  try {
    const session = await getStudioSession();
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Chỉ TYM Admin mới có quyền tạo tài khoản.' }, { status: 403 });
    }
    const body = (await req.json()) as {
      email?: string;
      displayName?: string;
      password?: string;
      role?: StudioUserRole;
      venueId?: string | null;
    };
    const role: StudioUserRole = body.role === 'admin' ? 'admin' : 'venue_owner';
    const user = await createStudioUser({
      email: body.email ?? '',
      displayName: body.displayName ?? '',
      password: body.password ?? '',
      role,
      venueId: body.venueId ?? null,
    });
    await recordAuditLog({
      session,
      venueId: user.venueId,
      action: 'user.create',
      targetType: 'user',
      targetId: user.id,
      targetName: user.email,
      summary: `Cấp tài khoản ${role} cho ${user.displayName} (${user.email})`,
    });
    return NextResponse.json({ user }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể tạo tài khoản' },
      { status: 400 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const session = await getStudioSession();
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Chỉ TYM Admin mới có quyền xóa tài khoản.' }, { status: 403 });
    }
    const url = new URL(req.url);
    const id = url.searchParams.get('id')?.trim();
    if (!id) {
      return NextResponse.json({ error: 'Thiếu mã tài khoản (id).' }, { status: 400 });
    }
    await deleteStudioUser(id);
    return NextResponse.json({ ok: true, id });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Không thể xóa tài khoản' },
      { status: 400 }
    );
  }
}
