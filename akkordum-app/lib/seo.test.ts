import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBaseSongSlug,
  buildSongSeoSlug,
  buildSongPath,
  findSongByUrlSlug,
  buildSongSeoMetadata,
  buildSongJsonLd,
  safeJsonLdStringify,
} from './seo.ts';
import type { SongWithRelations } from '../src/db/repository.ts';

const SAMPLE_SONGS: SongWithRelations[] = [
  {
    id: 18,
    title: 'Haberin Yok Ölüyorum',
    slug: 'haberin-yok-oluyorum-18',
    artistId: 6,
    artistName: 'Duman',
    artistSlug: 'duman-6',
    artistGenre: 'Rock',
    artistCoverUrl: 'https://example.com/duman.jpg',
    albumId: 3,
    albumTitle: 'Belki Alışman Lazım',
    albumYear: 2002,
    albumCoverUrl: 'https://example.com/album.jpg',
    coverUrl: 'https://example.com/cover.jpg',
    originalKey: 'C#m',
    capo: 0,
    tempo: 112,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Orta',
    chordProContent: '[Bənd 1]\n[C#m]Haberin yok [E]ölüyorum [G#m]yavaş yavaş',
    viewsCount: 120,
    isFeatured: true,
    isPublished: true,
    createdAt: '2026-01-10T10:00:00.000Z',
  },
  {
    id: 24,
    title: 'Yalın - Keşke',
    slug: 'yalin-keske-24',
    artistId: 12,
    artistName: 'YALIN',
    artistSlug: 'yalin-12',
    artistGenre: 'Pop',
    artistCoverUrl: null,
    albumId: null,
    albumTitle: null,
    albumYear: null,
    albumCoverUrl: null,
    coverUrl: null,
    originalKey: 'Dm',
    capo: 2,
    tempo: 98,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Asan',
    chordProContent: '[Dm]Keşke [Gm]gitmeseydin',
    viewsCount: 45,
    isFeatured: false,
    isPublished: true,
    createdAt: '2026-01-12T10:00:00.000Z',
  },
  {
    id: 31,
    title: 'Ayrılıq',
    slug: 'ayriliq-31',
    artistId: 15,
    artistName: 'Flora Kərimova',
    artistSlug: 'flora-kerimova-15',
    artistGenre: 'Estrada',
    artistCoverUrl: null,
    albumId: null,
    albumTitle: 'İfalar, Vol. 1',
    albumYear: 2022,
    albumCoverUrl: null,
    coverUrl: 'https://example.com/ayriliq.jpg',
    originalKey: 'Gm',
    capo: 0,
    tempo: 88,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Orta',
    chordProContent: '[Gm]Fikrindən gecələr [Cm]yata bilmirəm',
    viewsCount: 80,
    isFeatured: true,
    isPublished: true,
    createdAt: '2026-01-15T10:00:00.000Z',
  },
];

describe('SEO slug and metadata helpers', () => {
  it('builds clean artist-title SEO slugs without duplicating artist prefix', () => {
    assert.equal(buildBaseSongSlug(SAMPLE_SONGS[0]), 'duman-haberin-yok-oluyorum');
    assert.equal(buildBaseSongSlug(SAMPLE_SONGS[1]), 'yalin-keske');
    assert.equal(buildBaseSongSlug(SAMPLE_SONGS[2]), 'flora-kerimova-ayriliq');
    assert.equal(
      buildSongPath(SAMPLE_SONGS[0], SAMPLE_SONGS),
      '/duman/haberin-yok-oluyorum'
    );
  });

  it('disambiguates colliding artist-title slugs with numeric song ID', () => {
    const duplicate = { ...SAMPLE_SONGS[0], id: 99, slug: 'haberin-yok-oluyorum-99' };
    const list = [...SAMPLE_SONGS, duplicate];
    assert.equal(buildSongSeoSlug(SAMPLE_SONGS[0], list), 'duman-haberin-yok-oluyorum-18');
    assert.equal(buildSongSeoSlug(duplicate, list), 'duman-haberin-yok-oluyorum-99');
  });

  it('findSongByUrlSlug resolves canonical, legacy Firestore, suffixed, and title slugs while rejecting assets', () => {
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'duman-haberin-yok-oluyorum')?.id, 18);
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'haberin-yok-oluyorum-18')?.id, 18);
    assert.equal(
      findSongByUrlSlug(SAMPLE_SONGS, 'duman-haberin-yok-oluyorum-akkordlari')?.id,
      18
    );
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'ayriliq')?.id, 31);
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'favicon.ico'), null);
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'admin'), null);
    assert.equal(findSongByUrlSlug(SAMPLE_SONGS, 'nonexistent-song'), null);
  });

  it('buildSongSeoMetadata and buildSongJsonLd produce rich Google-indexable metadata', () => {
    const meta = buildSongSeoMetadata(SAMPLE_SONGS[0], SAMPLE_SONGS);
    assert.equal(meta.title, 'Duman - Haberin Yok Ölüyorum Akkordları');
    assert.ok(String(meta.description).includes('C#m'));
    assert.ok(String(meta.alternates?.canonical).endsWith('/duman/haberin-yok-oluyorum'));

    const jsonLd = buildSongJsonLd(SAMPLE_SONGS[0], SAMPLE_SONGS);
    const serialized = safeJsonLdStringify(jsonLd);
    assert.ok(serialized.includes('MusicComposition'));
    assert.ok(serialized.includes('BreadcrumbList'));
    assert.ok(serialized.includes('Haberin yok ölüyorum'));
    assert.ok(!serialized.includes('[C#m]'));
  });
});
