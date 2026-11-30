import { NextResponse } from 'next/server';
import { getLatestAppRelease } from '@/lib/app-release';

export const dynamic = 'force-dynamic';

export async function GET() {
  return NextResponse.json(getLatestAppRelease(), {
    headers: { 'Cache-Control': 'no-cache' },
  });
}
