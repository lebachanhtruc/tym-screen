import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TYM Screen Studio · Digital Signage CMS',
  description:
    'Hệ thống quản lý màn hình TV quảng cáo Offline-First bởi TYM Production — điều khiển từ xa cho TCL Fire TV & Android TV.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className="dark">
      <body className="min-h-screen bg-[#090B0F] text-zinc-100 antialiased selection:bg-[#D4A853]/30 selection:text-[#F5DFAC]">
        {children}
      </body>
    </html>
  );
}
