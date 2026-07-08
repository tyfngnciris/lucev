import './globals.css';

export const metadata = {
  title: 'Lücev — Davet ve Katılım Sistemi',
  description: 'Etkinlik daveti, LCV takibi ve QR biletleme',
};

export default function RootLayout({ children }) {
  return (
    <html lang="tr">
      <body>{children}</body>
    </html>
  );
}
