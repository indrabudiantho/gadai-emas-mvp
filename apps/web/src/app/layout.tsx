import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'Gadai Emas — Sistem Back-Office',
  description: 'Aplikasi operasional back-office Gadai Emas (Surat Bukti Gadai, Taksiran, Pembayaran, Brankas)',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id">
      <body className="antialiased min-h-screen">{children}</body>
    </html>
  );
}
