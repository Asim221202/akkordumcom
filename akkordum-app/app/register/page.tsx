import React from 'react';
import type { Metadata } from 'next';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Qeydiyyat | Akkordum.com',
  robots: { index: false, follow: false },
};

export default async function RegisterPage() {
  const catalog = await getAllCatalogData();
  return (
    <AkorlarPlatform
      initialSongs={catalog.songs}
      initialArtists={catalog.artists}
      initialAlbums={catalog.albums}
      initialView="account"
      initialAuthMode="register"
    />
  );
}
