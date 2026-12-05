import React, { cache } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound, permanentRedirect } from 'next/navigation';
import { ArrowLeft, Music2 } from 'lucide-react';
import { getAllCatalogData } from '@/src/db/repository';
import { CoverArtwork } from '@/components/cover-artwork';
import {
  buildArtistJsonLd,
  buildArtistPath,
  buildArtistSeoMetadata,
  buildArtistSeoSlug,
  buildSongPath,
  buildSongSeoMetadata,
  findArtistByUrlSlug,
  findSongByUrlSlug,
  safeJsonLdStringify,
} from '@/lib/seo';

export const dynamic = 'force-dynamic';

const getCachedCatalog = cache(async () => getAllCatalogData());

interface RootSlugPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: RootSlugPageProps): Promise<Metadata> {
  const { slug } = await params;
  if (!slug || slug.includes('.')) {
    return {};
  }

  const catalog = await getCachedCatalog();
  const artist = findArtistByUrlSlug(catalog.artists, slug);
  if (artist) {
    const artistSongs = catalog.songs.filter((s) => s.artistId === artist.id);
    return buildArtistSeoMetadata(artist, artistSongs);
  }

  const legacySong = findSongByUrlSlug(catalog.songs, slug);
  if (legacySong) {
    return buildSongSeoMetadata(legacySong, catalog.songs);
  }

  return {
    title: 'Səhifə tapılmadı | Akkordum.com',
    robots: { index: false, follow: true },
  };
}

export default async function RootSlugPage({ params }: RootSlugPageProps) {
  const { slug } = await params;
  if (!slug || slug.includes('.')) {
    notFound();
  }

  const catalog = await getCachedCatalog();

  // 1. Artist landing page: /duman, /orkhan-zeynalli, etc.
  const artist = findArtistByUrlSlug(catalog.artists, slug);
  if (artist) {
    let normalizedRequestSlug = slug;
    try {
      normalizedRequestSlug = decodeURIComponent(slug).trim().toLowerCase();
    } catch {
      normalizedRequestSlug = slug.trim().toLowerCase();
    }

    const canonicalArtistSlug = buildArtistSeoSlug(artist);
    if (normalizedRequestSlug !== canonicalArtistSlug) {
      permanentRedirect(buildArtistPath(artist));
    }

    const artistSongs = catalog.songs.filter((s) => s.artistId === artist.id);
    const jsonLd = buildArtistJsonLd(artist, artistSongs, catalog.songs);

    return (
      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: safeJsonLdStringify(jsonLd) }}
        />

        <div className="flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-300 hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Akkordum.com Kataloqa qayıt</span>
          </Link>
        </div>

        <section className="rounded-3xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 sm:p-8 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center gap-6">
            <CoverArtwork
              src={artist.coverUrl || artistSongs[0]?.coverUrl || null}
              fallbackSrcs={artistSongs.slice(0, 2).map((s) => s.coverUrl)}
              alt={artist.name}
              variant="artist"
              size="xl"
              className="shadow-sm"
            />
            <div className="space-y-2">
              <span className="inline-flex items-center rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                {artist.genre}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                {artist.name} — Akor &amp; Gitara Akkordları
              </h1>
              {artist.bio ? (
                <p className="text-sm text-stone-600 dark:text-stone-300 max-w-2xl">
                  {artist.bio}
                </p>
              ) : (
                <p className="text-sm text-stone-600 dark:text-stone-300">
                  {artist.name} ifaçısının {artistSongs.length} mahnısının gitara
                  akkordları, canlı transpoze və ritm sxemləri.
                </p>
              )}
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
            <Music2 className="w-5 h-5 text-amber-500" />
            <span>
              {artist.name} Mahnıları ({artistSongs.length})
            </span>
          </h2>

          {artistSongs.length === 0 ? (
            <p className="text-sm text-stone-500">
              Bu ifaçı üçün hələ dərc edilmiş mahnı yoxdur.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {artistSongs.map((song) => {
                const songHref = buildSongPath(song, catalog.songs);
                return (
                  <Link
                    key={song.id}
                    href={songHref}
                    className="group flex items-center gap-4 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 hover:border-amber-400 dark:hover:border-amber-500/60 transition-all shadow-xs"
                  >
                    <CoverArtwork
                      src={song.coverUrl || song.albumCoverUrl || artist.coverUrl}
                      fallbackSrcs={[song.albumCoverUrl, artist.coverUrl]}
                      alt={`${artist.name} — ${song.title}`}
                      variant="song"
                      size="md"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="font-semibold text-stone-900 dark:text-stone-100 truncate group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors">
                        {song.title}
                      </div>
                      <div className="text-xs text-stone-500 dark:text-stone-400 mt-1 flex items-center gap-2">
                        <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                          {song.originalKey}
                        </span>
                        {song.capo > 0 && <span>· Kapo {song.capo}</span>}
                        <span>· {song.difficulty}</span>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </section>
      </main>
    );
  }

  // 2. Legacy song URL 301 redirect: /duman-haberin-yok-oluyorum -> /duman/haberin-yok-oluyorum
  const legacySong = findSongByUrlSlug(catalog.songs, slug);
  if (legacySong) {
    permanentRedirect(buildSongPath(legacySong, catalog.songs));
  }

  notFound();
}
