import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeFetchedLyrics,
  formatLyricsWithSections,
  rankLrclibTracks,
  matchLocalRepertoireCandidates,
  sortLookupCandidatesByRelevance,
  type LrclibRawTrack,
  type SongLookupCandidate,
} from './song-lookup.ts';

describe('song-lookup pure logic', () => {
  it('normalizeFetchedLyrics strips synced LRC timestamps and normalizes spacing', () => {
    const raw = `[00:12.45]Gözlərim yollarda\r\n[00:16.10]Sənin nəfəsinlə\r\n\r\n\r\n[00:22.00]Qayıt gəl`;
    const normalized = normalizeFetchedLyrics(raw);
    assert.equal(
      normalized,
      'Gözlərim yollarda\nSənin nəfəsinlə\n\nQayıt gəl'
    );
  });

  it('formatLyricsWithSections adds [İntro], [Bənd], and detects repeating stanzas as [Nəqərat]', () => {
    const rawPlain = `Gözlərim yollarda qalıb bu axşam,
Sənin nəfəsinlə isinir otaq.

Qayıt gəl ömrümə bahar kimi,
Sil qəlbimdən bütün kədəri, yar.

Payız küləkləri pəncərəmi döyür,
Sənsiz keçən günlər qəlbimi üzür.

Qayıt gəl ömrümə bahar kimi,
Sil qəlbimdən bütün kədəri, yar.`;

    const structured = formatLyricsWithSections(rawPlain);
    assert.ok(structured.startsWith('[İntro]'));
    assert.ok(structured.includes('[Bənd 1]'));
    assert.ok(structured.includes('[Nəqərat]'));
    assert.ok(structured.includes('[Bənd 2]'));
  });

  it('formatLyricsWithSections translates English section tags into Azerbaijani', () => {
    const rawWithEnglishTags = `[Intro]
[Verse 1]
Birinci bəndin sözləri
[Chorus]
Nəqərat sözləri burada`;

    const structured = formatLyricsWithSections(rawWithEnglishTags);
    assert.ok(structured.includes('[İntro]'));
    assert.ok(structured.includes('[Bənd 1]'));
    assert.ok(structured.includes('[Nəqərat]'));
  });

  it('rankLrclibTracks prioritizes exact artist and title match with lyrics', () => {
    const tracks: LrclibRawTrack[] = [
      {
        id: 1,
        trackName: 'Başqa Mahnı',
        artistName: 'Başqa İfaçı',
        plainLyrics: 'Qısa sözlər',
      },
      {
        id: 2,
        trackName: 'Sən Gəlməz Oldun',
        artistName: 'Alim Qasımov',
        albumName: 'Muğam Dünyası',
        plainLyrics:
          'Ay ellər, yarım gəlmədi, gözlərim yollarda qaldı bu axşam yenə sənsizəm...',
      },
    ];

    const ranked = rankLrclibTracks(tracks, {
      title: 'Sən Gəlməz Oldun',
      artist: 'Alim Qasımov',
    });

    assert.equal(ranked.length, 2);
    assert.equal(ranked[0]?.id, 2);
    assert.equal(ranked[0]?.albumName, 'Muğam Dünyası');
  });

  it('matchLocalRepertoireCandidates does not hijack different songs by the same artist or 4-letter typos', () => {
    // Searching "Miri Yusif - Səndən Olmaz" must NOT return "Bağışla"
    const wrongSong = matchLocalRepertoireCandidates({
      artist: 'Miri Yusif',
      title: 'Səndən Olmaz',
    });
    assert.equal(wrongSong.length, 0);

    // Searching "Miro" must NOT return "Miri Yusif - Bağışla"
    const miroResults = matchLocalRepertoireCandidates({ q: 'Miro' });
    assert.equal(miroResults.length, 0);

    // Exact/diacritic-free local song match still works
    const exactMatch = matchLocalRepertoireCandidates({ q: 'Miri Yusif Bagisla' });
    assert.equal(exactMatch.length, 1);
    assert.equal(exactMatch[0]?.title, 'Bağışla');
  });

  it('sortLookupCandidatesByRelevance keeps exact artist/title match above unrelated LRCLIB tracks', () => {
    const candidates: SongLookupCandidate[] = [
      {
        id: 'unrelated',
        title: 'Roya',
        artistName: 'Amir Khalvat',
        albumTitle: 'Random Album',
        releaseYear: 2022,
        genre: 'Hip-Hop',
        coverUrl: 'https://example.com/a.jpg',
        lyrics: '[İntro]\nSome unrelated lyrics',
        source: 'lrclib+itunes',
      },
      {
        id: 'exact',
        title: 'Bahar',
        artistName: 'Röya',
        albumTitle: 'Səninəm',
        releaseYear: 2018,
        genre: 'Pop',
        coverUrl: 'https://example.com/b.jpg',
        lyrics: null,
        source: 'itunes',
      },
    ];

    const sorted = sortLookupCandidatesByRelevance(candidates, { q: 'Röya Bahar' });
    assert.equal(sorted[0]?.id, 'exact');
  });
});
