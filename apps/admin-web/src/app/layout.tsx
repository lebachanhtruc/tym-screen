import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-sans',
  display: 'swap',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-mono',
  display: 'swap',
});

export const metadata: Metadata = {
  metadataBase: new URL('https://tym-screen.vercel.app'),
  title: 'TYM Screen v2.0 · Commercial Cloud TV Signage SaaS & Android TV v1.9.0',
  description:
    'Multi-industry cloud TV signage platform ($0/mo cloud baseline) separating /studio owner portal & /admin RBAC, paired with Gemini AI Promo Composer & offline-first Kotlin Fire TV v1.9.0 player.',
  manifest: '/manifest.json',
  openGraph: {
    type: 'website',
    url: 'https://tym-screen.vercel.app/',
    title: 'TYM Screen v2.0 — Commercial Cloud TV Signage SaaS & Android TV v1.9.0',
    description:
      'Dual-portal commercial cloud signage SaaS (/studio & /admin) with Gemini AI Promo Composer, QR ROI tracking & signed Kotlin Fire TV v1.9.0 player.',
    images: [
      {
        url: 'https://tym-screen.vercel.app/og-cover-v2.jpg',
        width: 1200,
        height: 630,
        alt: 'TYM Screen v2.0 — Commercial Cloud TV Signage SaaS',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'TYM Screen v2.0 — Commercial Cloud TV Signage SaaS & Android TV v1.9.0',
    description:
      'Dual-portal commercial cloud signage SaaS (/studio & /admin) with Gemini AI Promo Composer & Kotlin Fire TV v1.9.0.',
    images: ['https://tym-screen.vercel.app/og-cover-v2.jpg'],
  },
  appleWebApp: {
    capable: true,
    title: 'TYM Screen',
    statusBarStyle: 'black-translucent',
  },
};

export const viewport: Viewport = {
  themeColor: '#090B0F',
  viewportFit: 'cover',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={`dark ${plusJakarta.variable} ${jetbrainsMono.variable}`}>
      <body className="min-h-screen bg-[#090B0F] font-sans text-zinc-100 antialiased selection:bg-[#D4A853]/30 selection:text-[#F5DFAC]">
        {children}
      </body>
    </html>
  );
}
