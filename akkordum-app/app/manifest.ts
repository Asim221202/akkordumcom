import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Akkordum.com — Mahnı Akkordları və Gitar Akorları',
    short_name: 'Akkordum',
    description:
      'Azərbaycan, türk və dünya mahnılarının gitara akkordları, akorları, canlı transpoze və pərdə sxemləri.',
    start_url: '/',
    display: 'standalone',
    background_color: '#fafaf9',
    theme_color: '#f59e0b',
    icons: [
      {
        src: '/icon.svg',
        sizes: 'any',
        type: 'image/svg+xml',
      },
    ],
  };
}
