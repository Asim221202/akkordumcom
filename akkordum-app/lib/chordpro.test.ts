import test from 'node:test';
import assert from 'node:assert/strict';
import {
  transposeChord,
  transposeChordPro,
  parseChordPro,
  groupSegmentsIntoWords,
  extractUniqueChords,
  getChordDiagram,
  slugifyAz,
  shouldPreferFlatsForKey,
  MUSICAL_KEY_GROUPS,
  ALL_MUSICAL_KEYS,
} from './chordpro';

test('transposeChord shifts simple, minor, 7th, and slash chords accurately', () => {
  assert.equal(transposeChord('Am', 2), 'Bm');
  assert.equal(transposeChord('Dm', -2), 'Cm');
  assert.equal(transposeChord('E7', 1), 'F7');
  assert.equal(transposeChord('Am/G', 2), 'Bm/A');
  assert.equal(transposeChord('Am', 1, true), 'Bbm');
  assert.equal(transposeChord('C', 12), 'C');
});

test('transposeChordPro transposes chords while preserving lyrics and section tags', () => {
  const input = '[Nəqərat]\n[Am]Gözlərim [Dm]yollarda [E7]qalıb';
  const transposed = transposeChordPro(input, 2);
  assert.equal(transposed, '[Nəqərat]\n[Bm]Gözlərim [Em]yollarda [F#7]qalıb');
});

test('parseChordPro splits ChordPro lines into segments and identifies sections', () => {
  const sample = `{soc}
[Am]Gözlərim [Dm]yollarda
[G]Səni [C]axtarır [E7]yenə
{eoc}`;
  const parsed = parseChordPro(sample, 0);
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].type, 'section');
  assert.equal(parsed[0].sectionLabel, 'Nəqərat');
  assert.equal(parsed[1].type, 'chord-lyric');
  assert.equal(parsed[1].segments.length, 2);
  assert.equal(parsed[1].segments[0].chord, 'Am');
  assert.equal(parsed[1].segments[0].lyric, 'Gözlərim ');
  assert.equal(parsed[1].segments[1].chord, 'Dm');
  assert.equal(parsed[1].segments[1].lyric, 'yollarda');
});

test('groupSegmentsIntoWords keeps a word intact when a chord is placed in the middle of the word', () => {
  const [line] = parseChordPro('Gözlə[Am]rim [Dm]yollarda', 0);
  const groups = groupSegmentsIntoWords(line.segments);

  assert.equal(groups.length, 3);
  assert.equal(groups[0].type, 'word');
  assert.equal(
    groups[0].parts.map((p) => p.text).join(''),
    'Gözlərim'
  );
  assert.deepEqual(groups[0].parts, [
    { chord: null, text: 'Gözlə', chordOffsetCh: 0 },
    { chord: 'Am', text: 'rim', chordOffsetCh: 0 },
  ]);
  assert.equal(groups[0].trailingPadCh, 0);

  assert.equal(groups[1].type, 'space');
  assert.equal(groups[1].spaceText, ' ');

  assert.equal(groups[2].type, 'word');
  assert.equal(
    groups[2].parts.map((p) => p.text).join(''),
    'yollarda'
  );
  assert.equal(groups[2].parts[0].chord, 'Dm');
});

test('groupSegmentsIntoWords prevents chord overlap inside short words without splitting the word', () => {
  const [line] = parseChordPro('[F#m7]Sə[Dm]ni [G]sevirəm', 0);
  const groups = groupSegmentsIntoWords(line.segments);

  assert.equal(groups.length, 3);
  assert.equal(groups[0].type, 'word');
  assert.equal(
    groups[0].parts.map((p) => p.text).join(''),
    'Səni'
  );
  assert.equal(groups[0].parts[0].chord, 'F#m7');
  assert.equal(groups[0].parts[0].chordOffsetCh, 0);
  assert.equal(groups[0].parts[1].chord, 'Dm');
  assert.ok(
    groups[0].parts[1].chordOffsetCh > 0,
    'Second chord in short word should shift right to avoid overlapping first chord'
  );
  assert.ok(
    groups[0].trailingPadCh > 0,
    'Trailing pad should be added after the unbroken word so chords do not collide with [G]'
  );
});

test('groupSegmentsIntoWords handles adjacent chords inside a word and trailing chord at end of line', () => {
  const [adjacentLine] = parseChordPro('Gözlə[Am][Dm]rim', 0);
  const adjGroups = groupSegmentsIntoWords(adjacentLine.segments);
  assert.equal(adjGroups.length, 1);
  assert.equal(adjGroups[0].type, 'word');
  assert.equal(
    adjGroups[0].parts.map((p) => p.text).join(''),
    'Gözlərim'
  );
  assert.equal(adjGroups[0].parts[1].chord, 'Am');
  assert.equal(adjGroups[0].parts[2].chord, 'Dm');
  assert.ok(adjGroups[0].parts[2].chordOffsetCh > 0);

  const [trailingLine] = parseChordPro('Gözlərim [Am]', 0);
  const trailingGroups = groupSegmentsIntoWords(trailingLine.segments);
  assert.equal(trailingGroups.length, 3);
  assert.equal(trailingGroups[2].type, 'word');
  assert.equal(trailingGroups[2].parts[0].chord, 'Am');
  assert.ok(trailingGroups[2].trailingPadCh > 0);
});

test('groupSegmentsIntoWords does not add extra space after mid-word chord when next word has no chord', () => {
  const [line] = parseChordPro('Sə[Am]ni sevirəm', 0);
  const groups = groupSegmentsIntoWords(line.segments);
  assert.equal(groups[0].type, 'word');
  assert.equal(groups[0].parts.map((p) => p.text).join(''), 'Səni');
  assert.equal(groups[0].trailingPadCh, 0);
});

test('extractUniqueChords returns unique chords in order of appearance and ignores section headers', () => {
  const sample = '[Giriş]\n[Am] [Dm] [E7] [Am]\n[Bənd 1]\n[Am]Bakı [F]gecələri [Dm]sakit [E7]keçir';
  const chords = extractUniqueChords(sample, 0);
  assert.deepEqual(chords, ['Am', 'Dm', 'E7', 'F']);

  const transposedChords = extractUniqueChords(sample, 2);
  assert.deepEqual(transposedChords, ['Bm', 'Em', 'F#7', 'G']);
});

test('getChordDiagram returns valid 6-string guitar fret configurations', () => {
  const am = getChordDiagram('Am');
  assert.equal(am.frets.length, 6);
  assert.deepEqual(am.frets, [-1, 0, 2, 2, 1, 0]);

  const bbm = getChordDiagram('Bbm');
  assert.equal(bbm.frets.length, 6);
  assert.deepEqual(bbm.frets, [-1, 1, 3, 3, 2, 1]);
});

test('slugifyAz transliterates Azerbaijani characters cleanly', () => {
  assert.equal(slugifyAz('Xəzərin Sahilində'), 'xezerin-sahilinde');
  assert.equal(slugifyAz('Sənə də Qalmaz (Rəşid Behbudov)'), 'sene-de-qalmaz-resid-behbudov');
});

test('MUSICAL_KEY_GROUPS and ALL_MUSICAL_KEYS include sharp/flat keys like G#m, C#m, D#m, A#m, F#, B, Bb', () => {
  for (const requiredKey of ['G#m', 'C#m', 'D#m', 'A#m', 'Bbm', 'Fm', 'Ebm', 'Abm']) {
    assert.ok(
      MUSICAL_KEY_GROUPS.minor.includes(requiredKey as (typeof MUSICAL_KEY_GROUPS.minor)[number]),
      `Expected minor keys to include ${requiredKey}`
    );
    const diagram = getChordDiagram(requiredKey);
    assert.equal(diagram.frets.length, 6);
  }
  for (const requiredMajor of ['C#', 'Db', 'D#', 'Eb', 'F#', 'Gb', 'G#', 'Ab', 'Bb', 'B']) {
    assert.ok(
      MUSICAL_KEY_GROUPS.major.includes(requiredMajor as (typeof MUSICAL_KEY_GROUPS.major)[number]),
      `Expected major keys to include ${requiredMajor}`
    );
    const diagram = getChordDiagram(requiredMajor);
    assert.equal(diagram.frets.length, 6);
  }
  assert.equal(
    ALL_MUSICAL_KEYS.length,
    MUSICAL_KEY_GROUPS.minor.length + MUSICAL_KEY_GROUPS.major.length
  );
});

test('shouldPreferFlatsForKey chooses Bemol (flat) vs Diez (sharp) based on Circle of Fifths and transpose', () => {
  // Flat-preferring keys (major & minor)
  for (const flatKey of ['F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm']) {
    assert.equal(
      shouldPreferFlatsForKey(flatKey),
      true,
      `Expected ${flatKey} to default to Bemol (flats)`
    );
  }

  // Sharp-preferring keys (major & minor)
  for (const sharpKey of ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'C#', 'Am', 'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m']) {
    assert.equal(
      shouldPreferFlatsForKey(sharpKey),
      false,
      `Expected ${sharpKey} to default to Diez (sharps)`
    );
  }

  // Transposed keys adapt naturally
  assert.equal(shouldPreferFlatsForKey('Am', -2), true); // Am -2 -> Gm (flat)
  assert.equal(shouldPreferFlatsForKey('Gm', 2), false); // Gm +2 -> Am (sharp)
  assert.equal(shouldPreferFlatsForKey('C', 5), true); // C +5 -> F (flat)
  assert.equal(shouldPreferFlatsForKey('F', 2), false); // F +2 -> G (sharp)
});
