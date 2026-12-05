import React from 'react';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';
import { buildWebSiteJsonLd, safeJsonLdStringify } from '@/lib/seo';

export const dynamic = 'force-dynamic';

interface HomePageProps {
  searchParams?: Promise<{ q?: string }>;
}

export default async function HomePage({ searchParams }: HomePageProps) {
  const catalog = await getAllCatalogData();
  const webSiteJsonLd = buildWebSiteJsonLd();
  const resolvedSearchParams = searchParams ? await searchParams : undefined;
  const initialQuery =
    typeof resolvedSearchParams?.q === 'string' ? resolvedSearchParams.q : '';

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(webSiteJsonLd) }}
      />
      <AkorlarPlatform
        initialSongs={catalog.songs}
        initialArtists={catalog.artists}
        initialAlbums={catalog.albums}
        initialView="catalog"
        initialSearchQuery={initialQuery}
      />
    </>
  );
}
