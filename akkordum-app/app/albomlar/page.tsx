import React from 'react';
import type { Metadata } from 'next';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';
import { getSiteBaseUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Albomlar — Mahnı Akkordları və Akorları | Akkordum.com',
  description:
    'Azərbaycan və türk musiqi albomlarına görə sıralanmış gitara akkordları və mahnı sözləri Akkordum.com-da.',
  alternates: {
    canonical: `${getSiteBaseUrl()}/albomlar`,
  },
  robots: { index: true, follow: true },
};

export default async function AlbumsDirectoryPage() {
  const catalog = await getAllCatalogData();
  return (
    <AkorlarPlatform
      initialSongs={catalog.songs}
      initialArtists={catalog.artists}
      initialAlbums={catalog.albums}
      initialView="albums"
    />
  );
}
