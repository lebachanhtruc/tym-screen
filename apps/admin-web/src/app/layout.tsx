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
  title: 'TYM Screen Studio · Digital Signage CMS',
  description:
    'Hệ thống quản lý màn hình TV quảng cáo Offline-First bởi TYM Production — điều khiển từ xa cho TCL Fire TV & Android TV.',
  manifest: '/manifest.json',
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
