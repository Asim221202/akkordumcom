import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { AuthProvider } from '@/components/auth-provider';
import { getSiteBaseUrl } from '@/lib/seo';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-sans',
  weight: ['400', '500', '600', '700'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-mono',
  weight: ['400', '500', '700'],
});

const googleVerification =
  process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION?.trim() || undefined;

export const metadata: Metadata = {
  metadataBase: new URL(getSiteBaseUrl()),
  title: 'Akkordum.com — Mahnı Akkordları, Gitar Akorları və Tablar',
  description:
    'Azərbaycan, türk və dünya mahnılarının dəqiq gitara akkordları və gitar akorları. Canlı transpoze, kapo, avto-skrol, ritm və pərdə sxemləri.',
  keywords: [
    'mahnı akkordları',
    'gitara akkordları',
    'gitar akorları',
    'şarkı akorları',
    'Azərbaycan mahnı akkordları',
    'Akkordum.com',
  ],
  alternates: {
    canonical: '/',
  },
  robots: {
    index: true,
    follow: true,
  },
  ...(googleVerification
    ? {
        verification: {
          google: googleVerification,
        },
      }
    : {}),
  openGraph: {
    siteName: 'Akkordum.com',
    locale: 'az_AZ',
    url: '/',
    title: 'Akkordum.com — Mahnı Akkordları, Gitar Akorları və Tablar',
    description:
      'Azərbaycan, türk və dünya mahnılarının dəqiq gitara akkordları və gitar akorları. Canlı transpoze, kapo, avto-skrol və pərdə sxemləri.',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Akkordum.com — Mahnı Akkordları, Gitar Akorları və Tablar',
    description:
      'Azərbaycan, türk və dünya mahnılarının dəqiq gitara akkordları və gitar akorları. Canlı transpoze, kapo, avto-skrol və pərdə sxemləri.',
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="az"
      className={`${plusJakarta.variable} ${jetbrainsMono.variable}`}
      suppressHydrationWarning
    >
      <body
        suppressHydrationWarning
        className="min-h-screen bg-stone-50/60 dark:bg-stone-950 text-stone-900 dark:text-stone-100 font-sans selection:bg-amber-500 selection:text-stone-950 transition-colors duration-150"
      >
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
