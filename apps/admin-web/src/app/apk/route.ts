import { NextResponse } from 'next/server';
import { getLatestAppRelease } from '@/lib/app-release';

export const dynamic = 'force-dynamic';

export async function GET() {
  const { apkUrl } = getLatestAppRelease();
  return NextResponse.redirect(apkUrl, 302);
}
