import type { Metadata } from 'next';
import { extractUniqueChords, shouldPreferFlatsForKey, slugifyAz } from './chordpro.ts';
import { stripChordProForSearch } from './itunes.ts';
import type { ArtistRecord, SongWithRelations } from '../src/db/repository.ts';

export interface SongUrlInput {
  id: number;
  title: string;
  slug: string;
  artistName?: string | null;
  artistSlug?: string | null;
}

export interface ArtistUrlInput {
  id?: number;
  name: string;
  slug?: string | null;
}

const DEFAULT_SITE_URL = 'https://akkordum.com';

const RESERVED_ROOT_SLUGS = new Set([
  'admin',
  'api',
  'artist',
  'ifacilar',
  'albomlar',
  'akkordlar',
  'login',
  'register',
  'hesab',
  'sitemap',
  'sitemap.xml',
  'robots',
  'robots.txt',
  'favicon.ico',
  'manifest.json',
  'manifest.webmanifest',
  'icon',
  'icon.svg',
  'apple-icon',
]);

/**
 * Resolves the canonical site base URL without a trailing slash.
 */
export function getSiteBaseUrl(): string {
  const raw = (
    process.env.NEXT_PUBLIC_SITE_URL ||
    process.env.APP_URL ||
    DEFAULT_SITE_URL
  ).trim();

  if (!raw || raw === 'MY_APP_URL') {
    return DEFAULT_SITE_URL;
  }

  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const parsed = new URL(withProtocol);
    return parsed.origin;
  } catch {
    return DEFAULT_SITE_URL;
  }
}

/**
 * Builds a clean SEO slug for an artist (e.g. "Miri Yusif" -> "miri-yusif").
 */
export function buildArtistSeoSlug(artist: ArtistUrlInput): string {
  const raw =
    slugifyAz(artist.name || '') ||
    slugifyAz(artist.slug || '') ||
    (artist.id ? `ifaci-${artist.id}` : 'ifaci');

  return RESERVED_ROOT_SLUGS.has(raw) ? `${raw}-ifaci` : raw;
}

/**
 * Returns the canonical root-relative path for an artist page (e.g. "/duman").
 */
export function buildArtistPath(artist: ArtistUrlInput): string {
  return `/${buildArtistSeoSlug(artist)}`;
}

/**
 * Resolves an artist from a URL slug parameter (canonical name slug, stored slug, or trailing numeric ID).
 */
export function findArtistByUrlSlug<T extends ArtistUrlInput & { id: number }>(
  artists: T[],
  rawUrlSlug: string
): T | null {
  if (!rawUrlSlug || !Array.isArray(artists) || artists.length === 0) {
    return null;
  }

  let decoded = rawUrlSlug;
  try {
    decoded = decodeURIComponent(rawUrlSlug);
  } catch {
    decoded = rawUrlSlug;
  }

  const normalized = decoded.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.includes('.') || RESERVED_ROOT_SLUGS.has(normalized)) {
    return null;
  }

  const byCanonical = artists.find((a) => buildArtistSeoSlug(a) === normalized);
  if (byCanonical) return byCanonical;

  const byStored = artists.find((a) => (a.slug || '').toLowerCase() === normalized);
  if (byStored) return byStored;

  const stripped = normalized.replace(
    /-(akkordlari|akkord|akorlari|akor|mahnilar|sarkilar)$/i,
    ''
  );
  if (stripped && stripped !== normalized) {
    const byStripped = artists.find(
      (a) =>
        buildArtistSeoSlug(a) === stripped ||
        (a.slug || '').toLowerCase() === stripped
    );
    if (byStripped) return byStripped;
  }

  const idMatch = normalized.match(/-(\d+)$/);
  if (idMatch) {
    const parsedId = Number(idMatch[1]);
    const byId = artists.find((a) => a.id === parsedId);
    if (byId) return byId;
  }

  return null;
}

/**
 * Resolves the artist segment for a song URL (e.g. "duman").
 */
export function buildSongArtistSlug(song: SongUrlInput): string {
  return buildArtistSeoSlug({
    name: song.artistName || '',
    slug: song.artistSlug || '',
  });
}

/**
 * Builds the clean song-only slug segment (e.g. "Haberin Yok Ölüyorum" -> "haberin-yok-oluyorum",
 * "Yalın - Keşke" with artist "YALIN" -> "keske").
 */
export function buildBaseSongTitleSlug(song: SongUrlInput): string {
  const titleSlug = slugifyAz(song.title || '');
  const artistSlug = slugifyAz(song.artistName || '');

  let cleaned = titleSlug;
  if (artistSlug && titleSlug && titleSlug.startsWith(`${artistSlug}-`)) {
    const withoutArtist = titleSlug.slice(artistSlug.length + 1);
    if (withoutArtist) {
      cleaned = withoutArtist;
    }
  }

  return cleaned || slugifyAz(song.slug || '') || `mahni-${song.id}`;
}

/**
 * Returns the song segment slug for "/[artist]/[song]", appending `-{id}` only if
 * another song by the same artist produces the exact same title slug.
 */
export function buildSongTitleSlug(
  song: SongUrlInput,
  allSongs?: SongUrlInput[]
): string {
  const artistSlug = buildSongArtistSlug(song);
  const baseTitleSlug = buildBaseSongTitleSlug(song);

  if (!allSongs || allSongs.length <= 1) {
    return baseTitleSlug;
  }

  const hasCollision = allSongs.some(
    (other) =>
      other.id !== song.id &&
      buildSongArtistSlug(other) === artistSlug &&
      buildBaseSongTitleSlug(other) === baseTitleSlug
  );

  return hasCollision ? `${baseTitleSlug}-${song.id}` : baseTitleSlug;
}

/**
 * Builds legacy combined artist-title slug ("duman-haberin-yok-oluyorum")
 * used for 301 redirects from old root-level song URLs.
 */
export function buildBaseSongSlug(song: SongUrlInput): string {
  const titleSlug = slugifyAz(song.title || '');
  const artistSlug = slugifyAz(song.artistName || '');

  let combined = '';
  if (artistSlug && titleSlug) {
    if (titleSlug === artistSlug || titleSlug.startsWith(`${artistSlug}-`)) {
      combined = titleSlug;
    } else {
      combined = `${artistSlug}-${titleSlug}`;
    }
  } else {
    combined = titleSlug || slugifyAz(song.slug || '') || `mahni-${song.id}`;
  }

  if (RESERVED_ROOT_SLUGS.has(combined)) {
    return `${combined}-akkord`;
  }

  return combined;
}

/**
 * Legacy combined slug helper (kept for backwards-compatible matching & redirects).
 */
export function buildSongSeoSlug(
  song: SongUrlInput,
  allSongs?: SongUrlInput[]
): string {
  const baseSlug = buildBaseSongSlug(song);
  if (!allSongs || allSongs.length <= 1) {
    return baseSlug;
  }

  const hasCollision = allSongs.some(
    (other) => other.id !== song.id && buildBaseSongSlug(other) === baseSlug
  );

  return hasCollision ? `${baseSlug}-${song.id}` : baseSlug;
}

/**
 * Returns the root-relative canonical path for a song (e.g. "/duman/haberin-yok-oluyorum").
 */
export function buildSongPath(
  song: SongUrlInput,
  allSongs?: SongUrlInput[]
): string {
  return `/${buildSongArtistSlug(song)}/${buildSongTitleSlug(song, allSongs)}`;
}

/**
 * Resolves a song from a two-segment URL ("/[artistSlug]/[songSlug]").
 */
export function findSongByArtistAndSlug<T extends SongUrlInput>(
  songs: T[],
  rawArtistSlug: string,
  rawSongSlug: string
): T | null {
  if (!rawArtistSlug || !rawSongSlug || !Array.isArray(songs) || songs.length === 0) {
    return null;
  }

  const decodeNorm = (val: string) => {
    try {
      return decodeURIComponent(val).trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    } catch {
      return val.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
    }
  };

  const artistNorm = decodeNorm(rawArtistSlug);
  const songNorm = decodeNorm(rawSongSlug);
  if (!artistNorm || !songNorm || artistNorm.includes('.') || songNorm.includes('.')) {
    return null;
  }

  const strippedSong = songNorm.replace(
    /-(akkordlari|akkord|akorlari|akor|chords)$/i,
    ''
  );

  const artistSongs = songs.filter(
    (s) =>
      buildSongArtistSlug(s) === artistNorm ||
      (s.artistSlug || '').toLowerCase() === artistNorm
  );

  if (artistSongs.length > 0) {
    const exact = artistSongs.find(
      (s) =>
        buildSongTitleSlug(s, songs) === songNorm ||
        buildBaseSongTitleSlug(s) === songNorm ||
        slugifyAz(s.title) === songNorm ||
        (s.slug || '').toLowerCase() === songNorm
    );
    if (exact) return exact;

    if (strippedSong && strippedSong !== songNorm) {
      const byStripped = artistSongs.find(
        (s) =>
          buildSongTitleSlug(s, songs) === strippedSong ||
          buildBaseSongTitleSlug(s) === strippedSong ||
          slugifyAz(s.title) === strippedSong
      );
      if (byStripped) return byStripped;
    }

    const idMatch = songNorm.match(/-(\d+)$/);
    if (idMatch) {
      const parsedId = Number(idMatch[1]);
      const byId = artistSongs.find((s) => s.id === parsedId);
      if (byId) return byId;
    }
  }

  // Fallback: match combined artist-song or standalone song slug across catalog
  return (
    findSongByUrlSlug(songs, `${artistNorm}-${songNorm}`) ||
    findSongByUrlSlug(songs, songNorm)
  );
}

/**
 * Resolves a song from a legacy single-segment URL slug (e.g. "/duman-haberin-yok-oluyorum").
 */
export function findSongByUrlSlug<T extends SongUrlInput>(
  songs: T[],
  rawUrlSlug: string
): T | null {
  if (!rawUrlSlug || !Array.isArray(songs) || songs.length === 0) {
    return null;
  }

  let decoded = rawUrlSlug;
  try {
    decoded = decodeURIComponent(rawUrlSlug);
  } catch {
    decoded = rawUrlSlug;
  }

  const normalized = decoded.trim().toLowerCase().replace(/^\/+|\/+$/g, '');
  if (!normalized || normalized.includes('.') || RESERVED_ROOT_SLUGS.has(normalized)) {
    return null;
  }

  // 1. Exact legacy artist-title slug match
  const byCanonical = songs.find((s) => buildSongSeoSlug(s, songs) === normalized);
  if (byCanonical) return byCanonical;

  // 2. Exact Firestore slug match
  const byStoredSlug = songs.find((s) => (s.slug || '').toLowerCase() === normalized);
  if (byStoredSlug) return byStoredSlug;

  // 3. Match after stripping optional SEO suffixes (-akkord, -akkordlari, -akor, -akorlari)
  const stripped = normalized.replace(/-(akkordlari|akkord|akorlari|akor|chords)$/i, '');
  if (stripped && stripped !== normalized) {
    const byStripped = songs.find(
      (s) =>
        buildSongSeoSlug(s, songs) === stripped ||
        buildBaseSongSlug(s) === stripped ||
        (s.slug || '').toLowerCase() === stripped ||
        slugifyAz(s.title) === stripped
    );
    if (byStripped) return byStripped;
  }

  // 4. Exact base slug or title-only slug match
  const byBaseOrTitle = songs.find(
    (s) =>
      buildBaseSongSlug(s) === normalized ||
      buildBaseSongTitleSlug(s) === normalized ||
      slugifyAz(s.title) === normalized
  );
  if (byBaseOrTitle) return byBaseOrTitle;

  // 5. Trailing numeric ID fallback (e.g. "any-variant-42")
  const idMatch = normalized.match(/-(\d+)$/);
  if (idMatch) {
    const parsedId = Number(idMatch[1]);
    const byId = songs.find((s) => s.id === parsedId);
    if (byId) return byId;
  }

  return null;
}

/**
 * Generates Next.js Metadata (title, description, canonical, OpenGraph, Twitter)
 * tailored for Google Search indexing of an individual song page (both AZ "akkord" and TR "akor" queries).
 */
export function buildSongSeoMetadata(
  song: SongWithRelations,
  allSongs?: SongWithRelations[]
): Metadata {
  const baseUrl = getSiteBaseUrl();
  const path = buildSongPath(song, allSongs);
  const canonicalUrl = `${baseUrl}${path}`;
  const chords = extractUniqueChords(
    song.chordProContent,
    0,
    shouldPreferFlatsForKey(song.originalKey)
  ).slice(0, 6);
  const chordListText = chords.length > 0 ? ` (${chords.join(', ')})` : '';

  const pageTitle = `${song.artistName} - ${song.title} Akkordları`;

  const capoSegment = song.capo > 0 ? `, Kapo ${song.capo}` : '';
  const description = `${song.artistName} — ${song.title} gitara akkordları və akorları${chordListText}, orijinal ton ${song.originalKey}${capoSegment}, ritm və tam sözlər. Canlı transpoze və akkord sxemləri Akkordum.com-da.`;

  const coverImage =
    song.coverUrl || song.albumCoverUrl || song.artistCoverUrl || undefined;
  const validCoverImage =
    coverImage && /^https?:\/\//i.test(coverImage) ? coverImage : undefined;

  return {
    title: pageTitle,
    description,
    keywords: [
      `${song.artistName} - ${song.title} akkordları`,
      `${song.artistName} ${song.title} akkord`,
      `${song.artistName} ${song.title} akor`,
      `${song.artistName} ${song.title} gitara akkordları`,
      `${song.artistName} ${song.title} gitar akorları`,
      `${song.artistName} ${song.title} sözləri`,
      `${song.artistName} ${song.title} ritm`,
      `${song.artistName} ${song.title} chords`,
      `${song.title} akkordları`,
      `${song.title} akor`,
      `${song.title} gitara`,
      `${song.artistName} akkordları`,
      `${song.artistName} akorları`,
      `${song.originalKey} akkord`,
      ...chords.map((c) => `${c} akkord`),
      'gitara akkordları',
      'mahnı akkordları',
      'Azərbaycan mahnı akkordları',
      'Akkordum.com',
    ],
    robots: {
      index: true,
      follow: true,
    },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: 'music.song',
      url: canonicalUrl,
      siteName: 'Akkordum.com',
      locale: 'az_AZ',
      title: pageTitle,
      description,
      images: validCoverImage
        ? [
            {
              url: validCoverImage,
              alt: `${song.artistName} — ${song.title}`,
            },
          ]
        : undefined,
    },
    twitter: {
      card: validCoverImage ? 'summary_large_image' : 'summary',
      title: pageTitle,
      description,
      images: validCoverImage ? [validCoverImage] : undefined,
    },
  };
}

/**
 * Generates Next.js Metadata for an artist landing page (/[artist]).
 */
export function buildArtistSeoMetadata(
  artist: ArtistRecord,
  artistSongs: SongWithRelations[]
): Metadata {
  const baseUrl = getSiteBaseUrl();
  const canonicalUrl = `${baseUrl}${buildArtistPath(artist)}`;
  const topTitles = artistSongs
    .slice(0, 4)
    .map((s) => s.title)
    .join(', ');
  const countLabel = artistSongs.length > 0 ? ` (${artistSongs.length} Mahnı)` : '';
  const pageTitle = `${artist.name} Akor & Gitara Akkordları${countLabel} | Akkordum.com`;
  const description = topTitles
    ? `${artist.name} mahnılarının gitara akkordları, akorları və sözləri: ${topTitles}. Canlı transpoze və pərdə sxemləri Akkordum.com-da.`
    : `${artist.name} mahnılarının gitara akkordları, akorları və sözləri Akkordum.com-da.`;

  const validCoverImage =
    artist.coverUrl && /^https?:\/\//i.test(artist.coverUrl)
      ? artist.coverUrl
      : undefined;

  return {
    title: pageTitle,
    description,
    keywords: [
      `${artist.name} akkordları`,
      `${artist.name} akorları`,
      `${artist.name} gitara akkordları`,
      `${artist.name} mahnıları`,
      'Akkordum.com',
    ],
    robots: {
      index: true,
      follow: true,
    },
    alternates: {
      canonical: canonicalUrl,
    },
    openGraph: {
      type: 'profile',
      url: canonicalUrl,
      siteName: 'Akkordum.com',
      locale: 'az_AZ',
      title: pageTitle,
      description,
      images: validCoverImage
        ? [{ url: validCoverImage, alt: artist.name }]
        : undefined,
    },
    twitter: {
      card: validCoverImage ? 'summary_large_image' : 'summary',
      title: pageTitle,
      description,
      images: validCoverImage ? [validCoverImage] : undefined,
    },
  };
}

/**
 * Generates Schema.org JSON-LD (MusicComposition + BreadcrumbList) for rich Google search snippets.
 */
export function buildSongJsonLd(
  song: SongWithRelations,
  allSongs?: SongWithRelations[]
): Record<string, unknown> {
  const baseUrl = getSiteBaseUrl();
  const path = buildSongPath(song, allSongs);
  const canonicalUrl = `${baseUrl}${path}`;
  const artistUrl = `${baseUrl}${buildArtistPath({
    id: song.artistId,
    name: song.artistName,
    slug: song.artistSlug,
  })}`;
  const cleanLyrics = stripChordProForSearch(song.chordProContent).slice(0, 1800);
  const coverImage =
    song.coverUrl || song.albumCoverUrl || song.artistCoverUrl || undefined;
  const validCoverImage =
    coverImage && /^https?:\/\//i.test(coverImage) ? coverImage : undefined;

  const musicComposition: Record<string, unknown> = {
    '@type': 'MusicComposition',
    '@id': `${canonicalUrl}#song`,
    name: song.title,
    alternateName: [
      `${song.artistName} - ${song.title} Akkordları`,
      `${song.artistName} ${song.title} Akor`,
      `${song.artistName} ${song.title} Gitara Akkordları`,
      `${song.title} Akkord`,
    ],
    keywords: [
      `${song.artistName} ${song.title} akkord`,
      `${song.artistName} ${song.title} akor`,
      `${song.artistName} ${song.title} gitara akkordları`,
      `${song.artistName} ${song.title} sözləri`,
      `${song.artistName} ${song.title} ritm`,
      `${song.artistName} ${song.title} chords`,
      `${song.artistName} akkordları`,
      'gitara akkordları',
      'akor',
    ].join(', '),
    url: canonicalUrl,
    musicalKey: song.originalKey,
    inLanguage: 'az',
    composer: {
      '@type': 'MusicGroup',
      name: song.artistName,
      url: artistUrl,
    },
    author: {
      '@type': 'MusicGroup',
      name: song.artistName,
      url: artistUrl,
    },
    ...(song.albumTitle
      ? {
          inAlbum: {
            '@type': 'MusicAlbum',
            name: song.albumTitle,
            ...(song.albumYear ? { datePublished: String(song.albumYear) } : {}),
          },
        }
      : {}),
    ...(validCoverImage ? { image: validCoverImage } : {}),
    ...(cleanLyrics
      ? {
          lyrics: {
            '@type': 'CreativeWork',
            text: cleanLyrics,
          },
        }
      : {}),
  };

  const breadcrumbList = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Akkordum.com',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: song.artistName,
        item: artistUrl,
      },
      {
        '@type': 'ListItem',
        position: 3,
        name: `${song.artistName} - ${song.title} Akkordları`,
        item: canonicalUrl,
      },
    ],
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [musicComposition, breadcrumbList],
  };
}

/**
 * Generates Schema.org JSON-LD (MusicGroup + ItemList + BreadcrumbList) for artist pages.
 */
export function buildArtistJsonLd(
  artist: ArtistRecord,
  artistSongs: SongWithRelations[],
  allSongs: SongWithRelations[]
): Record<string, unknown> {
  const baseUrl = getSiteBaseUrl();
  const artistUrl = `${baseUrl}${buildArtistPath(artist)}`;
  const validCoverImage =
    artist.coverUrl && /^https?:\/\//i.test(artist.coverUrl)
      ? artist.coverUrl
      : undefined;

  const musicGroup: Record<string, unknown> = {
    '@type': 'MusicGroup',
    '@id': `${artistUrl}#artist`,
    name: artist.name,
    url: artistUrl,
    genre: artist.genre,
    ...(artist.bio ? { description: artist.bio } : {}),
    ...(validCoverImage ? { image: validCoverImage } : {}),
  };

  const itemList = {
    '@type': 'ItemList',
    name: `${artist.name} Akor & Gitara Akkordları`,
    numberOfItems: artistSongs.length,
    itemListElement: artistSongs.slice(0, 50).map((song, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      name: `${song.artistName} — ${song.title}`,
      url: `${baseUrl}${buildSongPath(song, allSongs)}`,
    })),
  };

  const breadcrumbList = {
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: 'Akkordum.com',
        item: baseUrl,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: artist.name,
        item: artistUrl,
      },
    ],
  };

  return {
    '@context': 'https://schema.org',
    '@graph': [musicGroup, itemList, breadcrumbList],
  };
}

/**
 * Generates Schema.org WebSite JSON-LD with SearchAction for the homepage.
 */
export function buildWebSiteJsonLd(): Record<string, unknown> {
  const baseUrl = getSiteBaseUrl();
  return {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: 'Akkordum.com',
    alternateName: ['Akkordum', 'Akkordlarim'],
    url: baseUrl,
    description:
      'Azərbaycan, türk və dünya mahnılarının dəqiq gitara akkordları və gitar akorları, canlı transpoze, avto-skrol və pərdə sxemləri.',
    inLanguage: 'az',
    potentialAction: {
      '@type': 'SearchAction',
      target: {
        '@type': 'EntryPoint',
        urlTemplate: `${baseUrl}/?q={search_term_string}`,
      },
      'query-input': 'required name=search_term_string',
    },
  };
}

/**
 * Safely serializes JSON-LD so `</script>` sequences can never break out of a script tag.
 */
export function safeJsonLdStringify(data: Record<string, unknown>): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}
