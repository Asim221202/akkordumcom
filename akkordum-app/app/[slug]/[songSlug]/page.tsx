import React, { cache } from 'react';
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { getAllCatalogData } from '@/src/db/repository';
import { AkorlarPlatform } from '@/components/akorlar-platform';
import {
  buildSongJsonLd,
  buildSongPath,
  buildSongSeoMetadata,
  findSongByArtistAndSlug,
  safeJsonLdStringify,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

const getCachedCatalog = cache(async () => getAllCatalogData());

interface SongPageProps {
  params: Promise<{ slug: string; songSlug: string }>;
}

export async function generateMetadata({
  params,
}: SongPageProps): Promise<Metadata> {
  const { slug, songSlug } = await params;
  if (!slug || !songSlug || slug.includes('.') || songSlug.includes('.')) {
    return {};
  }

  const catalog = await getCachedCatalog();
  const song = findSongByArtistAndSlug(catalog.songs, slug, songSlug);
  if (!song) {
    return {
      title: 'Mahnı tapılmadı | Akkordum.com',
      robots: { index: false, follow: true },
    };
  }

  return buildSongSeoMetadata(song, catalog.songs);
}

export default async function SongEndpointPage({ params }: SongPageProps) {
  const { slug, songSlug } = await params;
  if (!slug || !songSlug || slug.includes('.') || songSlug.includes('.')) {
    notFound();
  }

  const catalog = await getCachedCatalog();
  const song = findSongByArtistAndSlug(catalog.songs, slug, songSlug);

  if (!song) {
    notFound();
  }

  const decodeNorm = (val: string) => {
    try {
      return decodeURIComponent(val).trim().toLowerCase();
    } catch {
      return val.trim().toLowerCase();
    }
  };

  const currentPath = `/${decodeNorm(slug)}/${decodeNorm(songSlug)}`;
  const canonicalPath = buildSongPath(song, catalog.songs);
  if (currentPath !== canonicalPath) {
    permanentRedirect(canonicalPath);
  }

  const jsonLd = buildSongJsonLd(song, catalog.songs);

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(jsonLd) }}
      />
      <AkorlarPlatform
        initialSongs={catalog.songs}
        initialArtists={catalog.artists}
        initialAlbums={catalog.albums}
        initialView="song"
        initialSong={song}
      />
    </>
  );
}
