import type { Metadata, Viewport } from 'next';
import '@fontsource-variable/onest';
import '@fontsource-variable/inter';
import './globals.css';
import { Shell } from '@/components/Shell';

export const metadata: Metadata = {
  title: { default: 'Өргүй: өрнөөс гарах төлөвлөгөө', template: '%s · Өргүй' },
  description: 'Бүх өрөө нэг дор харж, хэзээ өргүй болохоо тооцоолох үнэгүй хэрэгсэл. Бүртгэл шаардахгүй.',
  manifest: '/manifest.webmanifest',
  icons: { icon: '/icon-192.png', apple: '/icon-192.png' },
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover', themeColor: '#0f2f63' };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="mn"><body><Shell>{children}</Shell></body></html>;
}
