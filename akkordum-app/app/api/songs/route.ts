import { NextRequest, NextResponse } from 'next/server';
import {
  getAllCatalogData,
  createSongRecord,
  CreateSongInput,
} from '../../../src/db/repository.ts';
import { verifyRequestAuth, ADMIN_EMAIL } from '../../../src/lib/auth-helper.ts';
import { INITIAL_ARTISTS, INITIAL_ALBUMS, INITIAL_SONGS } from '../../../src/db/seed-data.ts';

function buildFallbackCatalog() {
  const artists = INITIAL_ARTISTS.map((a, idx) => ({
    id: idx + 1,
    name: a.name,
    slug: a.slug,
    genre: a.genre,
    bio: a.bio,
    coverUrl: a.coverUrl || null,
  }));
  const albums = INITIAL_ALBUMS.map((alb, idx) => {
    const art = artists.find((a) => a.slug === alb.artistSlug);
    return {
      id: idx + 1,
      title: alb.title,
      artistId: art?.id ?? 1,
      releaseYear: alb.releaseYear,
      coverUrl: alb.coverUrl || art?.coverUrl || null,
    };
  });
  const songs = INITIAL_SONGS.map((s, idx) => {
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
    };
  });
  return { songs, artists, albums };
}

export async function GET() {
  try {
    const data = await getAllCatalogData();
    return NextResponse.json(data);
  } catch {
    return NextResponse.json(buildFallbackCatalog());
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Mahnı əlavə etmək üçün hesabınıza daxil olmalısınız.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as CreateSongInput;

    if (!body.title?.trim()) {
      return NextResponse.json({ error: 'Mahnının adı mütləq daxil edilməlidir.' }, { status: 400 });
    }
    if (!body.chordProContent?.trim()) {
      return NextResponse.json(
        { error: 'Mahnı sözləri və akkordlar daxil edilməlidir.' },
        { status: 400 }
      );
    }

    const isAdmin = Boolean(authUser.email_verified && authUser.email === ADMIN_EMAIL);
    if (!isAdmin) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Hələlik yalnız admin yeni mahnı əlavə edə bilər.' },
        { status: 403 }
      );
    }

    const created = await createSongRecord({
      ...body,
      isPublished: true,
      createdByUid: authUser.uid,
    });

    const catalog = await getAllCatalogData();
    return NextResponse.json({ song: created, catalog }, { status: 201 });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Mahnını əlavə etmək mümkün olmadı.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
