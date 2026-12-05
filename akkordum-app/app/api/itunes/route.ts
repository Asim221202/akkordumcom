import { NextRequest, NextResponse } from 'next/server';
import { searchItunesArtwork } from '@/lib/itunes';
import { enrichCatalogCovers, getAllCatalogData } from '@/src/db/repository';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const term = searchParams.get('term') || undefined;
  const title = searchParams.get('title') || undefined;
  const artist = searchParams.get('artist') || undefined;
  const album = searchParams.get('album') || undefined;
  const rawEntity = searchParams.get('entity') || 'song';
  const entity =
    rawEntity === 'album' ||
    rawEntity === 'musicTrack' ||
    rawEntity === 'musicArtist'
      ? rawEntity
      : 'song';
  const limit = Number(searchParams.get('limit') || 8);

  const data = await searchItunesArtwork({
    term,
    title,
    artist,
    album,
    entity,
    limit,
  });

  return NextResponse.json(data);
}

export async function POST() {
  try {
    await enrichCatalogCovers();
    const catalog = await getAllCatalogData();
    return NextResponse.json({ catalog });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'iTunes sinxronizasiya xətası';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
