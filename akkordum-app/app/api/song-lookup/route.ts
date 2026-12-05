import { NextRequest, NextResponse } from 'next/server';
import { lookupSongLyricsAndAlbum } from '@/lib/song-lookup';

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const q = searchParams.get('q') || undefined;
  const title = searchParams.get('title') || undefined;
  const artist = searchParams.get('artist') || undefined;
  const album = searchParams.get('album') || undefined;

  if (!q && !title && !artist) {
    return NextResponse.json(
      { error: 'Axtarış üçün mahnı və ya ifaçı adını daxil edin.' },
      { status: 400 }
    );
  }

  const data = await lookupSongLyricsAndAlbum({
    q,
    title,
    artist,
    album,
  });

  return NextResponse.json(data);
}
