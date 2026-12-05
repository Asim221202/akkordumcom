import React from 'react';
import type { Metadata } from 'next';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';
import { getSiteBaseUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'İfaçılar — Gitara Akkordları və Akorları | Akkordum.com',
  description:
    'Azərbaycan, türk və dünya ifaçılarının tam siyahısı və gitara akkordları. Sevdiyiniz ifaçını seçib bütün mahnı akkordlarına baxın.',
  alternates: {
    canonical: `${getSiteBaseUrl()}/ifacilar`,
  },
  robots: { index: true, follow: true },
};

export default async function ArtistsDirectoryPage() {
  const catalog = await getAllCatalogData();
  return (
    <AkorlarPlatform
      initialSongs={catalog.songs}
      initialArtists={catalog.artists}
      initialAlbums={catalog.albums}
      initialView="artists"
    />
  );
}
