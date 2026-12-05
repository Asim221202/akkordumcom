import React from 'react';
import type { Metadata } from 'next';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';
import { getSiteBaseUrl } from '@/lib/seo';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Gitara Akkord Cədvəli və Pərdə Sxemləri | Akkordum.com',
  description:
    'Ən çox işlənən major, minor və septakord gitara akkordlarının pərdə sxemləri və barmaq tutuşları.',
  alternates: {
    canonical: `${getSiteBaseUrl()}/akkordlar`,
  },
  robots: { index: true, follow: true },
};

export default async function ChordsChartPage() {
  const catalog = await getAllCatalogData();
  return (
    <AkorlarPlatform
      initialSongs={catalog.songs}
      initialArtists={catalog.artists}
      initialAlbums={catalog.albums}
      initialView="chords"
    />
  );
}
