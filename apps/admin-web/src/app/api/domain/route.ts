import { NextResponse } from 'next/server';
import { requireStudioSession } from '@/lib/auth';
import { getCustomDomain, updateCustomDomain } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { errorResponse } = await requireStudioSession();
  if (errorResponse) return errorResponse;
  const customDomain = await getCustomDomain();
  return NextResponse.json({ customDomain });
}

export async function PUT(req: Request) {
  try {
    const { errorResponse } = await requireStudioSession('admin');
    if (errorResponse) return errorResponse;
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
