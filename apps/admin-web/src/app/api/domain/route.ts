import { NextResponse } from 'next/server';
import { getStudioSession } from '@/lib/auth';
import { getCustomDomain, updateCustomDomain } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const customDomain = await getCustomDomain();
  return NextResponse.json({ customDomain });
}

export async function PUT(req: Request) {
  try {
    const session = await getStudioSession();
    if (!session || session.role !== 'admin') {
      return NextResponse.json({ error: 'Chỉ TYM Admin mới có quyền đổi tên miền.' }, { status: 403 });
    }
    const body = (await req.json()) as { customDomain?: string | null };
    const customDomain = await updateCustomDomain(body.customDomain ?? null);
    return NextResponse.json({ customDomain });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to save custom domain' },
      { status: 400 }
    );
  }
}
