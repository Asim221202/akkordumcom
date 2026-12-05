import {
  collection,
  getDocs,
  query,
  where,
  Timestamp,
} from 'firebase/firestore';
import { db } from '../lib/firebase.ts';
import { INITIAL_ARTISTS, INITIAL_ALBUMS, INITIAL_SONGS } from './seed-data.ts';
import { slugifyAz } from '../../lib/chordpro.ts';
import { searchItunesArtwork } from '../../lib/itunes.ts';

export interface SongWithRelations {
  id: number;
  title: string;
  slug: string;
  artistId: number;
  artistName: string;
  artistSlug: string;
  artistGenre: string;
  artistCoverUrl: string | null;
  albumId: number | null;
  albumTitle: string | null;
  albumYear: number | null;
  albumCoverUrl: string | null;
  coverUrl: string | null;
  originalKey: string;
  capo: number;
  tempo: number;
  timeSignature: string;
  rhythmPattern: string;
  difficulty: string;
  chordProContent: string;
  viewsCount: number;
  isFeatured: boolean;
  isPublished?: boolean;
  authorUid?: string;
  createdAt: string;
}

export interface ArtistRecord {
  id: number;
  name: string;
  slug: string;
  genre: string;
  bio: string | null;
  coverUrl: string | null;
}

export interface AlbumRecord {
  id: number;
  title: string;
  artistId: number;
  releaseYear: number | null;
  coverUrl: string | null;
}

export interface CatalogPayload {
  songs: SongWithRelations[];
  artists: ArtistRecord[];
  albums: AlbumRecord[];
}

export interface CreateSongInput {
  id?: number;
  title: string;
  artistId?: number;
  newArtistName?: string;
  newArtistGenre?: string;
  newArtistCoverUrl?: string;
  albumId?: number | null;
  newAlbumTitle?: string;
  newAlbumYear?: number;
  newAlbumCoverUrl?: string;
  coverUrl?: string;
  originalKey: string;
  capo: number;
  tempo: number;
  timeSignature: string;
  rhythmPattern: string;
  difficulty: string;
  chordProContent: string;
  isFeatured?: boolean;
  isPublished?: boolean;
  createdByUid?: string;
}

export interface SongRequestRecord {
  id: number;
  title: string;
  artistName: string;
  note: string;
  status: 'pending' | 'completed';
  authorUid?: string;
  createdAt: string;
  isLegacySongDoc?: boolean;
}

export interface CreateSongRequestInput {
  id?: number;
  title: string;
  artistName?: string;
  note?: string;
  authorUid?: string;
}

export function isQuickRequestPlaceholderContent(chordProContent: string): boolean {
  const text = (chordProContent || '').trim();
  return text.includes('sürətli istək göndərildi');
}

declare global {
  var _firestoreSyncedCatalog: CatalogPayload | undefined;
  var _firestoreSyncedCatalogAt: number | undefined;
  var _pendingSongsStore: SongWithRelations[] | undefined;
  var _songRequestsStore: SongRequestRecord[] | undefined;
  var _itunesResolvedCoverCache: Map<string, string> | undefined;
}

function getPendingSongsStore(): SongWithRelations[] {
  if (!global._pendingSongsStore) {
    global._pendingSongsStore = [];
  }
  return global._pendingSongsStore;
}

function getSongRequestsStore(): SongRequestRecord[] {
  if (!global._songRequestsStore) {
    global._songRequestsStore = [];
  }
  return global._songRequestsStore;
}

function getItunesCoverCache(): Map<string, string> {
  if (!global._itunesResolvedCoverCache) {
    global._itunesResolvedCoverCache = new Map<string, string>();
  }
  return global._itunesResolvedCoverCache;
}

function buildSeedCatalog(): CatalogPayload {
  const coverCache = getItunesCoverCache();
  const artists: ArtistRecord[] = INITIAL_ARTISTS.map((a, idx) => ({
    id: idx + 1,
    name: a.name,
    slug: a.slug,
    genre: a.genre,
    bio: a.bio,
    coverUrl: coverCache.get(`artist:${a.slug}`) || a.coverUrl || null,
  }));
  const albums: AlbumRecord[] = INITIAL_ALBUMS.map((alb, idx) => {
    const art = artists.find((a) => a.slug === alb.artistSlug);
    return {
      id: idx + 1,
      title: alb.title,
      artistId: art?.id ?? 1,
      releaseYear: alb.releaseYear,
      coverUrl:
        coverCache.get(`album:${alb.title}`) || alb.coverUrl || art?.coverUrl || null,
    };
  });
  const songs: SongWithRelations[] = INITIAL_SONGS.map((s, idx) => {
    const art = artists.find((a) => a.slug === s.artistSlug) ?? artists[0];
    const alb = albums.find((al) => al.title === s.albumTitle) ?? null;
    return {
      id: idx + 1,
      title: s.title,
      slug: s.slug,
      artistId: art.id,
      artistName: art.name,
      artistSlug: art.slug,
      artistGenre: art.genre,
      artistCoverUrl: art.coverUrl,
      albumId: alb?.id ?? null,
      albumTitle: alb?.title ?? null,
      albumYear: alb?.releaseYear ?? null,
      albumCoverUrl: alb?.coverUrl ?? null,
      coverUrl:
        coverCache.get(`song:${s.slug}`) ||
        s.coverUrl ||
        alb?.coverUrl ||
        art.coverUrl ||
        null,
      originalKey: s.originalKey,
      capo: s.capo,
      tempo: s.tempo,
      timeSignature: s.timeSignature,
      rhythmPattern: s.rhythmPattern,
      difficulty: s.difficulty,
      chordProContent: s.chordProContent,
      viewsCount: s.viewsCount,
      isFeatured: s.isFeatured,
      isPublished: true,
      createdAt: new Date().toISOString(),
    };
  });
  return { songs, artists, albums };
}

function getInitialStore(): CatalogPayload {
  if (!global._firestoreSyncedCatalog) {
    global._firestoreSyncedCatalog = buildSeedCatalog();
  }
  return global._firestoreSyncedCatalog;
}

export async function getOrCreateUser(uid: string, email: string, displayName?: string) {
  return {
    uid,
    email,
    displayName: displayName || email.split('@')[0],
  };
}

const SSR_CATALOG_CACHE_TTL_MS = 60_000;

export function invalidateCatalogCache(): void {
  global._firestoreSyncedCatalogAt = 0;
}

export async function getAllCatalogData(): Promise<CatalogPayload> {
  const now = Date.now();
  if (
    global._firestoreSyncedCatalog &&
    global._firestoreSyncedCatalogAt &&
    now - global._firestoreSyncedCatalogAt < SSR_CATALOG_CACHE_TTL_MS
  ) {
    return global._firestoreSyncedCatalog;
  }

  const localStore = getInitialStore();
  const seedCatalog = buildSeedCatalog();
  const coverCache = getItunesCoverCache();

  try {
    const fetchPromise = Promise.all([
      getDocs(query(collection(db, 'artists'), where('isPublished', '==', true))),
      getDocs(query(collection(db, 'albums'), where('isPublished', '==', true))),
      getDocs(query(collection(db, 'songs'), where('isPublished', '==', true))),
    ]);
    const timeoutPromise = new Promise<never>((_, reject) => {
      setTimeout(() => reject(new Error('SSR Firestore read timeout')), 8000);
    });

    const [artistsSnap, albumsSnap, songsSnap] = await Promise.race([
      fetchPromise,
      timeoutPromise,
    ]);

    if (!songsSnap.empty && !artistsSnap.empty) {
      const hasInitialSeedInFirestore = artistsSnap.docs.some((d) => d.id === '1');

      const seedArtistCoverBySlug = new Map<string, string>();
      INITIAL_ARTISTS.forEach((a) => {
        if (a.coverUrl) seedArtistCoverBySlug.set(a.slug, a.coverUrl);
      });

      const seedAlbumCoverByTitle = new Map<string, string>();
      INITIAL_ALBUMS.forEach((alb) => {
        if (alb.coverUrl) seedAlbumCoverByTitle.set(alb.title, alb.coverUrl);
      });

      const seedSongCoverBySlug = new Map<string, string>();
      INITIAL_SONGS.forEach((s) => {
        if (s.coverUrl) seedSongCoverBySlug.set(s.slug, s.coverUrl);
      });

      const firestoreArtists: ArtistRecord[] = artistsSnap.docs.map((d) => {
        const data = d.data();
        const id = Number(data.id) || Number(d.id) || 0;
        const slug = String(data.slug || '');
        const seedCover = seedArtistCoverBySlug.get(slug);
        const coverUrl =
          (id <= INITIAL_ARTISTS.length && seedCover ? seedCover : '') ||
          (data.coverUrl ? String(data.coverUrl) : '') ||
          coverCache.get(`artist:${slug}`) ||
          seedCover ||
          null;
        return {
          id,
          name: String(data.name || ''),
          slug,
          genre: String(data.genre || 'Akustik'),
          bio: data.bio ? String(data.bio) : null,
          coverUrl,
        };
      });

      const mergedArtistsMap = new Map<number, ArtistRecord>();
      if (!hasInitialSeedInFirestore) {
        seedCatalog.artists.forEach((a) => mergedArtistsMap.set(a.id, a));
      }
      firestoreArtists.forEach((a) => mergedArtistsMap.set(a.id, a));
      const rawArtists = Array.from(mergedArtistsMap.values()).sort((a, b) => a.id - b.id);

      const canonicalArtistByName = new Map<string, ArtistRecord>();
      const artistIdRemap = new Map<number, number>();
      for (const art of rawArtists) {
        const key = art.name.trim().toLowerCase();
        const existing = canonicalArtistByName.get(key);
        if (!existing) {
          canonicalArtistByName.set(key, art);
          artistIdRemap.set(art.id, art.id);
        } else {
          if (!existing.coverUrl && art.coverUrl) {
            existing.coverUrl = art.coverUrl;
          }
          artistIdRemap.set(art.id, existing.id);
        }
      }

      const artistById = new Map<number, ArtistRecord>();
      for (const [origId, canonId] of artistIdRemap.entries()) {
        const canon = Array.from(canonicalArtistByName.values()).find(
          (a) => a.id === canonId
        );
        if (canon) artistById.set(origId, canon);
      }

      const firestoreAlbums: AlbumRecord[] = albumsSnap.docs.map((d) => {
        const data = d.data();
        const id = Number(data.id) || Number(d.id) || 0;
        const title = String(data.title || '');
        const rawArtistId = Number(data.artistId);
        const artistId = artistIdRemap.get(rawArtistId) ?? rawArtistId;
        const art = artistById.get(artistId);
        const seedCover = seedAlbumCoverByTitle.get(title);
        const coverUrl =
          (id <= INITIAL_ALBUMS.length && seedCover ? seedCover : '') ||
          (data.coverUrl ? String(data.coverUrl) : '') ||
          coverCache.get(`album:${title}`) ||
          seedCover ||
          art?.coverUrl ||
          null;
        return {
          id,
          title,
          artistId,
          releaseYear: data.releaseYear ? Number(data.releaseYear) : null,
          coverUrl,
        };
      });

      const mergedAlbumsMap = new Map<number, AlbumRecord>();
      if (!hasInitialSeedInFirestore) {
        seedCatalog.albums.forEach((al) => mergedAlbumsMap.set(al.id, al));
      }
      firestoreAlbums.forEach((al) => mergedAlbumsMap.set(al.id, al));
      const rawAlbums = Array.from(mergedAlbumsMap.values()).sort((a, b) => a.id - b.id);

      const canonicalAlbumByKey = new Map<string, AlbumRecord>();
      const albumIdRemap = new Map<number, number>();
      for (const alb of rawAlbums) {
        const key = `${alb.artistId}:${alb.title.trim().toLowerCase()}`;
        const existing = canonicalAlbumByKey.get(key);
        if (!existing) {
          canonicalAlbumByKey.set(key, alb);
          albumIdRemap.set(alb.id, alb.id);
        } else {
          if (!existing.coverUrl && alb.coverUrl) {
            existing.coverUrl = alb.coverUrl;
          }
          albumIdRemap.set(alb.id, existing.id);
        }
      }

      const albumById = new Map<number, AlbumRecord>();
      for (const [origId, canonId] of albumIdRemap.entries()) {
        const canon = Array.from(canonicalAlbumByKey.values()).find(
          (al) => al.id === canonId
        );
        if (canon) albumById.set(origId, canon);
      }

      const firestoreSongs: SongWithRelations[] = songsSnap.docs.map((d) => {
        const data = d.data();
        const id = Number(data.id) || Number(d.id) || 0;
        const slug = String(data.slug || '');
        const rawArtistId = Number(data.artistId);
        const artistId = artistIdRemap.get(rawArtistId) ?? rawArtistId;
        const art = artistById.get(artistId);
        const rawAlbId = Number(data.albumId || 0);
        const albId = rawAlbId > 0 ? albumIdRemap.get(rawAlbId) ?? rawAlbId : 0;
        const alb = albId > 0 ? albumById.get(albId) : null;
        const createdTs = data.createdAt as Timestamp | undefined;
        const seedCover = seedSongCoverBySlug.get(slug);
        const coverUrl =
          (id <= INITIAL_SONGS.length && seedCover ? seedCover : '') ||
          (data.coverUrl ? String(data.coverUrl) : '') ||
          coverCache.get(`song:${slug}`) ||
          seedCover ||
          alb?.coverUrl ||
          art?.coverUrl ||
          null;
        return {
          id,
          title: String(data.title || ''),
          slug,
          artistId,
          artistName: art?.name || String(data.artistName || 'Naməlum İfaçı'),
          artistSlug: art?.slug || String(data.artistSlug || 'namelum'),
          artistGenre: art?.genre || String(data.artistGenre || 'Akustik'),
          artistCoverUrl:
            art?.coverUrl || (data.artistCoverUrl ? String(data.artistCoverUrl) : null),
          albumId: albId > 0 ? albId : null,
          albumTitle: alb?.title || (data.albumTitle ? String(data.albumTitle) : null),
          albumYear:
            alb?.releaseYear || (Number(data.albumYear) > 0 ? Number(data.albumYear) : null),
          albumCoverUrl:
            alb?.coverUrl || (data.albumCoverUrl ? String(data.albumCoverUrl) : null),
          coverUrl,
          originalKey: String(data.originalKey || 'Am'),
          capo: Number(data.capo || 0),
          tempo: Number(data.tempo || 110),
          timeSignature: String(data.timeSignature || '4/4'),
          rhythmPattern: String(data.rhythmPattern || '↓ ↓ ↑ ↑ ↓ ↑'),
          difficulty: String(data.difficulty || 'Orta'),
          chordProContent: String(data.chordProContent || ''),
          viewsCount: Number(data.viewsCount || 1),
          isFeatured: Boolean(data.isFeatured),
          isPublished: true,
          authorUid: data.authorUid ? String(data.authorUid) : undefined,
          createdAt: createdTs?.toDate
            ? createdTs.toDate().toISOString()
            : new Date().toISOString(),
        };
      });

      const mergedSongsMap = new Map<number, SongWithRelations>();
      if (!hasInitialSeedInFirestore) {
        seedCatalog.songs.forEach((s) => mergedSongsMap.set(s.id, s));
      }
      firestoreSongs.forEach((s) => mergedSongsMap.set(s.id, s));

      const enrichedSongs = Array.from(mergedSongsMap.values()).sort((a, b) => {
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.id - a.id;
      });

      const activeArtistIds = new Set(enrichedSongs.map((s) => s.artistId));
      const allArtists = Array.from(canonicalArtistByName.values())
        .filter((a) =>
          enrichedSongs.length > 0
            ? activeArtistIds.has(a.id)
            : a.id <= INITIAL_ARTISTS.length || activeArtistIds.has(a.id)
        )
        .sort((a, b) => a.name.localeCompare(b.name));

      const activeAlbumIds = new Set(
        enrichedSongs.map((s) => s.albumId).filter((id): id is number => Boolean(id))
      );
      const allAlbums = Array.from(canonicalAlbumByKey.values())
        .filter((al) =>
          enrichedSongs.length > 0
            ? activeAlbumIds.has(al.id)
            : al.id <= INITIAL_ALBUMS.length || activeAlbumIds.has(al.id)
        )
        .sort((a, b) => a.title.localeCompare(b.title));

      global._firestoreSyncedCatalog = {
        songs: enrichedSongs,
        artists: allArtists,
        albums: allAlbums,
      };
      global._firestoreSyncedCatalogAt = Date.now();
      return global._firestoreSyncedCatalog;
    }
  } catch {
    // Fallback to synced store if unauthenticated or initial empty state
  }

  return localStore;
}

/**
 * Automatically enriches any missing song, album, or artist cover artwork via the iTunes Search API.
 */
export async function enrichCatalogCovers(): Promise<void> {
  const store = await getAllCatalogData();
  const coverCache = getItunesCoverCache();

  for (const artist of store.artists) {
    if (!artist.coverUrl) {
      const { bestMatch } = await searchItunesArtwork({
        artist: artist.name,
        entity: 'musicArtist',
        limit: 5,
      });
      if (bestMatch?.artworkUrl) {
        artist.coverUrl = bestMatch.artworkUrl;
        coverCache.set(`artist:${artist.slug}`, bestMatch.artworkUrl);
      }
    }
  }

  for (const album of store.albums) {
    if (!album.coverUrl) {
      const art = store.artists.find((a) => a.id === album.artistId);
      const { bestMatch } = await searchItunesArtwork({
        artist: art?.name,
        album: album.title,
        entity: 'album',
        limit: 5,
      });
      const resolved = bestMatch?.artworkUrl || art?.coverUrl || null;
      album.coverUrl = resolved;
      if (resolved) {
        coverCache.set(`album:${album.title}`, resolved);
      }
    }
  }

  for (const song of store.songs) {
    const art = store.artists.find((a) => a.id === song.artistId);
    const alb = song.albumId ? store.albums.find((a) => a.id === song.albumId) : null;
    if (!song.coverUrl) {
      const { bestMatch } = await searchItunesArtwork({
        artist: song.artistName,
        title: song.title,
        album: song.albumTitle || undefined,
        entity: 'song',
        limit: 5,
      });
      const resolved = bestMatch?.artworkUrl || alb?.coverUrl || art?.coverUrl || null;
      song.coverUrl = resolved;
      if (resolved) {
        coverCache.set(`song:${song.slug}`, resolved);
      }
    }
    song.artistCoverUrl = art?.coverUrl || song.artistCoverUrl || song.coverUrl;
    song.albumCoverUrl = alb?.coverUrl || song.albumCoverUrl || song.coverUrl;
    if (art && !art.coverUrl && song.coverUrl) {
      art.coverUrl = song.coverUrl;
      coverCache.set(`artist:${art.slug}`, song.coverUrl);
    }
  }
}

export async function createSongRecord(input: CreateSongInput): Promise<SongWithRelations> {
  const store = getInitialStore();

  let targetArtist = store.artists.find((a) => a.id === Number(input.artistId));
  if (!targetArtist && input.newArtistName?.trim()) {
    const cleanName = input.newArtistName.trim().slice(0, 120);
    targetArtist = store.artists.find(
      (a) => a.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
  }
  if (!targetArtist && input.newArtistName?.trim()) {
    const cleanName = input.newArtistName.trim().slice(0, 120);
    const nextArtistId = store.artists.reduce((m, a) => Math.max(m, a.id), 0) + 1;
    let artistCover = input.newArtistCoverUrl?.trim().slice(0, 500) || null;
    if (!artistCover) {
      const { bestMatch } = await searchItunesArtwork({
        artist: cleanName,
        entity: 'musicArtist',
        limit: 5,
      });
      artistCover = bestMatch?.artworkUrl || null;
    }

    targetArtist = {
      id: nextArtistId,
      name: cleanName,
      slug: `${slugifyAz(cleanName)}-${nextArtistId}`,
      genre: (input.newArtistGenre?.trim() || 'Azərbaycan Musiqisi').slice(0, 80),
      bio: null,
      coverUrl: artistCover,
    };
    store.artists.push(targetArtist);
  }

  if (!targetArtist) {
    throw new Error('İfaçı seçilməli və ya yeni ifaçı adı daxil edilməlidir.');
  }

  let targetAlbum = input.albumId
    ? store.albums.find((al) => al.id === Number(input.albumId)) ?? null
    : null;

  if (!targetAlbum && input.newAlbumTitle?.trim()) {
    const cleanAlbumTitle = input.newAlbumTitle.trim().slice(0, 150);
    targetAlbum =
      store.albums.find(
        (al) =>
          al.artistId === targetArtist.id &&
          al.title.trim().toLowerCase() === cleanAlbumTitle.toLowerCase()
      ) ?? null;
  }

  if (!targetAlbum && input.newAlbumTitle?.trim()) {
    const nextAlbumId = store.albums.reduce((m, al) => Math.max(m, al.id), 0) + 1;
    const cleanAlbumTitle = input.newAlbumTitle.trim().slice(0, 150);
    let albumCover = input.newAlbumCoverUrl?.trim().slice(0, 500) || null;
    if (!albumCover) {
      const { bestMatch } = await searchItunesArtwork({
        artist: targetArtist.name,
        album: cleanAlbumTitle,
        entity: 'album',
        limit: 5,
      });
      albumCover = bestMatch?.artworkUrl || targetArtist.coverUrl || null;
    }

    targetAlbum = {
      id: nextAlbumId,
      title: cleanAlbumTitle,
      artistId: targetArtist.id,
      releaseYear: Number(input.newAlbumYear) || new Date().getFullYear(),
      coverUrl: albumCover,
    };
    store.albums.push(targetAlbum);
  }

  let resolvedSongCover = input.coverUrl?.trim().slice(0, 500) || null;
  if (!resolvedSongCover) {
    const { bestMatch } = await searchItunesArtwork({
      artist: targetArtist.name,
      title: input.title.trim(),
      album: targetAlbum?.title,
      entity: 'song',
      limit: 5,
    });
    resolvedSongCover =
      bestMatch?.artworkUrl || targetAlbum?.coverUrl || targetArtist.coverUrl || null;
  }

  if (!targetArtist.coverUrl && resolvedSongCover) {
    targetArtist.coverUrl = resolvedSongCover;
  }
  if (targetAlbum && !targetAlbum.coverUrl && resolvedSongCover) {
    targetAlbum.coverUrl = resolvedSongCover;
  }

  const pendingStore = getPendingSongsStore();
  const maxPublishedId = store.songs.reduce((m, s) => Math.max(m, s.id), 0);
  const maxPendingId = pendingStore.reduce((m, s) => Math.max(m, s.id), 0);
  const nextSongId =
    input.id && Number(input.id) > 0
      ? Number(input.id)
      : Math.max(maxPublishedId, maxPendingId) + 1;
  const shouldPublish = input.isPublished === true;

  const created: SongWithRelations = {
    id: nextSongId,
    title: input.title.trim().slice(0, 160),
    slug: `${slugifyAz(input.title)}-${nextSongId}`,
    artistId: targetArtist.id,
    artistName: targetArtist.name,
    artistSlug: targetArtist.slug,
    artistGenre: targetArtist.genre,
    artistCoverUrl: targetArtist.coverUrl,
    albumId: targetAlbum ? targetAlbum.id : null,
    albumTitle: targetAlbum ? targetAlbum.title : null,
    albumYear: targetAlbum ? targetAlbum.releaseYear : null,
    albumCoverUrl: targetAlbum ? targetAlbum.coverUrl : null,
    coverUrl: resolvedSongCover,
    originalKey: (input.originalKey || 'Am').slice(0, 12),
    capo: Math.min(12, Math.max(0, Number(input.capo) || 0)),
    tempo: Math.min(240, Math.max(40, Number(input.tempo) || 110)),
    timeSignature: (input.timeSignature || '4/4').slice(0, 10),
    rhythmPattern: (input.rhythmPattern || '↓ ↓ ↑ ↑ ↓ ↑').slice(0, 40),
    difficulty: ['Asan', 'Orta', 'Çətin'].includes(input.difficulty)
      ? input.difficulty
      : 'Orta',
    chordProContent: input.chordProContent.slice(0, 15000),
    viewsCount: 1,
    isFeatured: Boolean(input.isFeatured),
    isPublished: shouldPublish,
    authorUid: input.createdByUid,
    createdAt: new Date().toISOString(),
  };

  if (shouldPublish) {
    store.songs.unshift(created);
    invalidateCatalogCache();
  } else {
    pendingStore.unshift(created);
  }
  return created;
}

export async function getAllSongsIncludingPending(): Promise<SongWithRelations[]> {
  const store = getInitialStore();
  const pendingStore = getPendingSongsStore().filter(
    (s) => !isQuickRequestPlaceholderContent(s.chordProContent)
  );
  return [...pendingStore, ...store.songs];
}

export async function getAllSongRequests(): Promise<SongRequestRecord[]> {
  const reqStore = getSongRequestsStore();
  const legacyFromPending: SongRequestRecord[] = getPendingSongsStore()
    .filter((s) => isQuickRequestPlaceholderContent(s.chordProContent))
    .map((s) => ({
      id: s.id,
      title: s.title,
      artistName: s.artistName,
      note: '',
      status: 'pending' as const,
      authorUid: s.authorUid,
      createdAt: s.createdAt,
      isLegacySongDoc: true,
    }));

  const map = new Map<number, SongRequestRecord>();
  reqStore.forEach((r) => map.set(r.id, r));
  legacyFromPending.forEach((r) => {
    if (!map.has(r.id)) map.set(r.id, r);
  });
  return Array.from(map.values()).sort((a, b) => b.id - a.id);
}

export async function createSongRequestRecord(
  input: CreateSongRequestInput
): Promise<SongRequestRecord> {
  const reqStore = getSongRequestsStore();
  const maxId = reqStore.reduce((m, r) => Math.max(m, r.id), 0);
  const nextId =
    input.id && Number(input.id) > 0
      ? Number(input.id)
      : Math.max(maxId + 1, Math.floor(Date.now() / 1000));

  const created: SongRequestRecord = {
    id: nextId,
    title: input.title.trim().slice(0, 160),
    artistName: (input.artistName?.trim() || 'Digər İfaçılar').slice(0, 120),
    note: (input.note?.trim() || '').slice(0, 500),
    status: 'pending',
    authorUid: input.authorUid,
    createdAt: new Date().toISOString(),
  };

  const existingIdx = reqStore.findIndex((r) => r.id === nextId);
  if (existingIdx !== -1) {
    reqStore[existingIdx] = created;
  } else {
    reqStore.unshift(created);
  }
  return created;
}

export async function deleteSongRequestRecord(requestId: number): Promise<void> {
  const reqStore = getSongRequestsStore();
  global._songRequestsStore = reqStore.filter((r) => r.id !== requestId);
  const pendingStore = getPendingSongsStore();
  global._pendingSongsStore = pendingStore.filter((s) => s.id !== requestId);
}

export async function updateSongRecord(
  songId: number,
  input: Partial<CreateSongInput>
): Promise<SongWithRelations> {
  const store = getInitialStore();
  const pendingStore = getPendingSongsStore();
  let idx = store.songs.findIndex((s) => s.id === songId);
  let inPending = false;

  if (idx === -1) {
    idx = pendingStore.findIndex((s) => s.id === songId);
    if (idx !== -1) {
      inPending = true;
    }
  }

  if (idx === -1) {
    throw new Error('Yenilənəcək mahnı tapılmadı.');
  }

  const current = inPending ? pendingStore[idx] : store.songs[idx];
  const art = input.artistId
    ? store.artists.find((a) => a.id === Number(input.artistId)) ?? null
    : null;
  const alb =
    input.albumId !== undefined
      ? store.albums.find((a) => a.id === Number(input.albumId)) ?? null
      : undefined;

  let resolvedCoverUrl =
    input.coverUrl !== undefined
      ? input.coverUrl.trim().slice(0, 500) || null
      : current.coverUrl;

  if (!resolvedCoverUrl) {
    const { bestMatch } = await searchItunesArtwork({
      artist: art?.name || current.artistName,
      title: input.title || current.title,
      entity: 'song',
      limit: 5,
    });
    resolvedCoverUrl = bestMatch?.artworkUrl || current.coverUrl;
  }

  const nextIsPublished =
    input.isPublished !== undefined
      ? Boolean(input.isPublished)
      : current.isPublished ?? !inPending;

  const updated: SongWithRelations = {
    ...current,
    ...(input.title ? { title: input.title.trim().slice(0, 160) } : {}),
    ...(art
      ? {
          artistId: art.id,
          artistName: art.name,
          artistSlug: art.slug,
          artistGenre: art.genre,
          artistCoverUrl: art.coverUrl,
        }
      : {}),
    ...(alb !== undefined
      ? {
          albumId: alb ? alb.id : null,
          albumTitle: alb ? alb.title : null,
          albumYear: alb ? alb.releaseYear : null,
          albumCoverUrl: alb ? alb.coverUrl : null,
        }
      : {}),
    coverUrl: resolvedCoverUrl,
    ...(input.originalKey ? { originalKey: input.originalKey.slice(0, 12) } : {}),
    ...(input.capo !== undefined ? { capo: Number(input.capo) || 0 } : {}),
    ...(input.tempo !== undefined ? { tempo: Number(input.tempo) || 110 } : {}),
    ...(input.timeSignature ? { timeSignature: input.timeSignature.slice(0, 10) } : {}),
    ...(input.rhythmPattern ? { rhythmPattern: input.rhythmPattern.slice(0, 40) } : {}),
    ...(input.difficulty ? { difficulty: input.difficulty } : {}),
    ...(input.chordProContent
      ? { chordProContent: input.chordProContent.slice(0, 15000) }
      : {}),
    ...(input.isFeatured !== undefined ? { isFeatured: Boolean(input.isFeatured) } : {}),
    isPublished: nextIsPublished,
  };

  if (inPending && nextIsPublished) {
    pendingStore.splice(idx, 1);
    store.songs.unshift(updated);
  } else if (inPending) {
    pendingStore[idx] = updated;
  } else {
    store.songs[idx] = updated;
  }
  return updated;
}

export async function deleteSongRecord(songId: number): Promise<void> {
  const store = getInitialStore();
  const pendingStore = getPendingSongsStore();
  store.songs = store.songs.filter((s) => s.id !== songId);
  invalidateCatalogCache();
  global._pendingSongsStore = pendingStore.filter((s) => s.id !== songId);
}

export async function incrementSongViewsRecord(songId: number): Promise<void> {
  const store = getInitialStore();
  const target = store.songs.find((s) => s.id === songId);
  if (target) {
    target.viewsCount += 1;
  }
}
