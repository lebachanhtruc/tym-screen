import { NextResponse } from 'next/server';

const APK_DOWNLOAD_URL =
  process.env.TYM_APK_DOWNLOAD_URL ||
  `${(process.env.R2_PUBLIC_URL || 'https://pub-bd2ddbb9bbed4da4b8f31cdc02d83a32.r2.dev').replace(/\/$/, '')}/downloads/tym-screen-v1.0.0.apk`;

export async function GET() {
  return NextResponse.redirect(APK_DOWNLOAD_URL, 302);
}
