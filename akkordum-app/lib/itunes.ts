export interface ItunesRawItem {
  wrapperType?: string;
  kind?: string;
  artistId?: number;
  collectionId?: number;
  trackId?: number;
  artistName?: string;
  collectionName?: string;
  trackName?: string;
  artworkUrl60?: string;
  artworkUrl100?: string;
  releaseDate?: string;
  primaryGenreName?: string;
  previewUrl?: string;
}

export interface ItunesArtworkResult {
  id: string;
  title: string;
  artistName: string;
  albumTitle: string;
  artworkUrl: string;
  artistArtworkUrl?: string | null;
  releaseYear: number | null;
  genre: string | null;
  previewUrl: string | null;
}

/**
 * Upgrades an iTunes / Apple Music artwork URL (e.g. 100x100bb.jpg) to high resolution (e.g. 600x600bb.jpg).
 */
export function upgradeItunesArtworkUrl(
  rawUrl: string | undefined | null,
  dimension = 600
): string {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim().replace(/^http:\/\//i, 'https://');
  if (!trimmed) return '';
  const sizeToken = `${dimension}x${dimension}bb`;
  return trimmed.replace(/\/\d+x\d+(bb|sr|cc)?\.(jpg|png|webp)/i, `/${sizeToken}.$2`);
}

/**
 * Strips parenthetical descriptors like "(Akustik)" or "(Gitara Aranjimanı)" for cleaner search queries.
 */
export function cleanSearchTerm(input: string | undefined | null): string {
  if (!input) return '';
  return input
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\bQrupu\b/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function transliterateAzToAscii(str: string): string {
  return str
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ə/g, 'e')
    .replace(/Ə/g, 'E')
    .replace(/ı/g, 'i')
    .replace(/I/g, 'I')
    .replace(/İ/g, 'I')
    .replace(/ö/g, 'o')
    .replace(/Ö/g, 'O')
    .replace(/ü/g, 'u')
    .replace(/Ü/g, 'U')
    .replace(/ğ/g, 'g')
    .replace(/Ğ/g, 'G')
    .replace(/ş/g, 's')
    .replace(/Ş/g, 'S')
    .replace(/ç/g, 'c')
    .replace(/Ç/g, 'C');
}

/**
 * Normalizes Azerbaijani, Turkish, and Latin search text so diacritic variants
 * (e.g. "xəzərin sahilində" <-> "xezerin sahilinde", "ş/sh" <-> "s", "ç/ch" <-> "c", "ğ/gh" <-> "g")
 * map to a unified canonical form.
 */
export function normalizeAzSearchText(str: string | undefined | null): string {
  if (!str) return '';
  return transliterateAzToAscii(str)
    .toLowerCase()
    .replace(/sh/g, 's')
    .replace(/ch/g, 'c')
    .replace(/gh/g, 'g')
    .replace(/kh/g, 'x')
    .replace(/zh/g, 'j')
    .replace(/rashid/g, 'resid')
    .replace(/beibutov|beybutov/g, 'behbudov')
    .replace(/magomayev|magomaev/g, 'maqomayev')
    .replace(/muslim/g, 'muslum')
    .replace(/gasimov|kasimov/g, 'qasimov')
    .replace(/kara\b/g, 'qara')
    .replace(/dervish/g, 'dervis')
    .replace(/eyub/g, 'eyyub')
    .replace(/yagubov|jakubov/g, 'yaqubov')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes phonetic spelling differences across Azerbaijani, English, Turkish, and Russian transliterations
 * (e.g., Behbudov <-> Beibutov, Maqomayev <-> Magomayev, Qasimov <-> Gasimov, Dervis <-> Dervish).
 */
export function canonicalizeMusicText(str: string | undefined | null): string {
  if (!str) return '';
  return normalizeAzSearchText(cleanSearchTerm(str));
}

function collapseRepeatedChars(word: string): string {
  return word.replace(/([a-z])\1+/g, '$1').replace(/q/g, 'g');
}

/**
 * Computes Optimal String Alignment (Damerau-Levenshtein) edit distance between two strings,
 * counting insertions, deletions, substitutions, and adjacent transpositions as 1 edit.
 */
export function computeEditDistance(a: string, b: string): number {
  if (a === b) return 0;
  const lenA = a.length;
  const lenB = b.length;
  if (lenA === 0) return lenB;
  if (lenB === 0) return lenA;
  if (Math.abs(lenA - lenB) > 4) return Math.abs(lenA - lenB);

  const dp: number[][] = Array.from({ length: lenA + 1 }, () =>
    new Array<number>(lenB + 1).fill(0)
  );
  for (let i = 0; i <= lenA; i += 1) dp[i][0] = i;
  for (let j = 0; j <= lenB; j += 1) dp[0][j] = j;

  for (let i = 1; i <= lenA; i += 1) {
    for (let j = 1; j <= lenB; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
      if (
        i > 1 &&
        j > 1 &&
        a[i - 1] === b[j - 2] &&
        a[i - 2] === b[j - 1]
      ) {
        dp[i][j] = Math.min(dp[i][j], dp[i - 2][j - 2] + 1);
      }
    }
  }
  return dp[lenA][lenB];
}

/**
 * Checks whether a query word matches a target word with prefix, phonetic, and typo tolerance.
 */
export function areWordsFuzzyEqual(queryWord: string, targetWord: string): boolean {
  if (!queryWord || !targetWord) return false;
  if (queryWord === targetWord) return true;

  // Prefix match (e.g. "xezer" -> "xezerin", "sahil" -> "sahilinde")
  if (queryWord.length >= 2 && targetWord.startsWith(queryWord)) return true;
  if (targetWord.length >= 4 && queryWord.startsWith(targetWord)) return true;

function collapsePhoneticAzTr(word: string): string {
  return word
    .replace(/([a-z])\1+/g, '$1')
    .replace(/[qg]/g, 'k')
    .replace(/x/g, 'h');
}

  const colQ = collapseRepeatedChars(queryWord);
  const colT = collapseRepeatedChars(targetWord);
  if (colQ === colT) return true;
  if (colQ.length >= 3 && colT.startsWith(colQ)) return true;

  // Cross-language Azerbaijani/Turkish phonetic match (e.g. "ayriliq" <-> "ayrilik", "xezer" <-> "hezer")
  if (queryWord.length >= 4 && targetWord.length >= 4) {
    if (collapsePhoneticAzTr(queryWord) === collapsePhoneticAzTr(targetWord)) {
      return true;
    }
  }

  const minLen = Math.min(queryWord.length, targetWord.length);
  const maxLen = Math.max(queryWord.length, targetWord.length);
  if (minLen < 4 || maxLen - minLen > 2) return false;

  const maxAllowedEdits = maxLen >= 7 ? 2 : 1;
  const dist = computeEditDistance(queryWord, targetWord);
  if (dist <= maxAllowedEdits) return true;

  // Also check fuzzy prefix for longer conjugated Azerbaijani words (e.g., "xezern" vs "xezerin")
  if (targetWord.length > queryWord.length && queryWord.length >= 4) {
    const targetPrefix = targetWord.slice(0, queryWord.length + 1);
    if (computeEditDistance(queryWord, targetPrefix) <= 1) return true;
  }

  return false;
}

/**
 * Strips inline ChordPro chords (e.g. [Am], [Dm7]) and section directives ({soc}, [Bənd 1])
 * so lyric phrases like "[Am]Xəzərin [Dm]sahilində" become "Xəzərin sahilində" for search.
 */
export function stripChordProForSearch(chordPro: string | undefined | null): string {
  if (!chordPro) return '';
  return chordPro
    .replace(/\{[^}]*\}/g, ' ')
    .replace(/\[[^\]]*\]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Computes a relevance score (0 = no match, > 0 = match) for a search query against a song's
 * title, artistName, albumTitle, and lyrics, supporting:
 * - Azerbaijani/Latin diacritic equivalence ("xezerin sahilinde" == "Xəzərin Sahilində")
 * - Word-order independence ("sahilinde xezerin", "yuxu xezerin")
 * - Typo tolerance ("xezern sahilnde", "yagmr", "bagishla")
 */
export function computeFuzzySearchScore(
  queryRaw: string | undefined | null,
  item: {
    title: string;
    artistName?: string | null;
    albumTitle?: string | null;
    lyrics?: string | null;
  }
): number {
  const qNorm = normalizeAzSearchText(queryRaw);
  if (!qNorm) return 1;

  const titleNorm = normalizeAzSearchText(item.title);
  const artistNorm = normalizeAzSearchText(item.artistName);
  const albumNorm = normalizeAzSearchText(item.albumTitle);
  const metaCombined = [titleNorm, artistNorm, albumNorm].filter(Boolean).join(' ');

  let score = 0;

  // 1. Direct normalized phrase matches
  if (titleNorm === qNorm) score += 160;
  else if (titleNorm.startsWith(qNorm)) score += 130;
  else if (titleNorm.includes(qNorm)) score += 110;

  if (artistNorm === qNorm) score += 140;
  else if (artistNorm.includes(qNorm)) score += 95;

  if (albumNorm && albumNorm.includes(qNorm)) score += 75;
  if (score > 0) return score;

  if (metaCombined.includes(qNorm)) {
    return 90;
  }

  // 2. Tokenized word-order-independent & typo-tolerant matching across title + artist + album
  const qTokens = qNorm.split(' ').filter(Boolean);
  const titleTokens = titleNorm.split(' ').filter(Boolean);
  const artistTokens = artistNorm.split(' ').filter(Boolean);
  const albumTokens = albumNorm.split(' ').filter(Boolean);
  const allMetaTokens = [...titleTokens, ...artistTokens, ...albumTokens];

  if (qTokens.length > 0 && allMetaTokens.length > 0) {
    let matchedCount = 0;
    let tokenScore = 0;

    for (const qt of qTokens) {
      if (titleTokens.some((tt) => tt === qt || tt.startsWith(qt))) {
        matchedCount += 1;
        tokenScore += 35;
      } else if (artistTokens.some((at) => at === qt || at.startsWith(qt))) {
        matchedCount += 1;
        tokenScore += 30;
      } else if (albumTokens.some((alt) => alt === qt || alt.startsWith(qt))) {
        matchedCount += 1;
        tokenScore += 20;
      } else if (titleTokens.some((tt) => areWordsFuzzyEqual(qt, tt))) {
        matchedCount += 1;
        tokenScore += 22;
      } else if (artistTokens.some((at) => areWordsFuzzyEqual(qt, at))) {
        matchedCount += 1;
        tokenScore += 18;
      } else if (albumTokens.some((alt) => areWordsFuzzyEqual(qt, alt))) {
        matchedCount += 1;
        tokenScore += 12;
      }
    }

    if (matchedCount === qTokens.length) {
      return tokenScore;
    }
  }

  // 3. Lyric content match (with ChordPro brackets stripped)
  if (item.lyrics) {
    const cleanLyricsNorm = normalizeAzSearchText(stripChordProForSearch(item.lyrics));
    if (cleanLyricsNorm.includes(qNorm)) {
      return 45;
    }
    if (qTokens.length >= 2) {
      const lyricTokens = cleanLyricsNorm.split(' ').filter(Boolean);
      const allInLyrics = qTokens.every((qt) =>
        lyricTokens.some((lt) => lt === qt || areWordsFuzzyEqual(qt, lt))
      );
      if (allInLyrics) {
        return 25;
      }
    }
  }

  return 0;
}

/**
 * Checks whether an API result's artist name genuinely matches the requested artist name.
 */
export function doesArtistMatch(
  itemArtistRaw: string | undefined | null,
  targetArtistRaw: string | undefined | null
): boolean {
  const itemNorm = canonicalizeMusicText(itemArtistRaw);
  const targetNorm = canonicalizeMusicText(targetArtistRaw);
  if (!itemNorm || !targetNorm) return false;

  if (itemNorm === targetNorm) return true;
  if (itemNorm.includes(targetNorm) || targetNorm.includes(itemNorm)) return true;

  const targetTokens = targetNorm.split(' ').filter((t) => t.length >= 3);
  const itemTokens = itemNorm.split(' ').filter((t) => t.length >= 3);
  if (targetTokens.length === 0 || itemTokens.length === 0) return false;

  const matchedTokens = targetTokens.filter((tt) =>
    itemTokens.some((it) => areWordsFuzzyEqual(tt, it))
  );
  return matchedTokens.length === targetTokens.length;
}

/**
 * Checks whether an API result's track/album title genuinely matches the requested title.
 */
export function doesTitleMatch(
  itemTitleRaw: string | undefined | null,
  targetTitleRaw: string | undefined | null
): boolean {
  const itemNorm = canonicalizeMusicText(itemTitleRaw);
  const targetNorm = canonicalizeMusicText(targetTitleRaw);
  if (!itemNorm || !targetNorm) return false;

  if (itemNorm === targetNorm) return true;
  if (itemNorm.includes(targetNorm) || targetNorm.includes(itemNorm)) return true;

  const targetTokens = targetNorm.split(' ').filter((t) => t.length >= 2);
  const itemTokens = itemNorm.split(' ').filter((t) => t.length >= 2);
  if (targetTokens.length === 0 || itemTokens.length === 0) return false;

  const matched = targetTokens.filter((tt) =>
    itemTokens.some((it) => areWordsFuzzyEqual(tt, it))
  );
  return matched.length >= Math.ceil(targetTokens.length * 0.75);
}

/**
 * Builds an optimized search query string for the iTunes Search API.
 */
export function buildItunesSearchQuery(params: {
  title?: string;
  artist?: string;
  album?: string;
  term?: string;
}): string {
  if (params.term && params.term.trim()) {
    return cleanSearchTerm(params.term);
  }
  const parts: string[] = [];
  if (params.artist) parts.push(cleanSearchTerm(params.artist));
  if (params.title) parts.push(cleanSearchTerm(params.title));
  else if (params.album) parts.push(cleanSearchTerm(params.album));
  return parts.filter(Boolean).join(' ').trim();
}

/**
 * Ranks raw iTunes Search API items against target artist/title/album and returns normalized artwork results.
 */
export function rankItunesResults(
  items: ItunesRawItem[],
  target: { title?: string; artist?: string; album?: string; term?: string },
  dimension = 600
): ItunesArtworkResult[] {
  if (!Array.isArray(items) || items.length === 0) return [];

  const targetArtist = canonicalizeMusicText(target.artist);
  const targetTitle = canonicalizeMusicText(target.title);
  const targetAlbum = canonicalizeMusicText(target.album);
  const targetTerm = target.term?.trim() || '';

  const scored = items
    .map((item, idx) => {
      const rawArt = item.artworkUrl100 || item.artworkUrl60 || '';
      const artworkUrl = upgradeItunesArtworkUrl(rawArt, dimension);
      if (!artworkUrl) return null;

      const itemArtist = canonicalizeMusicText(item.artistName);
      const itemTrack = canonicalizeMusicText(item.trackName);
      const itemAlbum = canonicalizeMusicText(item.collectionName);

      let score = 0;
      const artistMatched = doesArtistMatch(item.artistName, target.artist);
      const titleMatched = doesTitleMatch(item.trackName, target.title);
      const albumMatched = doesTitleMatch(item.collectionName, target.album);

      if (targetArtist && itemArtist) {
        if (!artistMatched) return null;
        if (itemArtist === targetArtist) score += 60;
        else score += 45;
      }

      if (targetTitle && itemTrack) {
        if (itemTrack === targetTitle) score += 45;
        else if (titleMatched) score += 25;
      }

      if (targetAlbum && itemAlbum) {
        if (itemAlbum === targetAlbum) score += 35;
        else if (albumMatched) score += 20;
      }

      if (targetTerm && !targetArtist && !targetTitle) {
        const termScore = computeFuzzySearchScore(targetTerm, {
          title: item.trackName || item.collectionName || '',
          artistName: item.artistName || '',
          albumTitle: item.collectionName || '',
        });
        score += termScore;
      }

      const yearMatch = item.releaseDate ? item.releaseDate.match(/^(\d{4})/) : null;
      const releaseYear = yearMatch ? Number(yearMatch[1]) : null;

      const result: ItunesArtworkResult = {
        id: String(item.trackId || item.collectionId || item.artistId || idx),
        title: item.trackName || item.collectionName || item.artistName || '',
        artistName: item.artistName || '',
        albumTitle: item.collectionName || '',
        artworkUrl,
        releaseYear,
        genre: item.primaryGenreName || null,
        previewUrl: item.previewUrl || null,
      };

      return { result, score, artistMatched, titleMatched, albumMatched, idx };
    })
    .filter(
      (
        entry
      ): entry is {
        result: ItunesArtworkResult;
        score: number;
        artistMatched: boolean;
        titleMatched: boolean;
        albumMatched: boolean;
        idx: number;
      } => Boolean(entry)
    );

  scored.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return a.idx - b.idx;
  });

  // Deduplicate by artworkUrl
  const seen = new Set<string>();
  const unique: ItunesArtworkResult[] = [];
  for (const item of scored) {
    if (!seen.has(item.result.artworkUrl)) {
      seen.add(item.result.artworkUrl);
      unique.push(item.result);
    }
  }

  return unique;
}

async function fetchItunesRaw(
  term: string,
  entity: string,
  limit: number,
  country?: 'TR' | 'AZ' | 'US'
): Promise<ItunesRawItem[]> {
  if (!term.trim()) return [];
  const url = new URL('https://itunes.apple.com/search');
  url.searchParams.set('term', term.trim());
  url.searchParams.set('media', 'music');
  url.searchParams.set('entity', entity);
  url.searchParams.set('limit', String(limit));
  if (country) {
    url.searchParams.set('country', country);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(url.toString(), {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
      next: { revalidate: 3600 },
    });
    clearTimeout(timer);
    if (!response.ok) return [];
    const data = (await response.json()) as { results?: ItunesRawItem[] };
    return data.results || [];
  } catch {
    clearTimeout(timer);
    return [];
  }
}

interface DeezerArtistItem {
  id?: number;
  name?: string;
  picture_xl?: string;
  picture_big?: string;
  picture_medium?: string;
}

interface DeezerTrackItem {
  id?: number;
  title?: string;
  artist?: {
    name?: string;
    picture_xl?: string;
    picture_big?: string;
    picture_medium?: string;
  };
  album?: {
    title?: string;
    cover_xl?: string;
    cover_big?: string;
    cover_medium?: string;
  };
}

function normalizeDeezerImageUrl(url: string | undefined | null): string {
  if (!url || typeof url !== 'string') return '';
  const normalized = url.trim().replace(/^http:\/\//i, 'https://');
  if (!/\/images\/(artist|cover)\/[a-f0-9]{32}\//i.test(normalized)) {
    return '';
  }
  return normalized;
}

function pickDeezerImageUrl(...urls: Array<string | undefined | null>): string {
  for (const candidate of urls) {
    const valid = normalizeDeezerImageUrl(candidate);
    if (valid) return valid;
  }
  return '';
}

export function transliterateSchwaOnly(str: string): string {
  return str.replace(/ə/g, 'e').replace(/Ə/g, 'E');
}

/**
 * Queries Deezer's public API for authentic artist portrait photos and track/album covers.
 */
async function fetchDeezerArtwork(params: {
  title?: string;
  artist?: string;
  album?: string;
  term?: string;
}): Promise<ItunesArtworkResult[]> {
  const results: ItunesArtworkResult[] = [];
  const cleanArtist = cleanSearchTerm(params.artist);
  const cleanTitle = cleanSearchTerm(params.title);
  const cleanTerm = cleanSearchTerm(params.term);

  // 1. If searching for a specific song, album, or unified term, check Deezer track search
  if (cleanTerm || cleanTitle || cleanArtist) {
    const rawQ =
      cleanTerm ||
      [cleanArtist, cleanTitle || cleanSearchTerm(params.album)]
        .filter(Boolean)
        .join(' ')
        .trim();
    const queryCandidates = Array.from(
      new Set([rawQ, transliterateSchwaOnly(rawQ), transliterateAzToAscii(rawQ)].filter(Boolean))
    );

    for (const q of queryCandidates) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      try {
        const res = await fetch(
          `https://api.deezer.com/search?q=${encodeURIComponent(q)}&limit=12`,
          {
            headers: { Accept: 'application/json' },
            signal: controller.signal,
          }
        );
        clearTimeout(timer);
        if (res.ok) {
          const data = (await res.json()) as { data?: DeezerTrackItem[] };
          for (const item of data.data || []) {
            if (cleanArtist && !doesArtistMatch(item.artist?.name, cleanArtist)) {
              continue;
            }
            if (cleanTitle && !cleanArtist && !doesTitleMatch(item.title, cleanTitle)) {
              continue;
            }
            const artistPic = pickDeezerImageUrl(
              item.artist?.picture_xl,
              item.artist?.picture_big,
              item.artist?.picture_medium
            );
            const coverUrl =
              pickDeezerImageUrl(
                item.album?.cover_xl,
                item.album?.cover_big,
                item.album?.cover_medium
              ) || artistPic;
            if (!coverUrl) continue;

            results.push({
              id: `dz-track-${item.id || results.length}`,
              title: item.title || cleanTitle || '',
              artistName: item.artist?.name || cleanArtist || '',
              albumTitle: item.album?.title || '',
              artworkUrl: coverUrl,
              artistArtworkUrl: artistPic || null,
              releaseYear: null,
              genre: null,
              previewUrl: null,
            });
          }
          if (results.length > 0) break;
        }
      } catch {
        clearTimeout(timer);
      }
    }
  }

  // 2. If artist is specified, also check Deezer artist search for authentic artist portrait
  if (cleanArtist) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const res = await fetch(
        `https://api.deezer.com/search/artist?q=${encodeURIComponent(
          transliterateSchwaOnly(cleanArtist)
        )}&limit=4`,
        {
          headers: { Accept: 'application/json' },
          signal: controller.signal,
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = (await res.json()) as { data?: DeezerArtistItem[] };
        for (const art of data.data || []) {
          if (!doesArtistMatch(art.name, cleanArtist)) continue;
          const pic = pickDeezerImageUrl(
            art.picture_xl,
            art.picture_big,
            art.picture_medium
          );
          if (!pic) continue;
          results.push({
            id: `dz-artist-${art.id || results.length}`,
            title: cleanTitle || art.name || cleanArtist,
            artistName: art.name || cleanArtist,
            albumTitle: params.album || '',
            artworkUrl: pic,
            artistArtworkUrl: pic,
            releaseYear: null,
            genre: null,
            previewUrl: null,
          });
        }
      }
    } catch {
      clearTimeout(timer);
    }
  }

  return results;
}

/**
 * Generates phonetic search aliases for well-known Azerbaijani artists so international catalogs match accurately.
 */
function buildArtistSearchVariants(artist: string | undefined): string[] {
  if (!artist) return [];
  const cleaned = cleanSearchTerm(artist);
  const schwa = transliterateSchwaOnly(cleaned);
  const ascii = transliterateAzToAscii(cleaned);
  const variants = new Set<string>([cleaned, schwa, ascii]);

  if (/behbudov/i.test(ascii)) {
    variants.add(ascii.replace(/behbudov/gi, 'Beibutov'));
  }
  if (/maqomayev/i.test(ascii)) {
    variants.add(ascii.replace(/maqomayev/gi, 'Magomayev').replace(/muslum/gi, 'Muslim'));
  }
  if (/qara dervis/i.test(ascii)) {
    variants.add('Qara Derviş');
  }
  return Array.from(variants).filter(Boolean);
}

/**
 * Queries live music APIs (iTunes + Deezer) for song, album, or artist artwork
 * with strict artist/title verification so wrong covers from unrelated singers are never returned.
 */
export async function searchItunesArtwork(params: {
  title?: string;
  artist?: string;
  album?: string;
  term?: string;
  entity?: 'song' | 'album' | 'musicTrack' | 'musicArtist';
  limit?: number;
}): Promise<{
  bestMatch: ItunesArtworkResult | null;
  results: ItunesArtworkResult[];
}> {
  const queryStr = buildItunesSearchQuery(params);
  if (!queryStr) {
    return { bestMatch: null, results: [] };
  }

  const isArtistEntity = params.entity === 'musicArtist';
  const itunesEntity =
    params.entity && params.entity !== 'musicArtist' ? params.entity : 'song';
  const limit = Math.min(25, Math.max(1, params.limit || 8));
  const hasTargetArtist = Boolean(params.artist && cleanSearchTerm(params.artist));
  const hasTargetTitle = Boolean(params.title && cleanSearchTerm(params.title));
  const hasTargetAlbum = Boolean(params.album && cleanSearchTerm(params.album));

  const artistVariants = buildArtistSearchVariants(params.artist);
  const cleanTitle = params.title ? cleanSearchTerm(params.title) : '';
  const schwaTitle = cleanTitle ? transliterateSchwaOnly(cleanTitle) : '';
  const asciiTitle = cleanTitle ? transliterateAzToAscii(cleanTitle) : '';

  const candidateTerms: string[] = [
    queryStr,
    transliterateSchwaOnly(queryStr),
    transliterateAzToAscii(queryStr),
  ];

  // Add artist phonetic variants + title combinations
  for (const artVar of artistVariants) {
    if (cleanTitle) {
      candidateTerms.push(`${artVar} ${cleanTitle}`);
    }
    if (schwaTitle && schwaTitle !== cleanTitle) {
      candidateTerms.push(`${artVar} ${schwaTitle}`);
    }
    if (asciiTitle && asciiTitle !== cleanTitle) {
      candidateTerms.push(`${artVar} ${asciiTitle}`);
    }
  }

  // Only fall back to title-alone search if NO artist was specified!
  if (!hasTargetArtist && cleanTitle) {
    candidateTerms.push(cleanTitle);
    if (schwaTitle !== cleanTitle) candidateTerms.push(schwaTitle);
    if (asciiTitle !== cleanTitle) candidateTerms.push(asciiTitle);
  }

  // If artist is specified, allow falling back to the same artist's catalog (never a different artist!)
  for (const artVar of artistVariants) {
    candidateTerms.push(artVar);
  }

  const uniqueTerms = Array.from(new Set(candidateTerms.filter(Boolean)));

  try {
    const verifiedResults: ItunesArtworkResult[] = [];
    const seenUrls = new Set<string>();

    const [deezerItems] = await Promise.all([
      fetchDeezerArtwork({
        title: params.title,
        artist: params.artist,
        album: params.album,
        term: params.term,
      }),
    ]);

    // When specifically requesting artist portrait artwork, prioritize Deezer artist portrait first
    if (isArtistEntity) {
      for (const dz of deezerItems) {
        if (dz.id.startsWith('dz-artist-') && !seenUrls.has(dz.artworkUrl)) {
          seenUrls.add(dz.artworkUrl);
          verifiedResults.push(dz);
        }
      }
    }

    const maxTermsToQuery = Math.min(uniqueTerms.length, 4);
    for (let termIndex = 0; termIndex < maxTermsToQuery; termIndex += 1) {
      const candidate = uniqueTerms[termIndex];
      const storefronts: Array<'TR' | 'AZ' | 'US'> =
        termIndex === 0 ? ['TR', 'AZ', 'US'] : ['TR', 'US'];

      const storeResponses = await Promise.all(
        storefronts.map((country) => fetchItunesRaw(candidate, itunesEntity, limit, country))
      );
      const combinedRawItems = storeResponses.flat();

      const ranked = rankItunesResults(combinedRawItems, {
        title: params.title,
        artist: params.artist,
        album: params.album,
        term: params.term,
      });

      // Strictly filter ranked results so we NEVER return a cover from a wrong artist or unrelated song
      const strictlyValid = ranked.filter((item) => {
        if (hasTargetArtist) {
          return doesArtistMatch(item.artistName, params.artist);
        }
        if (hasTargetTitle) {
          return doesTitleMatch(item.title, params.title);
        }
        if (hasTargetAlbum) {
          return doesTitleMatch(item.albumTitle || item.title, params.album);
        }
        return true;
      });

      for (const validItem of strictlyValid) {
        if (!seenUrls.has(validItem.artworkUrl)) {
          seenUrls.add(validItem.artworkUrl);
          verifiedResults.push(validItem);
        }
      }

      // Stop querying more terms only once we have a genuine high-confidence match
      const hasStrongMatch = verifiedResults.some((r) => {
        if (hasTargetArtist || hasTargetTitle) {
          return (
            (!hasTargetArtist || doesArtistMatch(r.artistName, params.artist)) &&
            (!hasTargetTitle || doesTitleMatch(r.title, params.title))
          );
        }
        if (params.term) {
          return (
            computeFuzzySearchScore(params.term, {
              title: r.title,
              artistName: r.artistName,
              albumTitle: r.albumTitle,
            }) >= 60
          );
        }
        return true;
      });

      if (hasStrongMatch) {
        break;
      }
    }

    // Merge verified Deezer results
    for (const dz of deezerItems) {
      if (!seenUrls.has(dz.artworkUrl)) {
        seenUrls.add(dz.artworkUrl);
        verifiedResults.push(dz);
      }
    }

    // Rank combined iTunes (TR/AZ/US) + Deezer results by query relevance so exact matches always win
    const relevanceQuery =
      params.term?.trim() ||
      [params.artist, params.title || params.album].filter(Boolean).join(' ').trim();

    const scoredCombined = verifiedResults.map((item, idx) => {
      let score = 0;
      if (isArtistEntity && item.id.startsWith('dz-artist-')) {
        score += 40;
      }
      if (hasTargetArtist && doesArtistMatch(item.artistName, params.artist)) {
        score += 70;
        if (canonicalizeMusicText(item.artistName) === canonicalizeMusicText(params.artist)) {
          score += 20;
        }
      }
      if (hasTargetTitle && doesTitleMatch(item.title, params.title)) {
        score += 70;
        if (canonicalizeMusicText(item.title) === canonicalizeMusicText(params.title)) {
          score += 25;
        }
      }
      if (hasTargetAlbum && doesTitleMatch(item.albumTitle || item.title, params.album)) {
        score += 45;
      }
      if (relevanceQuery) {
        score += computeFuzzySearchScore(relevanceQuery, {
          title: item.title,
          artistName: item.artistName,
          albumTitle: item.albumTitle,
        });
      }
      return { item, score, idx };
    });

    scoredCombined.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return a.idx - b.idx;
    });

    const finalResults = scoredCombined.map((entry) => entry.item);

    return {
      bestMatch: finalResults[0] ?? null,
      results: finalResults.slice(0, limit),
    };
  } catch {
    return { bestMatch: null, results: [] };
  }
}
