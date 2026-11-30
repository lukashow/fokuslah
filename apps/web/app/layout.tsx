import type { Metadata } from 'next';
import '../styles/globals.css';
import { QueryProvider } from '../providers/query-provider';

export const metadata: Metadata = {
  title: 'Fokuslah! - Deep Work & Focus Management',
  description: 'Built by Stuck Queue Valley. Supercharge your focus and team productivity.',
  manifest: '/manifest.json',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
