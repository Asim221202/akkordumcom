import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  onSnapshot,
  serverTimestamp,
  increment,
  writeBatch,
  Timestamp,
} from 'firebase/firestore';
import {
  db,
  auth,
  OperationType,
  handleFirestoreError,
} from './firebase';
import { INITIAL_ARTISTS, INITIAL_ALBUMS, INITIAL_SONGS } from '../db/seed-data';
import { slugifyAz } from '../../lib/chordpro';
import {
  isQuickRequestPlaceholderContent,
  type ArtistRecord,
  type AlbumRecord,
  type SongWithRelations,
  type CatalogPayload,
  type CreateSongInput,
  type SongRequestRecord,
  type CreateSongRequestInput,
} from '../db/repository';

const ADMIN_EMAIL = 'rahimasim15@gmail.com';

function sanitizeId(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128) || 'doc_1';
}

let isSeedingInProgress = false;

function mapDocToSongWithRelations(
  data: Record<string, unknown>,
  artistById: Map<number, ArtistRecord>,
  albumById: Map<number, AlbumRecord>,
  seedSongCoverBySlug: Map<string, string>
): SongWithRelations {
  const id = Number(data.id);
  const slug = String(data.slug || '');
  const art = artistById.get(Number(data.artistId));
  const albId = Number(data.albumId || 0);
  const alb = albId > 0 ? albumById.get(albId) : null;
  const createdTs = data.createdAt as Timestamp | undefined;
  const seedCover = seedSongCoverBySlug.get(slug);
  const coverUrl =
    (id <= INITIAL_SONGS.length && seedCover ? seedCover : '') ||
    (data.coverUrl ? String(data.coverUrl) : '') ||
    seedCover ||
    alb?.coverUrl ||
    art?.coverUrl ||
    null;

  return {
    id,
    title: String(data.title || ''),
    slug,
    artistId: Number(data.artistId),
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
    isPublished: data.isPublished !== false,
    authorUid: data.authorUid ? String(data.authorUid) : undefined,
    createdAt: createdTs?.toDate ? createdTs.toDate().toISOString() : new Date().toISOString(),
  };
}

/**
 * Fetches published catalog data from Cloud Firestore using secure `where('isPublished', '==', true)` queries.
 */
export async function fetchFirestoreCatalogClient(): Promise<CatalogPayload | null> {
  let artistsSnap;
  let albumsSnap;
  let songsSnap;

  try {
    [artistsSnap, albumsSnap, songsSnap] = await Promise.all([
      getDocs(query(collection(db, 'artists'), where('isPublished', '==', true))),
      getDocs(query(collection(db, 'albums'), where('isPublished', '==', true))),
      getDocs(query(collection(db, 'songs'), where('isPublished', '==', true))),
    ]);
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.LIST, 'songs');
    }
    return null;
  }

  const hasInitialSeed = artistsSnap.docs.some((d) => d.id === '1');
  const isCurrentUserAdmin = Boolean(
    auth.currentUser &&
      auth.currentUser.emailVerified &&
      auth.currentUser.email === ADMIN_EMAIL
  );

  if (!hasInitialSeed) {
    if (isCurrentUserAdmin && auth.currentUser && !isSeedingInProgress) {
      isSeedingInProgress = true;
      try {
        await seedFirestoreFromClient(auth.currentUser.uid);
        const [seededArtists, seededAlbums, seededSongs] = await Promise.all([
          getDocs(query(collection(db, 'artists'), where('isPublished', '==', true))),
          getDocs(query(collection(db, 'albums'), where('isPublished', '==', true))),
          getDocs(query(collection(db, 'songs'), where('isPublished', '==', true))),
        ]);
        artistsSnap = seededArtists;
        albumsSnap = seededAlbums;
        songsSnap = seededSongs;
      } finally {
        isSeedingInProgress = false;
      }
    } else if (songsSnap.empty && artistsSnap.empty) {
      return null;
    }
  }

  if (songsSnap.empty && artistsSnap.empty) {
    return null;
  }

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
  if (!hasInitialSeed) {
    INITIAL_ARTISTS.forEach((a, idx) => {
      mergedArtistsMap.set(idx + 1, {
        id: idx + 1,
        name: a.name,
        slug: a.slug,
        genre: a.genre,
        bio: a.bio,
        coverUrl: a.coverUrl || null,
      });
    });
  }
  firestoreArtists.forEach((a) => mergedArtistsMap.set(a.id, a));
  const rawArtists = Array.from(mergedArtistsMap.values()).sort((a, b) => a.id - b.id);

  // Deduplicate artists by normalized name and build artistId remap for duplicate records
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
    const canon = Array.from(canonicalArtistByName.values()).find((a) => a.id === canonId);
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
  if (!hasInitialSeed) {
    INITIAL_ALBUMS.forEach((alb, idx) => {
      const art = Array.from(canonicalArtistByName.values()).find(
        (a) => a.slug === alb.artistSlug
      );
      mergedAlbumsMap.set(idx + 1, {
        id: idx + 1,
        title: alb.title,
        artistId: art?.id ?? 1,
        releaseYear: alb.releaseYear,
        coverUrl: alb.coverUrl || art?.coverUrl || null,
      });
    });
  }
  firestoreAlbums.forEach((al) => mergedAlbumsMap.set(al.id, al));
  const rawAlbums = Array.from(mergedAlbumsMap.values()).sort((a, b) => a.id - b.id);

  // Deduplicate albums by normalized title + canonical artistId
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
    const canon = Array.from(canonicalAlbumByKey.values()).find((al) => al.id === canonId);
    if (canon) albumById.set(origId, canon);
  }

  const firestoreSongs: SongWithRelations[] = songsSnap.docs.map((d) => {
    const rawData = d.data();
    const mapped = mapDocToSongWithRelations(
      { ...rawData, id: Number(rawData.id) || Number(d.id) || 0 },
      artistById,
      albumById,
      seedSongCoverBySlug
    );
    const canonArtistId = artistIdRemap.get(mapped.artistId) ?? mapped.artistId;
    const canonAlbumId = mapped.albumId
      ? albumIdRemap.get(mapped.albumId) ?? mapped.albumId
      : null;
    return {
      ...mapped,
      artistId: canonArtistId,
      albumId: canonAlbumId,
    };
  });

  const mergedSongsMap = new Map<number, SongWithRelations>();
  if (!hasInitialSeed) {
    const allCanonArtists = Array.from(canonicalArtistByName.values());
    const allCanonAlbums = Array.from(canonicalAlbumByKey.values());
    INITIAL_SONGS.forEach((s, idx) => {
      const art = allCanonArtists.find((a) => a.slug === s.artistSlug) ?? allCanonArtists[0];
      const alb = allCanonAlbums.find((al) => al.title === s.albumTitle) ?? null;
      mergedSongsMap.set(idx + 1, {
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
        coverUrl: s.coverUrl || alb?.coverUrl || art.coverUrl || null,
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
      });
    });
  }
  firestoreSongs.forEach((s) => mergedSongsMap.set(s.id, s));

  const songs = Array.from(mergedSongsMap.values()).sort((a, b) => {
    if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
    return b.id - a.id;
  });

  const activeArtistIds = new Set(songs.map((s) => s.artistId));
  const artists = Array.from(canonicalArtistByName.values())
    .filter((a) =>
      songs.length > 0
        ? activeArtistIds.has(a.id)
        : a.id <= INITIAL_ARTISTS.length || activeArtistIds.has(a.id)
    )
    .sort((a, b) => a.name.localeCompare(b.name));

  const activeAlbumIds = new Set(
    songs.map((s) => s.albumId).filter((id): id is number => Boolean(id))
  );
  const albums = Array.from(canonicalAlbumByKey.values())
    .filter((al) =>
      songs.length > 0
        ? activeAlbumIds.has(al.id)
        : al.id <= INITIAL_ALBUMS.length || activeAlbumIds.has(al.id)
    )
    .sort((a, b) => a.title.localeCompare(b.title));

  return { songs, artists, albums };
}

/**
 * Fetches pending full song submissions (for admins) or the current user's own submitted full songs.
 * Quick song requests (without chords/lyrics) are excluded here and handled via `fetchSongRequestsClient`.
 */
export async function fetchPendingAndUserSongsClient(
  isAdmin: boolean,
  artists: ArtistRecord[],
  albums: AlbumRecord[]
): Promise<SongWithRelations[]> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return [];
  }

  const artistById = new Map<number, ArtistRecord>();
  artists.forEach((a) => artistById.set(a.id, a));
  const albumById = new Map<number, AlbumRecord>();
  albums.forEach((al) => albumById.set(al.id, al));
  const seedSongCoverBySlug = new Map<string, string>();
  INITIAL_SONGS.forEach((s) => {
    if (s.coverUrl) seedSongCoverBySlug.set(s.slug, s.coverUrl);
  });

  try {
    const q = isAdmin
      ? query(collection(db, 'songs'), where('isPublished', '==', false))
      : query(
          collection(db, 'songs'),
          where('authorUid', '==', sanitizeId(auth.currentUser.uid))
        );
    const snap = await getDocs(q);
    const results = snap.docs
      .map((d) =>
        mapDocToSongWithRelations(d.data(), artistById, albumById, seedSongCoverBySlug)
      )
      .filter((s) => !isQuickRequestPlaceholderContent(s.chordProContent));
    results.sort((a, b) => b.id - a.id);
    return results;
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.LIST, 'songs');
    }
    return [];
  }
}

export function subscribeToPendingOrUserSongs(
  isAdmin: boolean,
  onUpdate: () => void
): () => void {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return () => {};
  }
  const q = isAdmin
    ? query(collection(db, 'songs'), where('isPublished', '==', false))
    : query(
        collection(db, 'songs'),
        where('authorUid', '==', sanitizeId(auth.currentUser.uid))
      );

  return onSnapshot(
    q,
    () => {
      onUpdate();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'songs');
    }
  );
}

/**
 * Fetches user song requests ("Mahnı İstəkləri") from `/songRequests` plus any legacy quick-request records in `/songs`.
 */
export async function fetchSongRequestsClient(
  isAdmin: boolean
): Promise<SongRequestRecord[]> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return [];
  }

  const safeUid = sanitizeId(auth.currentUser.uid);
  const requestsMap = new Map<number, SongRequestRecord>();

  try {
    const reqQuery = isAdmin
      ? query(collection(db, 'songRequests'), where('status', '==', 'pending'))
      : query(collection(db, 'songRequests'), where('authorUid', '==', safeUid));
    const snap = await getDocs(reqQuery);
    snap.docs.forEach((d) => {
      const data = d.data();
      const id = Number(data.id);
      const createdTs = data.createdAt as Timestamp | undefined;
      requestsMap.set(id, {
        id,
        title: String(data.title || ''),
        artistName: String(data.artistName || 'Digər İfaçılar'),
        note: String(data.note || ''),
        status: data.status === 'completed' ? 'completed' : 'pending',
        authorUid: data.authorUid ? String(data.authorUid) : undefined,
        createdAt: createdTs?.toDate
          ? createdTs.toDate().toISOString()
          : new Date().toISOString(),
      });
    });
  } catch (error) {
    if (error instanceof Error && error.message.includes('Missing or insufficient permissions')) {
      handleFirestoreError(error, OperationType.LIST, 'songRequests');
    }
  }

  // Also migrate/include any legacy quick requests previously stored in `songs`
  try {
    const legacySongsQuery = isAdmin
      ? query(collection(db, 'songs'), where('isPublished', '==', false))
      : query(collection(db, 'songs'), where('authorUid', '==', safeUid));
    const legacySnap = await getDocs(legacySongsQuery);
    legacySnap.docs.forEach((d) => {
      const data = d.data();
      const content = String(data.chordProContent || '');
      if (isQuickRequestPlaceholderContent(content)) {
        const id = Number(data.id);
        const createdTs = data.createdAt as Timestamp | undefined;
        if (!requestsMap.has(id)) {
          requestsMap.set(id, {
            id,
            title: String(data.title || ''),
            artistName: String(data.artistName || 'Digər İfaçılar'),
            note: '',
            status: 'pending',
            authorUid: data.authorUid ? String(data.authorUid) : undefined,
            createdAt: createdTs?.toDate
              ? createdTs.toDate().toISOString()
              : new Date().toISOString(),
            isLegacySongDoc: true,
          });
        }
      }
    });
  } catch {
    // Ignore secondary legacy scan errors
  }

  return Array.from(requestsMap.values()).sort((a, b) => b.id - a.id);
}

export function subscribeToSongRequests(
  isAdmin: boolean,
  onUpdate: () => void
): () => void {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return () => {};
  }
  const safeUid = sanitizeId(auth.currentUser.uid);
  const q = isAdmin
    ? query(collection(db, 'songRequests'), where('status', '==', 'pending'))
    : query(collection(db, 'songRequests'), where('authorUid', '==', safeUid));

  return onSnapshot(
    q,
    () => {
      onUpdate();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'songRequests');
    }
  );
}

export async function createSongRequestInFirestoreClient(
  input: CreateSongRequestInput,
  existingRequests: SongRequestRecord[] = []
): Promise<number> {
  if (!auth.currentUser) return 0;
  const authorUid = sanitizeId(auth.currentUser.uid);
  const now = serverTimestamp();

  const maxId = existingRequests.reduce((max, r) => Math.max(max, r.id), 0);
  const nextId = Math.max(maxId + 1, Math.floor(Date.now() / 1000));
  const title = input.title.trim().slice(0, 160);
  const artistName = (input.artistName?.trim() || 'Digər İfaçılar').slice(0, 120);
  const note = (input.note?.trim() || '').slice(0, 500);
  const path = `songRequests/${nextId}`;

  try {
    await setDoc(doc(db, 'songRequests', String(nextId)), {
      id: nextId,
      title,
      artistName,
      note,
      status: 'pending',
      authorUid,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  return nextId;
}

export async function deleteSongRequestInFirestoreClient(
  requestId: number,
  isLegacySongDoc = false
): Promise<void> {
  if (!auth.currentUser) return;
  const collectionName = isLegacySongDoc ? 'songs' : 'songRequests';
  const path = `${collectionName}/${requestId}`;
  try {
    await deleteDoc(doc(db, collectionName, String(requestId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedFirestoreFromClient(authorUid: string): Promise<void> {
  const safeUid = sanitizeId(authorUid);
  const now = serverTimestamp();

  // Step 1: Seed parent artists first so relational exists() checks always succeed
  const artistsBatch = writeBatch(db);
  const artistMap = new Map<
    string,
    { id: number; name: string; slug: string; genre: string; coverUrl: string }
  >();
  INITIAL_ARTISTS.forEach((item, index) => {
    const id = index + 1;
    const coverUrl = (item.coverUrl || '').slice(0, 500);
    const ref = doc(db, 'artists', String(id));
    artistsBatch.set(ref, {
      id,
      name: item.name.slice(0, 120),
      slug: sanitizeId(item.slug),
      genre: item.genre.slice(0, 80),
      bio: (item.bio || '').slice(0, 1000),
      coverUrl,
      authorUid: safeUid,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    });
    artistMap.set(item.slug, {
      id,
      name: item.name,
      slug: sanitizeId(item.slug),
      genre: item.genre,
      coverUrl,
    });
  });

  try {
    await artistsBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'artists');
  }

  // Step 2: Seed albums and songs
  const catalogBatch = writeBatch(db);
  const albumMap = new Map<
    string,
    { id: number; title: string; releaseYear: number; coverUrl: string }
  >();
  INITIAL_ALBUMS.forEach((alb, index) => {
    const id = index + 1;
    const artist = artistMap.get(alb.artistSlug);
    if (!artist) return;
    const coverUrl = (alb.coverUrl || artist.coverUrl || '').slice(0, 500);
    const ref = doc(db, 'albums', String(id));
    catalogBatch.set(ref, {
      id,
      title: alb.title.slice(0, 150),
      artistId: artist.id,
      releaseYear: alb.releaseYear,
      coverUrl,
      authorUid: safeUid,
      isPublished: true,
      createdAt: now,
      updatedAt: now,
    });
    albumMap.set(alb.title, {
      id,
      title: alb.title,
      releaseYear: alb.releaseYear,
      coverUrl,
    });
  });

  INITIAL_SONGS.forEach((s, index) => {
    const id = index + 1;
    const artist = artistMap.get(s.artistSlug);
    if (!artist) return;
    const album = albumMap.get(s.albumTitle);
    const coverUrl = (s.coverUrl || album?.coverUrl || artist.coverUrl || '').slice(0, 500);
    const ref = doc(db, 'songs', String(id));
    catalogBatch.set(ref, {
      id,
      title: s.title.slice(0, 160),
      slug: sanitizeId(s.slug),
      artistId: artist.id,
      artistName: artist.name.slice(0, 120),
      artistSlug: artist.slug,
      artistGenre: artist.genre.slice(0, 80),
      artistCoverUrl: artist.coverUrl,
      albumId: album ? album.id : 0,
      albumTitle: album ? album.title.slice(0, 150) : '',
      albumYear: album ? album.releaseYear : 0,
      albumCoverUrl: album ? album.coverUrl : '',
      coverUrl,
      originalKey: s.originalKey.slice(0, 12),
      capo: s.capo,
      tempo: s.tempo,
      timeSignature: s.timeSignature.slice(0, 10),
      rhythmPattern: s.rhythmPattern.slice(0, 40),
      difficulty: ['Asan', 'Orta', 'Çətin'].includes(s.difficulty) ? s.difficulty : 'Orta',
      chordProContent: s.chordProContent.slice(0, 15000),
      viewsCount: s.viewsCount,
      isFeatured: s.isFeatured,
      isPublished: true,
      authorUid: safeUid,
      createdAt: now,
      updatedAt: now,
    });
  });

  try {
    await catalogBatch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'songs');
  }
}

export function subscribeToPublishedSongs(
  onUpdate: () => void
): () => void {
  const q = query(collection(db, 'songs'), where('isPublished', '==', true));
  return onSnapshot(
    q,
    () => {
      onUpdate();
    },
    (error) => {
      handleFirestoreError(error, OperationType.LIST, 'songs');
    }
  );
}

export async function createSongInFirestoreClient(
  input: CreateSongInput,
  currentCatalog: CatalogPayload,
  isAdmin = false,
  extraSongs: SongWithRelations[] = []
): Promise<number> {
  if (!auth.currentUser) return 0;
  const authorUid = sanitizeId(auth.currentUser.uid);
  const now = serverTimestamp();

  const resolvedSongCover = (input.coverUrl || '').trim().slice(0, 500);

  let targetArtist = currentCatalog.artists.find((a) => a.id === Number(input.artistId));
  if (!targetArtist && input.newArtistName?.trim()) {
    const cleanName = input.newArtistName.trim().slice(0, 120);
    targetArtist = currentCatalog.artists.find(
      (a) => a.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
  }
  if (!targetArtist && input.newArtistName?.trim()) {
    const nextArtistId = Math.max(
      currentCatalog.artists.reduce((max, a) => Math.max(max, a.id), 0) + 1,
      Math.floor(Date.now() / 1000)
    );
    const cleanName = input.newArtistName.trim().slice(0, 120);
    const slug = sanitizeId(`${slugifyAz(cleanName)}-${nextArtistId}`);
    const genre = (input.newArtistGenre?.trim() || 'Azərbaycan Musiqisi').slice(0, 80);
    const artistCoverUrl = (input.newArtistCoverUrl || resolvedSongCover || '')
      .trim()
      .slice(0, 500);
    const artistPath = `artists/${nextArtistId}`;
    try {
      await setDoc(doc(db, 'artists', String(nextArtistId)), {
        id: nextArtistId,
        name: cleanName,
        slug,
        genre,
        bio: '',
        coverUrl: artistCoverUrl,
        authorUid,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      });
      targetArtist = {
        id: nextArtistId,
        name: cleanName,
        slug,
        genre,
        bio: null,
        coverUrl: artistCoverUrl || null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, artistPath);
    }
  }

  if (!targetArtist) return 0;

  let targetAlbum = input.albumId
    ? currentCatalog.albums.find((al) => al.id === Number(input.albumId)) ?? null
    : null;

  if (!targetAlbum && input.newAlbumTitle?.trim()) {
    const cleanAlbTitle = input.newAlbumTitle.trim().slice(0, 150);
    targetAlbum =
      currentCatalog.albums.find(
        (al) =>
          al.artistId === targetArtist.id &&
          al.title.trim().toLowerCase() === cleanAlbTitle.toLowerCase()
      ) ?? null;
  }

  if (!targetAlbum && input.newAlbumTitle?.trim()) {
    const nextAlbumId = Math.max(
      currentCatalog.albums.reduce((max, al) => Math.max(max, al.id), 0) + 1,
      Math.floor(Date.now() / 1000)
    );
    const releaseYear = Math.min(
      2100,
      Math.max(1900, Number(input.newAlbumYear) || new Date().getFullYear())
    );
    const title = input.newAlbumTitle.trim().slice(0, 150);
    const albumCoverUrl = (
      input.newAlbumCoverUrl ||
      resolvedSongCover ||
      targetArtist.coverUrl ||
      ''
    )
      .trim()
      .slice(0, 500);
    const albumPath = `albums/${nextAlbumId}`;
    try {
      await setDoc(doc(db, 'albums', String(nextAlbumId)), {
        id: nextAlbumId,
        title,
        artistId: targetArtist.id,
        releaseYear,
        coverUrl: albumCoverUrl,
        authorUid,
        isPublished: true,
        createdAt: now,
        updatedAt: now,
      });
      targetAlbum = {
        id: nextAlbumId,
        title,
        artistId: targetArtist.id,
        releaseYear,
        coverUrl: albumCoverUrl || null,
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, albumPath);
    }
  }

  const allKnown = [...currentCatalog.songs, ...extraSongs];
  const maxCatalogId = allKnown.reduce((max, s) => Math.max(max, s.id), 0);
  const nextSongId = Math.max(maxCatalogId + 1, Math.floor(Date.now() / 1000));
  const slug = sanitizeId(`${slugifyAz(input.title)}-${nextSongId}`);
  const difficulty = ['Asan', 'Orta', 'Çətin'].includes(input.difficulty)
    ? input.difficulty
    : 'Orta';
  const songPath = `songs/${nextSongId}`;
  const finalCoverUrl = (
    resolvedSongCover ||
    targetAlbum?.coverUrl ||
    targetArtist.coverUrl ||
    ''
  )
    .trim()
    .slice(0, 500);

  // Non-admins submit songs as pending requests (isPublished: false); admins publish directly (isPublished: true)
  const shouldPublish = Boolean(isAdmin);

  try {
    await setDoc(doc(db, 'songs', String(nextSongId)), {
      id: nextSongId,
      title: input.title.trim().slice(0, 160),
      slug,
      artistId: targetArtist.id,
      artistName: targetArtist.name.slice(0, 120),
      artistSlug: sanitizeId(targetArtist.slug),
      artistGenre: targetArtist.genre.slice(0, 80),
      artistCoverUrl: (targetArtist.coverUrl || finalCoverUrl).slice(0, 500),
      albumId: targetAlbum ? targetAlbum.id : 0,
      albumTitle: targetAlbum ? targetAlbum.title.slice(0, 150) : '',
      albumYear: targetAlbum?.releaseYear ? targetAlbum.releaseYear : 0,
      albumCoverUrl: (targetAlbum?.coverUrl || finalCoverUrl).slice(0, 500),
      coverUrl: finalCoverUrl,
      originalKey: (input.originalKey || 'Am').slice(0, 12),
      capo: Math.min(12, Math.max(0, Number(input.capo) || 0)),
      tempo: Math.min(240, Math.max(40, Number(input.tempo) || 110)),
      timeSignature: (input.timeSignature || '4/4').slice(0, 10),
      rhythmPattern: (input.rhythmPattern || '↓ ↓ ↑ ↑ ↓ ↑').slice(0, 40),
      difficulty,
      chordProContent: input.chordProContent.slice(0, 15000),
      viewsCount: 1,
      isFeatured: Boolean(input.isFeatured),
      isPublished: shouldPublish,
      authorUid,
      createdAt: now,
      updatedAt: now,
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, songPath);
  }

  return nextSongId;
}

export async function approveSongInFirestoreClient(songId: number): Promise<void> {
  if (!auth.currentUser) return;
  const songPath = `songs/${songId}`;
  try {
    await updateDoc(doc(db, 'songs', String(songId)), {
      isPublished: true,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, songPath);
  }
}

export async function updateSongInFirestoreClient(
  songId: number,
  input: Partial<CreateSongInput>,
  currentCatalog: CatalogPayload,
  allKnownSongs?: SongWithRelations[],
  isAdmin = false
): Promise<void> {
  if (!auth.currentUser) return;
  const searchPool = allKnownSongs || currentCatalog.songs;
  const targetSong = searchPool.find((s) => s.id === songId);
  if (!targetSong) return;

  const targetArtist = input.artistId
    ? currentCatalog.artists.find((a) => a.id === Number(input.artistId))
    : currentCatalog.artists.find((a) => a.id === targetSong.artistId);

  const targetAlbum =
    input.albumId !== undefined
      ? currentCatalog.albums.find((al) => al.id === Number(input.albumId)) ?? null
      : targetSong.albumId
      ? currentCatalog.albums.find((al) => al.id === targetSong.albumId) ?? null
      : null;

  const newTitle = (input.title || targetSong.title).trim().slice(0, 160);
  const newSlug = sanitizeId(`${slugifyAz(newTitle)}-${songId}`);
  const finalCoverUrl = (
    input.coverUrl ??
    targetSong.coverUrl ??
    targetAlbum?.coverUrl ??
    targetArtist?.coverUrl ??
    ''
  )
    .trim()
    .slice(0, 500);

  const difficulty =
    input.difficulty && ['Asan', 'Orta', 'Çətin'].includes(input.difficulty)
      ? input.difficulty
      : targetSong.difficulty || 'Orta';

  const songPath = `songs/${songId}`;
  const updatePayload: Record<string, unknown> = {
    title: newTitle,
    slug: newSlug,
    artistId: targetArtist ? targetArtist.id : targetSong.artistId,
    artistName: (targetArtist ? targetArtist.name : targetSong.artistName).slice(0, 120),
    artistSlug: sanitizeId(targetArtist ? targetArtist.slug : targetSong.artistSlug),
    artistGenre: (targetArtist ? targetArtist.genre : targetSong.artistGenre).slice(0, 80),
    artistCoverUrl: (targetArtist?.coverUrl || finalCoverUrl).slice(0, 500),
    albumId: targetAlbum ? targetAlbum.id : 0,
    albumTitle: targetAlbum ? targetAlbum.title.slice(0, 150) : '',
    albumYear: targetAlbum?.releaseYear ? targetAlbum.releaseYear : 0,
    albumCoverUrl: (targetAlbum?.coverUrl || finalCoverUrl).slice(0, 500),
    coverUrl: finalCoverUrl,
    originalKey: (input.originalKey || targetSong.originalKey || 'Am').slice(0, 12),
    capo: Math.min(12, Math.max(0, Number(input.capo ?? targetSong.capo) || 0)),
    tempo: Math.min(240, Math.max(40, Number(input.tempo ?? targetSong.tempo) || 110)),
    timeSignature: (input.timeSignature || targetSong.timeSignature || '4/4').slice(0, 10),
    rhythmPattern: (input.rhythmPattern || targetSong.rhythmPattern || '↓ ↓ ↑ ↑ ↓ ↑').slice(
      0,
      40
    ),
    difficulty,
    chordProContent: (input.chordProContent || targetSong.chordProContent).slice(0, 15000),
    isFeatured:
      input.isFeatured !== undefined ? Boolean(input.isFeatured) : targetSong.isFeatured,
    updatedAt: serverTimestamp(),
  };

  if (isAdmin) {
    updatePayload.isPublished =
      input.isPublished !== undefined ? Boolean(input.isPublished) : true;
  }

  try {
    await updateDoc(doc(db, 'songs', String(songId)), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, songPath);
  }
}

export async function deleteSongInFirestoreClient(songId: number): Promise<void> {
  if (!auth.currentUser) return;
  const path = `songs/${songId}`;
  try {
    await deleteDoc(doc(db, 'songs', String(songId)));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function incrementSongViewInFirestoreClient(songId: number): Promise<void> {
  if (!auth.currentUser) return;
  const path = `songs/${songId}`;
  try {
    await updateDoc(doc(db, 'songs', String(songId)), {
      viewsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function ensureUserProfileInFirestoreClient(
  uid: string,
  email: string,
  displayName: string
): Promise<string> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) {
    return displayName;
  }
  const safeUid = sanitizeId(uid);
  const cleanEmail = email.trim().slice(0, 254);
  const cleanName = (displayName || email.split('@')[0] || 'İstifadəçi').trim().slice(0, 100);
  const userRef = doc(db, 'users', safeUid);

  try {
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      const existingData = snap.data();
      return String(existingData.displayName || cleanName);
    }
    const now = serverTimestamp();
    await setDoc(userRef, {
      uid: safeUid,
      email: cleanEmail,
      displayName: cleanName,
      createdAt: now,
      updatedAt: now,
    });
    return cleanName;
  } catch {
    return cleanName;
  }
}

export async function updateUserProfileInFirestoreClient(
  uid: string,
  displayName: string
): Promise<void> {
  if (!auth.currentUser || !auth.currentUser.emailVerified) return;
  const safeUid = sanitizeId(uid);
  const cleanName = displayName.trim().slice(0, 100);
  if (!cleanName) return;
  const path = `users/${safeUid}`;
  const userRef = doc(db, 'users', safeUid);
  try {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      const now = serverTimestamp();
      await setDoc(userRef, {
        uid: safeUid,
        email: (auth.currentUser.email || '').slice(0, 254),
        displayName: cleanName,
        createdAt: now,
        updatedAt: now,
      });
    } else {
      await updateDoc(userRef, {
        displayName: cleanName,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}


export interface AdminUserRecord {
  uid: string;
  email: string;
  displayName: string;
  createdAt: string;
  updatedAt: string;
}

export async function fetchAllUsersClient(isAdmin: boolean): Promise<AdminUserRecord[]> {
  if (!isAdmin) return [];
  try {
    const snap = await getDocs(collection(db, 'users'));
    const users: AdminUserRecord[] = snap.docs.map((d) => {
      const data = d.data();
      const createdTs = data.createdAt as Timestamp | undefined;
      const updatedTs = data.updatedAt as Timestamp | undefined;
      return {
        uid: String(data.uid || d.id),
        email: String(data.email || ''),
        displayName: String(data.displayName || ''),
        createdAt: createdTs?.toDate ? createdTs.toDate().toISOString() : '',
        updatedAt: updatedTs?.toDate ? updatedTs.toDate().toISOString() : '',
      };
    });
    return users.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (err) {
    console.warn('Admin users fetch warning:', err);
    return [];
  }
}
