export interface ChordTokenSegment {
  chord: string | null;
  lyric: string;
}

export interface LyricWordPart {
  chord: string | null;
  text: string;
  /**
   * Extra horizontal offset (in `ch` units) applied only when an earlier chord
   * inside the same word would otherwise overlap this chord badge.
   */
  chordOffsetCh: number;
}

export interface LyricWordGroup {
  type: 'word' | 'space';
  spaceText?: string;
  spaceChord?: string | null;
  parts: LyricWordPart[];
  /**
   * Extra padding (in `ch` units) added AFTER the word (never inside the word)
   * when a chord extends beyond the end of the word and could collide with a
   * following chord or clip at the end of the line.
   */
  trailingPadCh: number;
}

export interface ParsedChordProLine {
  type: 'section' | 'comment' | 'empty' | 'chord-lyric' | 'chords-only';
  sectionLabel?: string;
  commentText?: string;
  isChorus?: boolean;
  segments: ChordTokenSegment[];
}

export interface ChordFretDiagram {
  chord: string;
  baseFret: number;
  /** 6 numbers for guitar strings E A D G B e. -1 = muted (x), 0 = open, 1..5 = relative fret */
  frets: [number, number, number, number, number, number];
  fingers?: [number, number, number, number, number, number];
  barre?: { fret: number; fromString: number; toString: number };
}

const SHARP_SCALE = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;
const FLAT_SCALE = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'] as const;

export const MUSICAL_KEY_GROUPS = {
  minor: [
    'Am',
    'A#m',
    'Bbm',
    'Bm',
    'Cm',
    'C#m',
    'Dm',
    'D#m',
    'Ebm',
    'Em',
    'Fm',
    'F#m',
    'Gm',
    'G#m',
    'Abm',
  ],
  major: [
    'C',
    'C#',
    'Db',
    'D',
    'D#',
    'Eb',
    'E',
    'F',
    'F#',
    'Gb',
    'G',
    'G#',
    'Ab',
    'A',
    'A#',
    'Bb',
    'B',
  ],
} as const;

export const ALL_MUSICAL_KEYS: readonly string[] = [
  ...MUSICAL_KEY_GROUPS.minor,
  ...MUSICAL_KEY_GROUPS.major,
];

const NOTE_TO_INDEX: Record<string, number> = {
  C: 0,
  'B#': 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  Fb: 4,
  F: 5,
  'E#': 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11,
  Cb: 11,
  H: 11, // European notation support
};

const FLAT_PREFERRING_NATURAL_KEYS = new Set(['F', 'Dm', 'Gm', 'Cm', 'Fm']);
// Pitch classes (C=0..B=11) that naturally belong to the flat side of the Circle of Fifths
const FLAT_MAJOR_INDICES = new Set([1, 3, 5, 8, 10]); // Db, Eb, F, Ab, Bb
const FLAT_MINOR_INDICES = new Set([0, 2, 5, 7, 10]); // Cm, Dm, Fm, Gm, Bbm

/**
 * Determines whether a musical key naturally uses flats (Bemol) or sharps (Diez)
 * according to the Circle of Fifths.
 * - When `transposeSemitones === 0`, respects explicit flat/sharp spelling in `originalKey`
 *   (e.g. G#m -> sharp, Abm -> flat, D#m -> sharp, Ebm -> flat) and Circle-of-Fifths defaults
 *   for natural keys (F, Dm, Gm, Cm, Fm -> flat; C, G, D, A, E, B, Am, Em, Bm -> sharp).
 * - When transposed, resolves the natural accidental preference for the resulting transposed key.
 */
export function shouldPreferFlatsForKey(
  originalKey: string | undefined | null,
  transposeSemitones = 0
): boolean {
  if (!originalKey || typeof originalKey !== 'string') return false;
  const trimmed = originalKey.trim();
  if (!trimmed) return false;

  const match = trimmed.match(/^([A-GH][#b]?)(m(?:in)?)?/i);
  if (!match) return false;

  const rawRoot = match[1];
  const root = rawRoot.charAt(0).toUpperCase() + rawRoot.slice(1);
  const isMinor = Boolean(match[2]);
  const normalizedShift = ((transposeSemitones % 12) + 12) % 12;

  if (normalizedShift === 0) {
    if (root.endsWith('b')) return true;
    if (root.endsWith('#')) return false;
    return FLAT_PREFERRING_NATURAL_KEYS.has(`${root}${isMinor ? 'm' : ''}`);
  }

  const rootIndex = NOTE_TO_INDEX[root];
  if (rootIndex === undefined) return false;
  const targetIndex = (rootIndex + normalizedShift) % 12;

  return isMinor
    ? FLAT_MINOR_INDICES.has(targetIndex)
    : FLAT_MAJOR_INDICES.has(targetIndex);
}

/**
 * Transposes a single musical note (e.g. "F#", "Bb", "A") by a number of semitones.
 */
export function transposeNote(note: string, semitones: number, preferFlats = false): string {
  const index = NOTE_TO_INDEX[note];
  if (index === undefined) return note;
  const normalizedShift = ((index + semitones) % 12 + 12) % 12;
  return preferFlats ? FLAT_SCALE[normalizedShift] : SHARP_SCALE[normalizedShift];
}

/**
 * Transposes a single chord symbol (including slash chords like Am/G or D/F#).
 */
export function transposeChord(chord: string, semitones: number, preferFlats = false): string {
  const trimmed = chord.trim();
  if (!trimmed) return trimmed;

  // Handle slash chords e.g. Am7/G or C/B
  if (trimmed.includes('/')) {
    const [mainPart, bassPart] = trimmed.split('/');
    return `${transposeChord(mainPart, semitones, preferFlats)}/${transposeChord(bassPart, semitones, preferFlats)}`;
  }

  const match = trimmed.match(/^([A-GH][#b]?)(.*)$/);
  if (!match) return trimmed;

  const [, rootNote, suffix] = match;
  const newRoot = transposeNote(rootNote, semitones, preferFlats);
  return `${newRoot}${suffix}`;
}

/**
 * Transposes all [Chord] blocks inside a ChordPro formatted string.
 */
export function transposeChordPro(content: string, semitones: number, preferFlats = false): string {
  if (!content) return '';
  return content.replace(/\[([^\]]+)\]/g, (fullMatch, inner: string) => {
    const clean = inner.trim();
    // Do not transpose section headers written in brackets like [Nəqərat], [Bənd 1], [Solo], [İntro]
    if (isSectionLabelBracket(clean)) {
      return fullMatch;
    }
    // Check if multiple chords are inside one bracket e.g. [Am Dm]
    if (/^[A-GH][#b]?[^\s]*(\s+[A-GH][#b]?[^\s]*)+$/.test(clean)) {
      const parts = clean.split(/\s+/).map((c) => transposeChord(c, semitones, preferFlats));
      return `[${parts.join(' ')}]`;
    }
    return `[${transposeChord(clean, semitones, preferFlats)}]`;
  });
}

/**
 * Checks whether a bracketed token is a section label (e.g. [Nəqərat], [Bənd 1], [Giriş]) rather than a chord.
 */
export function isSectionLabelBracket(token: string): boolean {
  const trimmed = token.trim();
  if (!trimmed) return false;
  // Valid chord regex: Root A-G or H, optional #/b, optional chord quality (m, maj, min, dim, aug, sus, add, numbers), optional slash bass
  const chordRegex = /^[A-GH][#b]?(?:m|maj|min|dim|aug|sus|add|[0-9]|[-+])*(?:\/[A-GH][#b]?)?$/;
  if (chordRegex.test(trimmed)) {
    return false;
  }
  return true;
}

/**
 * Extracts all unique chords in order of appearance from a ChordPro document.
 */
export function extractUniqueChords(content: string, semitones = 0, preferFlats = false): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const matches = content.matchAll(/\[([^\]]+)\]/g);
  for (const match of matches) {
    const raw = match[1].trim();
    if (!raw || isSectionLabelBracket(raw)) continue;

    const subChords = raw.split(/\s+/);
    for (const token of subChords) {
      if (!isSectionLabelBracket(token)) {
        const transposed = transposeChord(token, semitones, preferFlats);
        if (!seen.has(transposed)) {
          seen.add(transposed);
          result.push(transposed);
        }
      }
    }
  }
  return result;
}

/**
 * Parses a ChordPro formatted string into structured lines for rendering chords above lyrics.
 */
export function parseChordPro(content: string, semitones = 0, preferFlats = false): ParsedChordProLine[] {
  const lines = content.replace(/\r\n/g, '\n').split('\n');
  const parsedLines: ParsedChordProLine[] = [];
  let inChorus = false;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();

    if (!trimmed) {
      parsedLines.push({ type: 'empty', isChorus: inChorus, segments: [] });
      continue;
    }

    // Directives like {soc}, {eoc}, {start_of_chorus}, {end_of_chorus}, {c: ...}, {comment: ...}
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      const directive = trimmed.slice(1, -1).trim();
      const lower = directive.toLowerCase();

      if (lower === 'soc' || lower === 'start_of_chorus') {
        inChorus = true;
        parsedLines.push({
          type: 'section',
          sectionLabel: 'Nəqərat',
          isChorus: true,
          segments: [],
        });
        continue;
      }
      if (lower === 'eoc' || lower === 'end_of_chorus') {
        inChorus = false;
        continue;
      }
      if (lower.startsWith('c:') || lower.startsWith('comment:')) {
        const label = directive.split(':').slice(1).join(':').trim();
        parsedLines.push({
          type: 'section',
          sectionLabel: label,
          isChorus: inChorus,
          segments: [],
        });
        continue;
      }
      // Ignore metadata directives like {title:...} in body if present
      continue;
    }

    // Whole line is a section bracket like [Nəqərat] or [Bənd 1]
    if (trimmed.startsWith('[') && trimmed.endsWith(']') && !trimmed.slice(1, -1).includes('[')) {
      const inside = trimmed.slice(1, -1).trim();
      if (isSectionLabelBracket(inside)) {
        const isChorusHeader = /nəqərat|neqerat|chorus|припев/i.test(inside);
        inChorus = isChorusHeader;
        parsedLines.push({
          type: 'section',
          sectionLabel: inside,
          isChorus: inChorus,
          segments: [],
        });
        continue;
      }
    }

    // Parse mixed [Chord]Lyric tokens on the line
    const segments: ChordTokenSegment[] = [];
    const regex = /\[([^\]]+)\]([^\[]*)/g;
    const firstBracketIdx = rawLine.indexOf('[');

    if (firstBracketIdx === -1) {
      // Plain lyric line without chords
      segments.push({ chord: null, lyric: rawLine });
      parsedLines.push({
        type: 'chord-lyric',
        isChorus: inChorus,
        segments,
      });
      continue;
    }

    if (firstBracketIdx > 0) {
      segments.push({
        chord: null,
        lyric: rawLine.slice(0, firstBracketIdx),
      });
    }

    let match: RegExpExecArray | null;
    while ((match = regex.exec(rawLine)) !== null) {
      const tokenInside = match[1].trim();
      const followingLyric = match[2] || '';

      if (isSectionLabelBracket(tokenInside)) {
        segments.push({
          chord: null,
          lyric: `[${tokenInside}]${followingLyric}`,
        });
      } else {
        const transposed = transposeChord(tokenInside, semitones, preferFlats);
        segments.push({
          chord: transposed,
          lyric: followingLyric,
        });
      }
    }

    const hasAnyLyrics = segments.some((seg) => seg.lyric.trim().length > 0);

    parsedLines.push({
      type: hasAnyLyrics ? 'chord-lyric' : 'chords-only',
      isChorus: inChorus,
      segments,
    });
  }

  return parsedLines;
}

const CHORD_BADGE_PAD_CH = 1.4;

interface AtomicLyricToken {
  chord: string | null;
  text: string;
  isSpace: boolean;
}

/**
 * Groups parsed ChordPro line segments into unbroken word groups and space groups.
 *
 * When a chord appears in the middle of a word (e.g. `Gözlə[Am]rim` or `[F#m7]Sə[Dm]ni`),
 * all pieces of the word remain inside a single atomic `word` group so the renderer never
 * inserts gaps inside the word or wraps the word across lines.
 *
 * Also computes:
 * - `chordOffsetCh`: minimal horizontal shift when two chords inside the same word would collide.
 * - `trailingPadCh`: minimal padding AFTER a word/space group when a chord overhangs the end of
 *   the word and would collide with a following chord or clip at the end of the line.
 */
export function groupSegmentsIntoWords(segments: ChordTokenSegment[]): LyricWordGroup[] {
  const atoms: AtomicLyricToken[] = [];

  for (const seg of segments) {
    if (!seg.lyric) {
      if (seg.chord) {
        atoms.push({ chord: seg.chord, text: '', isSpace: false });
      }
      continue;
    }

    const pieces = seg.lyric.split(/(\s+)/).filter((p) => p.length > 0);
    pieces.forEach((piece, idx) => {
      atoms.push({
        chord: idx === 0 ? seg.chord : null,
        text: piece,
        isSpace: /^\s+$/.test(piece),
      });
    });
  }

  const groups: LyricWordGroup[] = [];

  for (const atom of atoms) {
    if (atom.isSpace) {
      groups.push({
        type: 'space',
        spaceText: atom.text,
        spaceChord: atom.chord,
        parts: [],
        trailingPadCh: 0,
      });
    } else {
      const prev = groups[groups.length - 1];
      if (prev && prev.type === 'word') {
        prev.parts.push({
          chord: atom.chord,
          text: atom.text,
          chordOffsetCh: 0,
        });
      } else {
        groups.push({
          type: 'word',
          parts: [
            {
              chord: atom.chord,
              text: atom.text,
              chordOffsetCh: 0,
            },
          ],
          trailingPadCh: 0,
        });
      }
    }
  }

  // First pass: compute intra-word chord offsets and raw overhang past each group's text
  const rawOverhangs: number[] = groups.map((group) => {
    if (group.type === 'space') {
      if (!group.spaceChord) return 0;
      const spaceLen = group.spaceText?.length ?? 1;
      const chordEdge = group.spaceChord.length + CHORD_BADGE_PAD_CH;
      return Math.max(0, chordEdge - spaceLen);
    }

    let cursorChars = 0;
    let lastChordRightEdge = -Infinity;

    for (const part of group.parts) {
      if (part.chord) {
        const overlap = lastChordRightEdge - cursorChars;
        const chordOffsetCh = overlap > 0 ? Number(overlap.toFixed(2)) : 0;
        part.chordOffsetCh = chordOffsetCh;
        const visualLeft = cursorChars + chordOffsetCh;
        lastChordRightEdge = visualLeft + part.chord.length + CHORD_BADGE_PAD_CH;
      }
      cursorChars += part.text.length;
    }

    if (lastChordRightEdge === -Infinity) return 0;
    return Math.max(0, lastChordRightEdge - cursorChars);
  });

  // Second pass: determine how much trailing padding is actually needed after each group
  // based on distance to the next chord (or remaining text before end-of-line).
  for (let i = 0; i < groups.length; i++) {
    const rawOverhang = rawOverhangs[i];
    if (rawOverhang <= 0) continue;

    let gapBeforeNextChord = 0;
    let foundNextChord = false;

    for (let j = i + 1; j < groups.length; j++) {
      const next = groups[j];
      if (next.type === 'space') {
        if (next.spaceChord) {
          foundNextChord = true;
          break;
        }
        gapBeforeNextChord += next.spaceText?.length ?? 1;
      } else {
        for (const p of next.parts) {
          if (p.chord) {
            foundNextChord = true;
            break;
          }
          gapBeforeNextChord += p.text.length;
        }
        if (foundNextChord) break;
      }
    }

    const needed = rawOverhang - gapBeforeNextChord;
    if (needed > 0) {
      groups[i].trailingPadCh = Number(needed.toFixed(2));
    }
  }

  return groups;
}

/**
 * Calculates effective key label given original key, transpose semitones, and capo position.
 */
export function getEffectiveKey(originalKey: string, transposeSemitones: number, preferFlats = false): string {
  return transposeChord(originalKey, transposeSemitones, preferFlats);
}

/**
 * Converts Azerbaijani text into a clean URL-safe slug.
 */
export function slugifyAz(text: string): string {
  const charMap: Record<string, string> = {
    ə: 'e',
    Ə: 'e',
    ö: 'o',
    Ö: 'o',
    ü: 'u',
    Ü: 'u',
    ı: 'i',
    I: 'i',
    İ: 'i',
    ğ: 'g',
    Ğ: 'g',
    ş: 's',
    Ş: 's',
    ç: 'c',
    Ç: 'c',
    â: 'a',
    Â: 'a',
    î: 'i',
    Î: 'i',
    û: 'u',
    Û: 'u',
  };

  const replaced = text
    .split('')
    .map((ch) => charMap[ch] ?? ch)
    .join('')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  return replaced
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'mahni';
}

const CHORD_LIBRARY: Record<string, Omit<ChordFretDiagram, 'chord'>> = {
  // Natural Major & Minor
  C: { baseFret: 1, frets: [-1, 3, 2, 0, 1, 0], fingers: [0, 3, 2, 0, 1, 0] },
  Cm: { baseFret: 3, frets: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  C7: { baseFret: 1, frets: [-1, 3, 2, 3, 1, 0] },
  Cmaj7: { baseFret: 1, frets: [-1, 3, 2, 0, 0, 0] },
  'C#': { baseFret: 4, frets: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  'C#m': { baseFret: 4, frets: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  'C#7': { baseFret: 4, frets: [-1, 1, 3, 1, 3, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  D: { baseFret: 1, frets: [-1, -1, 0, 2, 3, 2], fingers: [0, 0, 0, 1, 3, 2] },
  Dm: { baseFret: 1, frets: [-1, -1, 0, 2, 3, 1], fingers: [0, 0, 0, 2, 3, 1] },
  D7: { baseFret: 1, frets: [-1, -1, 0, 2, 1, 2], fingers: [0, 0, 0, 2, 1, 3] },
  Dm7: { baseFret: 1, frets: [-1, -1, 0, 2, 1, 1] },
  Dmaj7: { baseFret: 1, frets: [-1, -1, 0, 2, 2, 2] },
  Dsus2: { baseFret: 1, frets: [-1, -1, 0, 2, 3, 0] },
  Dsus4: { baseFret: 1, frets: [-1, -1, 0, 2, 3, 3] },
  'D#': { baseFret: 6, frets: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  'D#m': { baseFret: 6, frets: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  E: { baseFret: 1, frets: [0, 2, 2, 1, 0, 0], fingers: [0, 2, 3, 1, 0, 0] },
  Em: { baseFret: 1, frets: [0, 2, 2, 0, 0, 0], fingers: [0, 2, 3, 0, 0, 0] },
  E7: { baseFret: 1, frets: [0, 2, 0, 1, 0, 0], fingers: [0, 2, 0, 1, 0, 0] },
  Em7: { baseFret: 1, frets: [0, 2, 0, 0, 0, 0] },
  Esus4: { baseFret: 1, frets: [0, 2, 2, 2, 0, 0] },
  F: { baseFret: 1, frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  Fm: { baseFret: 1, frets: [1, 3, 3, 1, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  F7: { baseFret: 1, frets: [1, 3, 1, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  Fmaj7: { baseFret: 1, frets: [-1, -1, 3, 2, 1, 0] },
  'F#': { baseFret: 2, frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  'F#m': { baseFret: 2, frets: [1, 3, 3, 1, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  'F#7': { baseFret: 2, frets: [1, 3, 1, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  G: { baseFret: 1, frets: [3, 2, 0, 0, 0, 3], fingers: [2, 1, 0, 0, 0, 3] },
  Gm: { baseFret: 3, frets: [1, 3, 3, 1, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  G7: { baseFret: 1, frets: [3, 2, 0, 0, 0, 1] },
  Gmaj7: { baseFret: 1, frets: [3, 2, 0, 0, 0, 2] },
  'G#': { baseFret: 4, frets: [1, 3, 3, 2, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  'G#m': { baseFret: 4, frets: [1, 3, 3, 1, 1, 1], barre: { fret: 1, fromString: 0, toString: 5 } },
  A: { baseFret: 1, frets: [-1, 0, 2, 2, 2, 0], fingers: [0, 0, 1, 2, 3, 0] },
  Am: { baseFret: 1, frets: [-1, 0, 2, 2, 1, 0], fingers: [0, 0, 2, 3, 1, 0] },
  A7: { baseFret: 1, frets: [-1, 0, 2, 0, 2, 0] },
  Am7: { baseFret: 1, frets: [-1, 0, 2, 0, 1, 0] },
  Amaj7: { baseFret: 1, frets: [-1, 0, 2, 1, 2, 0] },
  Asus2: { baseFret: 1, frets: [-1, 0, 2, 2, 0, 0] },
  Asus4: { baseFret: 1, frets: [-1, 0, 2, 2, 3, 0] },
  'A#': { baseFret: 1, frets: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  'A#m': { baseFret: 1, frets: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  B: { baseFret: 2, frets: [-1, 1, 3, 3, 3, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  Bm: { baseFret: 2, frets: [-1, 1, 3, 3, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
  B7: { baseFret: 1, frets: [-1, 2, 1, 2, 0, 2] },
  Bm7: { baseFret: 2, frets: [-1, 1, 3, 1, 2, 1], barre: { fret: 1, fromString: 1, toString: 5 } },
};

/**
 * Returns guitar fretboard diagram data for any chord symbol.
 */
export function getChordDiagram(chordSymbol: string): ChordFretDiagram {
  const baseChord = chordSymbol.split('/')[0].trim();
  const normalized = transposeChord(baseChord, 0, false); // Normalize flats like Bbm -> A#m for lookup

  if (CHORD_LIBRARY[baseChord]) {
    return { chord: chordSymbol, ...CHORD_LIBRARY[baseChord] };
  }
  if (CHORD_LIBRARY[normalized]) {
    return { chord: chordSymbol, ...CHORD_LIBRARY[normalized] };
  }

  // Fallback to basic major or minor triad of the root note
  const rootMatch = normalized.match(/^([A-G]#?)(m?)/);
  if (rootMatch) {
    const [, root, minorFlag] = rootMatch;
    const key = `${root}${minorFlag}`;
    if (CHORD_LIBRARY[key]) {
      return { chord: chordSymbol, ...CHORD_LIBRARY[key] };
    }
  }

  return {
    chord: chordSymbol,
    baseFret: 1,
    frets: [-1, 0, 2, 2, 1, 0],
  };
}
