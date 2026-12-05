import {
  areWordsFuzzyEqual,
  cleanSearchTerm,
  computeFuzzySearchScore,
  doesArtistMatch,
  doesTitleMatch,
  canonicalizeMusicText,
  searchItunesArtwork,
  transliterateAzToAscii,
} from './itunes.ts';
import {
  INITIAL_ALBUMS,
  INITIAL_ARTISTS,
  INITIAL_SONGS,
} from '../src/db/seed-data.ts';

export interface LrclibRawTrack {
  id?: number;
  name?: string;
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
}

export interface SongLookupCandidate {
  id: string;
  title: string;
  artistName: string;
  albumTitle: string | null;
  releaseYear: number | null;
  genre: string | null;
  coverUrl: string | null;
  artistCoverUrl?: string | null;
  lyrics: string | null;
  source: 'lrclib+itunes' | 'lrclib' | 'itunes' | 'lyrics.ovh';
}

export interface SongLookupResponse {
  bestMatch: SongLookupCandidate | null;
  candidates: SongLookupCandidate[];
}

/**
 * Translates common English/Russian/Turkish/Azerbaijani section headers into standard Azerbaijani section brackets.
 */
function normalizeSectionTagLabel(rawTag: string): string | null {
  const cleaned = rawTag
    .replace(/^[\[\(\{]+|[\]\)\}]+$/g, '')
    .replace(/:$/, '')
    .trim();
  if (!cleaned) return null;

  if (/^(intro|introduction|int|giriş|giris|інтро|вступление)$/i.test(cleaned)) {
    return '[İntro]';
  }
  const verseMatch = cleaned.match(
    /^(?:verse|bənd|bend|kuplet|куплет|bölüm|bolum)\s*(\d+)?$/i
  );
  if (verseMatch) {
    return verseMatch[1] ? `[Bənd ${verseMatch[1]}]` : '[Bənd 1]';
  }
  if (
    /^(chorus|refrain|nəqərat|neqerat|nakarat|припев|soc|start_of_chorus)(?:\s*\d+)?$/i.test(
      cleaned
    )
  ) {
    return '[Nəqərat]';
  }
  if (/^(eoc|end_of_chorus)$/i.test(cleaned)) {
    return '';
  }
  if (/^(pre[-\s]?chorus|ön nəqərat|on neqerat|предприпев)$/i.test(cleaned)) {
    return '[Ön Nəqərat]';
  }
  if (/^(bridge|keçid|kecid|бридж|köprü)$/i.test(cleaned)) {
    return '[Keçid]';
  }
  if (/^(solo|guitar solo|instrumental|interlude|проигрыш|соло)$/i.test(cleaned)) {
    return '[Solo]';
  }
  if (/^(outro|ending|sonluq|son|кода|аутро)$/i.test(cleaned)) {
    return '[Outro]';
  }
  return null;
}

/**
 * Extracts stanzas from plainLyrics (preferred when it already has stanza breaks)
 * or falls back to syncedLyrics using timestamp gaps (>= 4.5s) to infer stanza breaks.
 */
function extractStanzasFromSyncedOrPlain(
  plainLyrics?: string | null,
  syncedLyrics?: string | null
): string {
  const cleanedPlain =
    plainLyrics && typeof plainLyrics === 'string'
      ? plainLyrics
          .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '')
          .replace(/\r\n/g, '\n')
          .replace(/\r/g, '\n')
          .split('\n')
          .map((line) => line.trimEnd())
          .join('\n')
          .replace(/\n{3,}/g, '\n\n')
          .trim()
      : '';

  // If plainLyrics already has blank-line stanza breaks, prefer it directly
  if (cleanedPlain && cleanedPlain.includes('\n\n')) {
    return cleanedPlain;
  }

  if (syncedLyrics && typeof syncedLyrics === 'string' && syncedLyrics.includes('[')) {
    const rawLines = syncedLyrics.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const outputLines: string[] = [];
    let prevTimeSec: number | null = null;

    for (const rawLine of rawLines) {
      const timeMatch = rawLine.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\](.*)$/);
      if (!timeMatch) {
        const plain = rawLine.trim();
        if (plain) outputLines.push(plain);
        continue;
      }
      const mins = Number(timeMatch[1]);
      const secs = Number(timeMatch[2]);
      const ms = timeMatch[3] ? Number(timeMatch[3].padEnd(3, '0')) / 1000 : 0;
      const currentSec = mins * 60 + secs + ms;
      const text = timeMatch[4].trim();

      if (!text) {
        if (outputLines.length > 0 && outputLines[outputLines.length - 1] !== '') {
          outputLines.push('');
        }
        prevTimeSec = currentSec;
        continue;
      }

      if (
        prevTimeSec !== null &&
        currentSec - prevTimeSec >= 4.5 &&
        outputLines.length > 0 &&
        outputLines[outputLines.length - 1] !== ''
      ) {
        outputLines.push('');
      }
      outputLines.push(text);
      prevTimeSec = currentSec;
    }

    const joined = outputLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
    if (joined) {
      return joined;
    }
  }

  return cleanedPlain;
}

function canonicalizeStanzaForComparison(stanzaLines: string[]): string {
  return stanzaLines
    .map((l) =>
      canonicalizeMusicText(
        l.replace(/\b(2x|x2|3x|x3|nəqərat|neqerat|chorus)\b/gi, '')
      )
    )
    .filter(Boolean)
    .join(' | ');
}

function areStanzasSimilar(sigA: string, sigB: string): boolean {
  if (!sigA || !sigB) return false;
  if (sigA === sigB) return true;
  const linesA = sigA.split(' | ').filter(Boolean);
  const linesB = sigB.split(' | ').filter(Boolean);
  if (linesA.length === 0 || linesB.length === 0) return false;

  // Stanzas of drastically different line lengths (e.g. a 2-line hook vs an 8-line verse) are not the same stanza
  if (Math.abs(linesA.length - linesB.length) > 2) {
    return false;
  }

  const matched = linesA.filter((la) =>
    linesB.some((lb) => la === lb || (la.length > 14 && lb.length > 14 && lb.includes(la)))
  );
  const minLines = Math.min(linesA.length, linesB.length);
  return matched.length >= Math.max(1, Math.ceil(minLines * 0.7));
}

/**
 * Strips LRC time-tags (e.g. [01:23.45]) from synced lyrics if plainLyrics is unavailable,
 * and normalizes line breaks.
 */
export function normalizeFetchedLyrics(rawLyrics: string | undefined | null): string {
  if (!rawLyrics || typeof rawLyrics !== 'string') return '';
  const withoutTimestamps = rawLyrics
    .replace(/\[\d{1,2}:\d{2}(?:\.\d{1,3})?\]/g, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const lines = withoutTimestamps
    .split('\n')
    .map((line) => line.trimEnd());

  return lines.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

/**
 * Structures song lyrics with Azerbaijani section labels ([İntro], [Bənd 1], [Nəqərat], [Bənd 2], [Outro]):
 * 1. Normalizes existing English/Russian/Turkish/Azerbaijani headers ([Chorus] -> [Nəqərat], [Verse] -> [Bənd 1], [Intro]/[Giriş] -> [İntro]).
 * 2. When stanzas lack section labels, automatically labels the opening verse [Bənd 1], repeating stanzas [Nəqərat], and subsequent verses [Bənd 2], [Bənd 3], while prepending [İntro].
 */
export function formatLyricsWithSections(
  plainLyrics?: string | null,
  syncedLyrics?: string | null
): string {
  const baseText = extractStanzasFromSyncedOrPlain(plainLyrics, syncedLyrics);
  if (!baseText) return '';

  // Step 1: Translate any existing section headers on their own lines
  const rawLines = baseText.split('\n');
  let hasExplicitSectionHeaders = false;
  let verseCounter = 1;

  const normalizedLines = rawLines.map((line) => {
    const trimmed = line.trim();
    if (!trimmed) return '';

    if (
      (/^\[[^\]]+\]$/.test(trimmed) ||
        /^\([^\)]+\)$/.test(trimmed) ||
        /^\{[^\}]+\}$/.test(trimmed) ||
        /^[A-Za-zƏəÖöÜüİıĞğŞşÇçА-Яа-яЁё\s\-]+\s*\d*:$/i.test(trimmed)) &&
      trimmed.length <= 32
    ) {
      const mapped = normalizeSectionTagLabel(trimmed);
      if (mapped !== null) {
        if (mapped) hasExplicitSectionHeaders = true;
        if (mapped === '[Bənd 1]' && !/\d/.test(trimmed)) {
          const tag = `[Bənd ${verseCounter}]`;
          verseCounter += 1;
          return tag;
        }
        return mapped;
      }
    }
    return trimmed;
  });

  const normalizedText = normalizedLines.join('\n').replace(/\n{3,}/g, '\n\n').trim();

  // If the lyrics already had explicit section headers, ensure [İntro] is at the top
  if (hasExplicitSectionHeaders) {
    if (!/^\[İntro\]/i.test(normalizedText)) {
      return `[İntro]\n\n${normalizedText}`;
    }
    return normalizedText;
  }

  // Step 2: Split into stanzas. If any stanza is very long (> 6 lines), split it into 4-line stanzas.
  const rawStanzas = normalizedText
    .split(/\n\s*\n/)
    .map((block) =>
      block
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
    )
    .filter((block) => block.length > 0);

  const stanzas: string[][] = [];
  for (const block of rawStanzas) {
    if (block.length > 6 && rawStanzas.length <= 2) {
      for (let i = 0; i < block.length; i += 4) {
        stanzas.push(block.slice(i, i + 4));
      }
    } else {
      stanzas.push(block);
    }
  }

  if (stanzas.length === 0) return '';

  // Step 3: Identify repeating stanzas as [Nəqərat]
  const signatures = stanzas.map((st) => canonicalizeStanzaForComparison(st));
  const repeatCounts = signatures.map((sig, idx) => {
    if (!sig) return 1;
    let count = 0;
    for (let j = 0; j < signatures.length; j += 1) {
      if (areStanzasSimilar(sig, signatures[j])) {
        count += 1;
      }
    }
    const hasRepeatMarker = stanzas[idx].some((l) => /\b(2x|x2|nəqərat|neqerat)\b/i.test(l));
    return hasRepeatMarker ? Math.max(count, 2) : count;
  });

  // Find the primary chorus signature (preferring index >= 1 with highest repeat count)
  let maxRepeat = 0;
  for (let i = 1; i < repeatCounts.length; i += 1) {
    if (repeatCounts[i] > maxRepeat) {
      maxRepeat = repeatCounts[i];
    }
  }
  const hasRepeatingChorusAfterFirst = maxRepeat >= 2;

  const sectionsOut: string[] = ['[İntro]'];
  let bandNumber = 1;
  let prevWasChorus = false;

  stanzas.forEach((stanza, index) => {
    let isChorus = false;

    if (index === 0 && stanzas.length >= 2) {
      // First stanza in multi-stanza songs is [Bənd 1]
      isChorus = false;
    } else if (hasRepeatingChorusAfterFirst) {
      isChorus = repeatCounts[index] >= 2 && !prevWasChorus;
    } else if (stanzas.length >= 2 && index === 1) {
      // Fallback when stanzas don't repeat verbatim: second stanza is [Nəqərat]
      isChorus = true;
    }

    prevWasChorus = isChorus;
    const header = isChorus ? '[Nəqərat]' : `[Bənd ${bandNumber++}]`;
    sectionsOut.push(`${header}\n${stanza.join('\n')}`);
  });

  return sectionsOut.join('\n\n').trim();
}

/**
 * Ranks LRCLIB tracks against target title and artist.
 */
export function rankLrclibTracks(
  tracks: LrclibRawTrack[],
  target: { title?: string; artist?: string; q?: string }
): LrclibRawTrack[] {
  if (!Array.isArray(tracks) || tracks.length === 0) return [];

  const targetTitle = canonicalizeMusicText(target.title);
  const targetArtist = canonicalizeMusicText(target.artist);
  const targetQuery = canonicalizeMusicText(target.q);

  const scored = tracks
    .filter((t) => Boolean(t.plainLyrics?.trim() || t.syncedLyrics?.trim()))
    .map((track, idx) => {
      const trackTitle = canonicalizeMusicText(track.trackName || track.name);
      const trackArtist = canonicalizeMusicText(track.artistName);
      const combinedTrack = `${trackArtist} ${trackTitle}`.trim();

      let score = 0;
      const titleMatches = doesTitleMatch(track.trackName || track.name, target.title);
      const artistMatches = doesArtistMatch(track.artistName, target.artist);

      if (targetTitle && trackTitle) {
        if (trackTitle === targetTitle) score += 50;
        else if (titleMatches) score += 25;
        else score -= 25;
      }
      if (targetArtist && trackArtist) {
        if (trackArtist === targetArtist) score += 55;
        else if (artistMatches) score += 35;
        else score -= 40;
      }
      if (targetQuery && !targetTitle && !targetArtist) {
        const qTokens = targetQuery.split(' ').filter((w) => w.length >= 2);
        const trackTokens = combinedTrack.split(' ').filter(Boolean);
        const matchedTokens = qTokens.filter((w) =>
          trackTokens.some((tt) => tt === w || areWordsFuzzyEqual(w, tt))
        );
        score += matchedTokens.length * 20;
        if (trackTitle === targetQuery || combinedTrack === targetQuery) {
          score += 45;
        }
      }
      if (track.plainLyrics && track.plainLyrics.trim().length > 60) {
        score += 10;
      }

      return { track, score, titleMatches, artistMatches, idx };
    });

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });

  return scored.map((s) => s.track);
}

async function fetchLrclibTracks(params: {
  title?: string;
  artist?: string;
  q?: string;
}): Promise<LrclibRawTrack[]> {
  const cleanTitle = cleanSearchTerm(params.title);
  const cleanArtist = cleanSearchTerm(params.artist);
  const cleanQ = cleanSearchTerm(params.q);
  if (!cleanTitle && !cleanArtist && !cleanQ) return [];

  const queries: URL[] = [];

  if (cleanTitle && cleanArtist) {
    const specificUrl = new URL('https://lrclib.net/api/search');
    specificUrl.searchParams.set('track_name', cleanTitle);
    specificUrl.searchParams.set('artist_name', cleanArtist);
    queries.push(specificUrl);
  }

  const combinedQ =
    cleanQ || [cleanArtist, cleanTitle].filter(Boolean).join(' ').trim();
  if (combinedQ) {
    const qUrl = new URL('https://lrclib.net/api/search');
    qUrl.searchParams.set('q', combinedQ);
    queries.push(qUrl);

    const schwaQ = combinedQ.replace(/ə/g, 'e').replace(/Ə/g, 'E');
    if (schwaQ !== combinedQ) {
      const schwaUrl = new URL('https://lrclib.net/api/search');
      schwaUrl.searchParams.set('q', schwaQ);
      queries.push(schwaUrl);
    }

    const asciiQ = transliterateAzToAscii(combinedQ);
    if (asciiQ !== combinedQ && asciiQ !== schwaQ) {
      const asciiUrl = new URL('https://lrclib.net/api/search');
      asciiUrl.searchParams.set('q', asciiQ);
      queries.push(asciiUrl);
    }
  }

  if (cleanTitle && !cleanArtist && !cleanQ) {
    const titleOnlyUrl = new URL('https://lrclib.net/api/search');
    titleOnlyUrl.searchParams.set('q', cleanTitle);
    queries.push(titleOnlyUrl);
  }

  const mergedTracks: LrclibRawTrack[] = [];
  const seenKeys = new Set<string>();

  for (const url of queries) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4500);
      const res = await fetch(url.toString(), {
        headers: {
          Accept: 'application/json',
          'User-Agent': 'Akkordum/1.0 (https://akkordum.com)',
        },
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) continue;
      const data = (await res.json()) as LrclibRawTrack[];
      const ranked = rankLrclibTracks(data, params).filter((t) => {
        if (cleanArtist && !doesArtistMatch(t.artistName, cleanArtist)) return false;
        if (cleanTitle && !doesTitleMatch(t.trackName || t.name, cleanTitle)) return false;
        return true;
      });
      for (const track of ranked) {
        const key = `${canonicalizeMusicText(track.artistName)}::${canonicalizeMusicText(
          track.trackName || track.name
        )}`;
        if (!seenKeys.has(key)) {
          seenKeys.add(key);
          mergedTracks.push(track);
        }
      }
      if (mergedTracks.length >= 6) {
        break;
      }
    } catch {
      // Try next query candidate
    }
  }

  return rankLrclibTracks(mergedTracks, params).slice(0, 12);
}

async function fetchLyricsOvhFallback(
  artist?: string,
  title?: string
): Promise<string | null> {
  const cleanTitle = cleanSearchTerm(title);
  const cleanArtist = cleanSearchTerm(artist);
  if (!cleanTitle || !cleanArtist) return null;

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.lyrics.ovh/v1/${encodeURIComponent(cleanArtist)}/${encodeURIComponent(cleanTitle)}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    const data = (await res.json()) as { lyrics?: string };
    const formatted = formatLyricsWithSections(data.lyrics, null);
    return formatted || null;
  } catch {
    return null;
  }
}

/**
 * Matches local Azerbaijani repertoire songs (`INITIAL_SONGS`) against the query
 * using diacritic-insensitive, word-order-independent, and typo-tolerant fuzzy scoring.
 */
export function matchLocalRepertoireCandidates(params: {
  title?: string;
  artist?: string;
  q?: string;
}): SongLookupCandidate[] {
  const combinedQuery =
    params.q?.trim() || [params.artist, params.title].filter(Boolean).join(' ').trim();
  if (!combinedQuery) return [];

  const normQuery = canonicalizeMusicText(combinedQuery);
  const queryTokens = normQuery.split(' ').filter(Boolean);
  const scored: { candidate: SongLookupCandidate; score: number }[] = [];

  INITIAL_SONGS.forEach((song, idx) => {
    const artistObj = INITIAL_ARTISTS.find((a) => a.slug === song.artistSlug);
    const albumObj = INITIAL_ALBUMS.find(
      (al) => al.artistSlug === song.artistSlug && al.title === song.albumTitle
    );
    const artistName = artistObj?.name || '';

    const hasExplicitTitle = Boolean(params.title && cleanSearchTerm(params.title));
    const hasExplicitArtist = Boolean(params.artist && cleanSearchTerm(params.artist));

    if (hasExplicitTitle && !doesTitleMatch(song.title, params.title)) {
      return;
    }
    if (hasExplicitArtist && !doesArtistMatch(artistName, params.artist)) {
      return;
    }

    const metaScore = computeFuzzySearchScore(combinedQuery, {
      title: song.title,
      artistName,
      albumTitle: song.albumTitle,
    });

    // Guard against short single-token 1-edit false positives (e.g. "Miro" falsely matching "Miri")
    if (!hasExplicitTitle && !hasExplicitArtist && queryTokens.length === 1 && queryTokens[0].length <= 4) {
      const token = queryTokens[0];
      const titleNorm = canonicalizeMusicText(song.title);
      const artistNorm = canonicalizeMusicText(artistName);
      const directStart =
        titleNorm.split(' ').some((w) => w === token || w.startsWith(token)) ||
        artistNorm.split(' ').some((w) => w === token || w.startsWith(token));
      if (!directStart) return;
    }

    const explicitMatch =
      (hasExplicitTitle && doesTitleMatch(song.title, params.title)) ||
      (hasExplicitArtist && !hasExplicitTitle && doesArtistMatch(artistName, params.artist));

    if (metaScore <= 0 && !explicitMatch) return;

    const structuredLyrics = formatLyricsWithSections(song.chordProContent, null);

    scored.push({
      score: Math.max(metaScore, explicitMatch ? 40 : 0),
      candidate: {
        id: `repertoire-${song.slug}-${idx}`,
        title: song.title,
        artistName,
        albumTitle: song.albumTitle || null,
        releaseYear: albumObj?.releaseYear ?? null,
        genre: artistObj?.genre ?? null,
        coverUrl: song.coverUrl || albumObj?.coverUrl || artistObj?.coverUrl || null,
        artistCoverUrl: artistObj?.coverUrl || song.coverUrl || null,
        lyrics: structuredLyrics,
        source: 'lrclib+itunes',
      },
    });
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.candidate);
}

/**
 * Sorts lookup candidates primarily by query relevance (artist/title match + fuzzy score),
 * with modest bonuses for having lyrics, cover artwork, and album metadata.
 */
export function sortLookupCandidatesByRelevance(
  candidates: SongLookupCandidate[],
  target: { q?: string; artist?: string; title?: string }
): SongLookupCandidate[] {
  const effectiveQuery =
    target.q?.trim() || [target.artist, target.title].filter(Boolean).join(' ').trim();
  const targetArtistNorm = canonicalizeMusicText(target.artist);
  const targetTitleNorm = canonicalizeMusicText(target.title);

  const scored = candidates.map((c, idx) => {
    let relevance = 0;

    if (effectiveQuery) {
      relevance += computeFuzzySearchScore(effectiveQuery, {
        title: c.title,
        artistName: c.artistName,
        albumTitle: c.albumTitle,
      });
    }

    if (target.artist) {
      if (doesArtistMatch(c.artistName, target.artist)) {
        relevance += 70;
        if (canonicalizeMusicText(c.artistName) === targetArtistNorm) {
          relevance += 25;
        }
      } else {
        relevance -= 35;
      }
    }

    if (target.title) {
      if (doesTitleMatch(c.title, target.title)) {
        relevance += 75;
        if (canonicalizeMusicText(c.title) === targetTitleNorm) {
          relevance += 30;
        }
      } else {
        relevance -= 30;
      }
    }

    const metadataBonus =
      (c.lyrics ? 15 : 0) + (c.coverUrl ? 8 : 0) + (c.albumTitle ? 4 : 0);

    return { candidate: c, totalScore: relevance + metadataBonus, idx };
  });

  scored.sort((a, b) => {
    if (b.totalScore !== a.totalScore) return b.totalScore - a.totalScore;
    return a.idx - b.idx;
  });

  return scored.map((s) => s.candidate);
}

/**
 * Looks up a song's lyrics (structured with [İntro], [Bənd 1], [Nəqərat]), album title,
 * release year, genre, and cover artwork by combining local Azerbaijani repertoire,
 * iTunes Search API, Deezer API, and LRCLIB / Lyrics.ovh APIs.
 */
export async function lookupSongLyricsAndAlbum(params: {
  title?: string;
  artist?: string;
  album?: string;
  q?: string;
}): Promise<SongLookupResponse> {
  const unifiedQuery = params.q?.trim() || undefined;

  // Check if unifiedQuery contains a dash ("Artist - Song") or matches a known artist prefix
  let inferredArtist = params.artist?.trim();
  let inferredTitle = params.title?.trim();

  if (unifiedQuery && !inferredArtist && !inferredTitle) {
    if (unifiedQuery.includes(' - ')) {
      const [left, ...rest] = unifiedQuery.split(' - ');
      inferredArtist = left.trim();
      inferredTitle = rest.join(' - ').trim();
    } else {
      for (const knownArtist of INITIAL_ARTISTS) {
        const normQ = canonicalizeMusicText(unifiedQuery);
        const normArt = canonicalizeMusicText(knownArtist.name);
        if (normQ.startsWith(normArt) && normQ.length > normArt.length + 1) {
          inferredArtist = knownArtist.name;
          const remaining = unifiedQuery
            .slice(knownArtist.name.length)
            .replace(/^[\s\-–—]+/, '')
            .trim();
          if (remaining) {
            inferredTitle = remaining;
          }
          break;
        }
      }
    }
  }

  const localCandidates = matchLocalRepertoireCandidates({
    q: unifiedQuery,
    artist: inferredArtist,
    title: inferredTitle,
  });

  const [itunesData, lrclibTracks] = await Promise.all([
    searchItunesArtwork({
      term: unifiedQuery,
      title: inferredTitle,
      artist: inferredArtist,
      album: params.album,
      entity: 'song',
      limit: 12,
    }),
    fetchLrclibTracks({
      q: unifiedQuery,
      title: inferredTitle,
      artist: inferredArtist,
    }),
  ]);

  let fallbackLyrics: string | null = null;
  if (lrclibTracks.length === 0) {
    const fallbackArtist = inferredArtist || itunesData.bestMatch?.artistName;
    const fallbackTitle = inferredTitle || itunesData.bestMatch?.title;
    if (fallbackArtist && fallbackTitle) {
      const targetedLrc = await fetchLrclibTracks({
        artist: fallbackArtist,
        title: fallbackTitle,
      });
      if (targetedLrc.length > 0) {
        lrclibTracks.push(...targetedLrc);
      } else {
        fallbackLyrics = await fetchLyricsOvhFallback(fallbackArtist, fallbackTitle);
      }
    }
  }

  const candidates: SongLookupCandidate[] = [...localCandidates];
  const topLrclib = lrclibTracks[0] ?? null;

  // Build primary merged candidates from verified iTunes/Deezer + LRCLIB
  if (itunesData.results.length > 0) {
    itunesData.results.forEach((item, index) => {
      const matchingLrc =
        lrclibTracks.find(
          (t) =>
            doesTitleMatch(t.trackName || t.name, item.title) &&
            doesArtistMatch(t.artistName, item.artistName)
        ) ||
        (index === 0 &&
        topLrclib &&
        doesArtistMatch(topLrclib.artistName, item.artistName) &&
        doesTitleMatch(topLrclib.trackName || topLrclib.name, item.title)
          ? topLrclib
          : null);

      const lyrics = matchingLrc
        ? formatLyricsWithSections(matchingLrc.plainLyrics, matchingLrc.syncedLyrics)
        : index === 0 && fallbackLyrics
        ? fallbackLyrics
        : null;

      const albumTitle =
        item.albumTitle?.trim() ||
        (matchingLrc?.albumName ? matchingLrc.albumName.trim() : null) ||
        null;

      const candidateTitle = item.title || inferredTitle || '';
      const candidateArtist = item.artistName || inferredArtist || '';

      const alreadyInLocal = candidates.some(
        (c) =>
          doesTitleMatch(c.title, candidateTitle) &&
          doesArtistMatch(c.artistName, candidateArtist)
      );
      if (alreadyInLocal) return;

      candidates.push({
        id: `itunes-${item.id}-${index}`,
        title: candidateTitle,
        artistName: candidateArtist,
        albumTitle,
        releaseYear: item.releaseYear,
        genre: item.genre,
        coverUrl: item.artworkUrl || null,
        artistCoverUrl: item.artistArtworkUrl || item.artworkUrl || null,
        lyrics: lyrics || null,
        source: lyrics ? 'lrclib+itunes' : 'itunes',
      });
    });
  }

  // Also include verified LRCLIB tracks that weren't already represented
  for (let idx = 0; idx < lrclibTracks.length; idx += 1) {
    const lrc = lrclibTracks[idx];
    const lrcLyrics = formatLyricsWithSections(lrc.plainLyrics, lrc.syncedLyrics);
    if (!lrcLyrics) continue;
    const alreadyExists = candidates.some(
      (c) =>
        doesTitleMatch(c.title, lrc.trackName || lrc.name) &&
        doesArtistMatch(c.artistName, lrc.artistName) &&
        Boolean(c.lyrics)
    );
    if (!alreadyExists) {
      let matchedArtItem = itunesData.results.find(
        (it) =>
          doesArtistMatch(it.artistName, lrc.artistName) &&
          doesTitleMatch(it.title, lrc.trackName || lrc.name)
      );
      if (!matchedArtItem) {
        matchedArtItem = itunesData.results.find((it) =>
          doesArtistMatch(it.artistName, lrc.artistName)
        );
      }
      candidates.push({
        id: `lrclib-${lrc.id || idx}`,
        title: lrc.trackName || lrc.name || inferredTitle || '',
        artistName: lrc.artistName || inferredArtist || '',
        albumTitle: lrc.albumName?.trim() || matchedArtItem?.albumTitle || null,
        releaseYear: matchedArtItem?.releaseYear ?? null,
        genre: matchedArtItem?.genre ?? null,
        coverUrl: matchedArtItem?.artworkUrl ?? null,
        artistCoverUrl:
          matchedArtItem?.artistArtworkUrl ?? matchedArtItem?.artworkUrl ?? null,
        lyrics: lrcLyrics,
        source: matchedArtItem ? 'lrclib+itunes' : 'lrclib',
      });
    }
  }

  // Sort candidates primarily by query relevance before targeted cover backfill
  let rankedCandidates = sortLookupCandidatesByRelevance(candidates, {
    q: unifiedQuery,
    artist: inferredArtist,
    title: inferredTitle,
  });

  // Backfill missing cover artwork for top 3 LRCLIB-only candidates in parallel
  const candidatesNeedingCovers = rankedCandidates
    .slice(0, 6)
    .filter((c) => !c.coverUrl && c.title && c.artistName)
    .slice(0, 3);

  if (candidatesNeedingCovers.length > 0) {
    const coverBackfills = await Promise.all(
      candidatesNeedingCovers.map(async (c) => {
        try {
          const art = await searchItunesArtwork({
            artist: c.artistName,
            title: c.title,
            album: c.albumTitle || undefined,
            entity: 'song',
            limit: 4,
          });
          return { id: c.id, match: art.bestMatch };
        } catch {
          return { id: c.id, match: null };
        }
      })
    );

    const coverById = new Map(coverBackfills.map((entry) => [entry.id, entry.match]));
    rankedCandidates = rankedCandidates.map((c) => {
      const match = coverById.get(c.id);
      if (!match?.artworkUrl) return c;
      return {
        ...c,
        coverUrl: match.artworkUrl,
        artistCoverUrl: c.artistCoverUrl || match.artistArtworkUrl || match.artworkUrl,
        albumTitle: c.albumTitle || match.albumTitle || null,
        releaseYear: c.releaseYear ?? match.releaseYear,
        genre: c.genre || match.genre,
        source: c.lyrics ? 'lrclib+itunes' : c.source,
      };
    });

    rankedCandidates = sortLookupCandidatesByRelevance(rankedCandidates, {
      q: unifiedQuery,
      artist: inferredArtist,
      title: inferredTitle,
    });
  }

  return {
    bestMatch: rankedCandidates[0] ?? null,
    candidates: rankedCandidates.slice(0, 12),
  };
}
