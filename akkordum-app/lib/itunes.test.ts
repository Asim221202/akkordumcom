import test from 'node:test';
import assert from 'node:assert/strict';
import {
  upgradeItunesArtworkUrl,
  cleanSearchTerm,
  buildItunesSearchQuery,
  rankItunesResults,
  doesArtistMatch,
  doesTitleMatch,
  computeFuzzySearchScore,
} from './itunes.ts';

test('upgradeItunesArtworkUrl upgrades 100x100bb.jpg to 600x600bb.jpg', () => {
  const raw =
    'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/12/34/56/100x100bb.jpg';
  const upgraded = upgradeItunesArtworkUrl(raw, 600);
  assert.equal(
    upgraded,
    'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/12/34/56/600x600bb.jpg'
  );
  assert.equal(upgradeItunesArtworkUrl(''), '');
  assert.equal(upgradeItunesArtworkUrl(null), '');
});

test('cleanSearchTerm strips parenthetical and bracketed descriptors', () => {
  assert.equal(cleanSearchTerm('Yağmur (Akustik)'), 'Yağmur');
  assert.equal(cleanSearchTerm('Sarı Gəlin (Gitara Aranjimanı)'), 'Sarı Gəlin');
});

test('buildItunesSearchQuery combines cleaned artist and title or album', () => {
  assert.equal(
    buildItunesSearchQuery({
      artist: 'Miri Yusif',
      title: 'Bağışla (Akustik)',
    }),
    'Miri Yusif Bağışla'
  );
  assert.equal(
    buildItunesSearchQuery({
      artist: 'Qara Dərviş',
      album: 'Məktub (Akustik Sessiya)',
    }),
    'Qara Dərviş Məktub'
  );
});

test('doesArtistMatch and doesTitleMatch handle Azerbaijani diacritics and transliterations accurately', () => {
  assert.equal(doesArtistMatch('Rashid Beibutov', 'Rəşid Behbudov'), true);
  assert.equal(doesArtistMatch('Muslim Magomayev', 'Müslüm Maqomayev'), true);
  assert.equal(doesArtistMatch('Yuxu', 'Yuxu Qrupu'), true);
  assert.equal(doesArtistMatch('Completely Different Singer', 'Miri Yusif'), false);
  assert.equal(doesTitleMatch('Bagisla', 'Bağışla'), true);
  assert.equal(doesTitleMatch('Xezan', 'Xəzan'), true);
  assert.equal(doesTitleMatch('Unrelated Track', 'Xəzan'), false);
});

test('computeFuzzySearchScore matches diacritic-free, reversed-word, and typo queries like xezerin sahilinde', () => {
  const xezerSong = {
    title: 'Xəzərin Sahilində',
    artistName: 'Yuxu Qrupu',
    albumTitle: 'Xəzərin Sahilində',
    lyrics: '[Am]Gözlərim [Dm]yollarda qalıb bu axşam, [G]Dalğalar sahilə [C]pıçıldayır [E7]səni.',
  };

  assert.ok(computeFuzzySearchScore('xezerin sahilinde', xezerSong) >= 100);
  assert.ok(computeFuzzySearchScore('sahilinde xezerin', xezerSong) > 0);
  assert.ok(computeFuzzySearchScore('xezern sahilnde', xezerSong) > 0);
  assert.ok(computeFuzzySearchScore('yuxu xezerin', xezerSong) > 0);
  assert.ok(computeFuzzySearchScore('dalgalar sahile', xezerSong) > 0);
  assert.equal(computeFuzzySearchScore('tamamile basqa mahni', xezerSong), 0);
});

test('rankItunesResults filters out unrelated artists and deduplicates artwork URLs', () => {
  const sampleItems = [
    {
      trackId: 1,
      artistName: 'Other Artist',
      trackName: 'Random Song',
      collectionName: 'Random Album',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg',
      releaseDate: '2020-01-01T00:00:00Z',
    },
    {
      trackId: 2,
      artistName: 'Miri Yusif',
      trackName: 'Bagisla',
      collectionName: 'Ag Qarga',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/MiriYusif/100x100bb.jpg',
      releaseDate: '2015-05-10T00:00:00Z',
    },
    {
      trackId: 3,
      artistName: 'Miri Yusif',
      trackName: 'Bagisla (Live)',
      collectionName: 'Ag Qarga',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/MiriYusif/100x100bb.jpg',
      releaseDate: '2015-05-10T00:00:00Z',
    },
  ];

  const ranked = rankItunesResults(sampleItems, {
    artist: 'Miri Yusif',
    title: 'Bağışla',
  });

  assert.equal(ranked.length, 1); // Other Artist is filtered out and duplicate Miri Yusif URL is deduplicated
  assert.equal(ranked[0].artistName, 'Miri Yusif');
  assert.equal(ranked[0].releaseYear, 2015);
  assert.match(ranked[0].artworkUrl, /600x600bb\.jpg$/);
});

test('upgradeItunesArtworkUrl forces https and rankItunesResults ranks unified term queries by relevance', () => {
  const httpRaw = 'http://is1-ssl.mzstatic.com/image/thumb/Music/100x100bb.jpg';
  assert.equal(
    upgradeItunesArtworkUrl(httpRaw, 600),
    'https://is1-ssl.mzstatic.com/image/thumb/Music/600x600bb.jpg'
  );

  const items = [
    {
      trackId: 10,
      artistName: 'Selçuk Balcı',
      trackName: 'Anlatamam Derdumi',
      collectionName: 'Mila',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Other/100x100bb.jpg',
    },
    {
      trackId: 11,
      artistName: 'Duman',
      trackName: 'Yürekten',
      collectionName: 'Darmaduman',
      artworkUrl100: 'https://is1-ssl.mzstatic.com/image/thumb/Duman/100x100bb.jpg',
    },
  ];

  const ranked = rankItunesResults(items, { term: 'Duman Yürekten' });
  assert.equal(ranked[0].artistName, 'Duman');
  assert.equal(ranked[0].title, 'Yürekten');
});

test('doesTitleMatch matches cross-language Azerbaijani/Turkish phonetic variants (ayriliq <-> ayrilik)', () => {
  assert.equal(doesTitleMatch('Ayrılık', 'Ayrılıq'), true);
});
