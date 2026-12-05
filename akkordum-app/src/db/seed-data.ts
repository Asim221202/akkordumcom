export interface SeedArtist {
  name: string;
  slug: string;
  genre: string;
  bio: string;
  coverUrl: string;
}

export interface SeedAlbum {
  title: string;
  artistSlug: string;
  releaseYear: number;
  coverUrl: string;
}

export interface SeedSong {
  title: string;
  slug: string;
  artistSlug: string;
  albumTitle: string;
  coverUrl: string;
  originalKey: string;
  capo: number;
  tempo: number;
  timeSignature: string;
  rhythmPattern: string;
  difficulty: string;
  isFeatured: boolean;
  viewsCount: number;
  chordProContent: string;
}

export const INITIAL_ARTISTS: SeedArtist[] = [
  {
    name: 'Yuxu Qrupu',
    slug: 'yuxu-qrupu',
    genre: 'Azərbaycan Rok',
    bio: 'Sumqayıtda yaranmış əfsanəvi Azərbaycan rok qrupu. "Xəzərin Sahilində" və "Ölümə Çarə Yox" albomları ilə tanınır.',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/6d503343870b179875cfa36725897c0f/1000x1000-000000-80-0-0.jpg',
  },
  {
    name: 'Rəşid Behbudov',
    slug: 'resid-behbudov',
    genre: 'Klassik Estrada / Retro',
    bio: 'Azərbaycan musiqi tarixinin ən görkəmli lirik tenorlarından biri, SSRİ Xalq artisti.',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/806867413b1bf557f3edd39eb2ee9d7e/1000x1000-000000-80-0-0.jpg',
  },
  {
    name: 'Qara Dərviş',
    slug: 'qara-dervis',
    genre: 'Alternativ Rok / Akustik',
    bio: 'Müasir Azərbaycan alternativ rok və akustik musiqi səhnəsinin aparıcı ifaçı və bəstəkarlarından biri.',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/3bf8b4d578126424ca520fc2a06d8ebe/1000x1000-000000-80-0-0.jpg',
  },
  {
    name: 'Miri Yusif',
    slug: 'miri-yusif',
    genre: 'Pop / Soul / Akustik',
    bio: 'Azərbaycanın Xalq artisti, ruh yüksəkliyi yaradan akustik və estrada mahnılarının müəllifi.',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/e0eb868a6426922cec3d4107fc247081/1000x1000-000000-80-0-0.jpg',
  },
  {
    name: 'Müslüm Maqomayev',
    slug: 'muslum-maqomayev',
    genre: 'Klassik Estrada',
    bio: 'Dünya şöhrətli Azərbaycan opera və estrada müğənnisi, bəstəkar və Xalq artisti.',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/cfbd60d91adc1419b910d0f3975499bc/1000x1000-000000-80-0-0.jpg',
  },
  {
    name: 'Xalq Mahnıları',
    slug: 'xalq-mahnilari',
    genre: 'Milli Folklor / Akustik',
    bio: 'Əsrlərin sınağından keçmiş qədim Azərbaycan xalq mahnılarının gitara və akustik aranjimanları.',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/3f/c8/06/3fc8062b-2691-d85f-4e35-0c99fa70fa37/mzi.qhzxitmm.jpg/600x600bb.jpg',
  },
];

export const INITIAL_ALBUMS: SeedAlbum[] = [
  {
    title: 'Xəzərin Sahilində',
    artistSlug: 'yuxu-qrupu',
    releaseYear: 1993,
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/6d503343870b179875cfa36725897c0f/1000x1000-000000-80-0-0.jpg',
  },
  {
    title: 'Qızıl Fond Klassikləri',
    artistSlug: 'resid-behbudov',
    releaseYear: 1965,
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/dd/72/3c/dd723c3c-8604-a070-a245-0f9f071cd8fc/cover.jpg/600x600bb.jpg',
  },
  {
    title: 'Məktub (Akustik Sessiya)',
    artistSlug: 'qara-dervis',
    releaseYear: 2018,
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/be/b8/9a/beb89a01-ae0c-6f42-eb0a-9b5a175dfb94/artwork.jpg/600x600bb.jpg',
  },
  {
    title: 'Ağ Qarğa',
    artistSlug: 'miri-yusif',
    releaseYear: 2015,
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/72/b7/88/72b7884e-1239-2cc2-1569-3c5052bcb9e6/3616554417019.jpg/600x600bb.jpg',
  },
  {
    title: 'Odlar Yurdu',
    artistSlug: 'muslum-maqomayev',
    releaseYear: 1974,
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/56/4f/5b/564f5bbc-334e-8524-b86a-40c9cd8f0e5e/cover.jpg/600x600bb.jpg',
  },
  {
    title: 'Azərbaycan İnciləri',
    artistSlug: 'xalq-mahnilari',
    releaseYear: 1980,
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/3f/c8/06/3fc8062b-2691-d85f-4e35-0c99fa70fa37/mzi.qhzxitmm.jpg/600x600bb.jpg',
  },
];

export const INITIAL_SONGS: SeedSong[] = [
  {
    title: 'Xəzərin Sahilində',
    slug: 'xezerin-sahilinde',
    artistSlug: 'yuxu-qrupu',
    albumTitle: 'Xəzərin Sahilində',
    coverUrl:
      'https://cdn-images.dzcdn.net/images/artist/6d503343870b179875cfa36725897c0f/1000x1000-000000-80-0-0.jpg',
    originalKey: 'Am',
    capo: 0,
    tempo: 108,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Asan',
    isFeatured: true,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Am]   [Dm]   [G]   [C]   [E7]

[Bənd 1]
[Am]Gözlərim [Dm]yollarda qalıb bu axşam,
[G]Dalğalar sahilə [C]pıçıldayır [E7]səni.
[Am]Qağayılar [Dm]uçur dumanlı göydə,
[F]Xəzərin küləyi [E7]oxşayır [Am]məni.

{soc}
[Am]Xəzərin [Dm]sahilində,
[G]İzlərin qalıb [C]qumlar [E7]üstündə.
[Am]Qayıt gəl [Dm]bu axşam yenə,
[F]Sənsiz darıxır [E7]bu şəhər, [Am]dəniz.
{eoc}

[Bənd 2]
[Am]Axşam düşür, [Dm]bakı çıraqban olur,
[G]Sahil boyu [C]addımlayıram [E7]tənha.
[Am]Hər dalğa [Dm]bir xatirə gətirir,
[F]Unutmaq olmur [E7]o ötən [Am]günü.`,
  },
  {
    title: 'Sənə də Qalmaz',
    slug: 'sene-de-qalmaz',
    artistSlug: 'resid-behbudov',
    albumTitle: 'Qızıl Fond Klassikləri',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/dd/72/3c/dd723c3c-8604-a070-a245-0f9f071cd8fc/cover.jpg/600x600bb.jpg',
    originalKey: 'Dm',
    capo: 0,
    tempo: 92,
    timeSignature: '6/8',
    rhythmPattern: '↓ ↑ ↓ ↑ ↓ ↑',
    difficulty: 'Orta',
    isFeatured: true,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Dm]   [Gm]   [A7]   [Dm]

[Bənd 1]
[Dm]Könlüm sənin [Gm]əsirin,
[C]Qəlbim səninlə [F]vurar, [A7]yar.
[Dm]Eləmə naz, [Gm]gəl insafa,
[A7]Bu gözəllik sənə də [Dm]qalmaz.

{soc}
[Gm]Bu dünyamız [Dm]vəfasızdır,
[A7]Köçən gedər, gələn [Dm]qalmaz.
[Gm]İnan mənə, [Dm]vəfalı ol,
[A7]Bu gözəllik sənə də [Dm]qalmaz.
{eoc}

[Bənd 2]
[Dm]Baxçada gül [Gm]açanda,
[C]Bülbül fəğan [F]edəndə, [A7]yar.
[Dm]Gənclik gedər [Gm]bir quş kimi,
[A7]Bu təravət sənə də [Dm]qalmaz.`,
  },
  {
    title: 'Yağmur (Akustik)',
    slug: 'yagmur-akustik',
    artistSlug: 'qara-dervis',
    albumTitle: 'Məktub (Akustik Sessiya)',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/42/4c/b9/424cb968-0ef7-1940-d47f-7603ad242875/artwork.jpg/600x600bb.jpg',
    originalKey: 'Em',
    capo: 2,
    tempo: 84,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↓ ↑',
    difficulty: 'Orta',
    isFeatured: true,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Em]   [C]   [G]   [D]

[Bənd 1]
[Em]Pəncərəmdə [C]damcılar süzülür səssiz,
[G]Küçələrdə [D]payızın nəfəsi var.
[Em]Sənin səsin [C]uzaqlardan gəlir yenə,
[Am]Qaranlıqda [B7]bir ümid işığı [Em]yanar.

{soc}
[Em]Yağ, ey yağmur, [C]yu apar kədərimi,
[G]Islat bu [D]tənha küçələri.
[Em]Danış mənə [C]uzaq xatirələrdən,
[Am]Sabaha çıxar [B7]bu gecəni, [Em]yağmur.
{eoc}

[Bənd 2]
[Em]Kölgələr uzanır [C]küçə fənərində,
[G]Külək vərəqləyir [D]köhnə məktubu.
[Em]Hər sətirdə [C]bir ömür gizlənib sanki,
[Am]Unudulmur [B7]ilk baxışın [Em]ovsunu.`,
  },
  {
    title: 'Bağışla',
    slug: 'bagisla',
    artistSlug: 'miri-yusif',
    albumTitle: 'Ağ Qarğa',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/72/b7/88/72b7884e-1239-2cc2-1569-3c5052bcb9e6/3616554417019.jpg/600x600bb.jpg',
    originalKey: 'Am',
    capo: 3,
    tempo: 98,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Asan',
    isFeatured: false,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Am]   [F]   [C]   [G]

[Bənd 1]
[Am]Bəlkə də gecdir [F]indi danışmağa,
[C]Sözlər kifayət [G]etmir anlatmağa.
[Am]Yollar ayrıldı, [F]zaman dayanmadı,
[Dm]Ürək yenə də [E7]səni unutmadı.

{soc}
[Am]Bağışla məni, [F]əgər incitdimsə,
[C]Səssiz-səmirsiz [G]çıxıb getdimsə.
[Am]Hər şeyə rəğmən [F]adın qəlbimdədir,
[Dm]Son nəfəsimdə [E7]duam səninlədir, [Am]yar.
{eoc}

[Bənd 2]
[Am]Payız yarpağı [F]tək saraldı ümidlər,
[C]Ancaq sönmədi [G]içimdəki izlər.
[Am]Bir gün qarşılaşsaq [F]tanış döngədə,
[Dm]Təbəssüm et [E7]ötən günlərə [Am]görə.`,
  },
  {
    title: 'Sarı Gəlin (Gitara Aranjimanı)',
    slug: 'sari-gelin',
    artistSlug: 'xalq-mahnilari',
    albumTitle: 'Azərbaycan İnciləri',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/3f/c8/06/3fc8062b-2691-d85f-4e35-0c99fa70fa37/mzi.qhzxitmm.jpg/600x600bb.jpg',
    originalKey: 'Am',
    capo: 0,
    tempo: 76,
    timeSignature: '3/4',
    rhythmPattern: '↓ ↑ ↓ ↑',
    difficulty: 'Asan',
    isFeatured: true,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Am]   [G]   [F]   [E7]   [Am]

[Bənd 1]
[Am]Saçın ucun [G]hörməzlər,
[F]Gülü sulu [E7]dərməzlər,
[Am]Sarı [G]gəlin.

{soc}
[C]Bu sevda [G]nə sevdadır,
[Dm]Səni mənə [Am]verməzlər.
[F]Neynim, [G]aman, [E7]aman,
[F]Neynim, [G]aman, [Am]aman,
[Dm]Sarı [E7]gəlin, [Am]aman.
{eoc}

[Bənd 2]
[Am]Bu dərənin [G]uzunu,
[F]Çoban qaytar [E7]quzunu,
[Am]Sarı [G]gəlin.`,
  },
  {
    title: 'Azərbaycan',
    slug: 'azerbaycan-muslum-maqomayev',
    artistSlug: 'muslum-maqomayev',
    albumTitle: 'Odlar Yurdu',
    coverUrl:
      'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/a1/39/6a/a1396a27-f5e0-99f5-9a6f-36747c1a58b6/0.jpg/600x600bb.jpg',
    originalKey: 'Em',
    capo: 0,
    tempo: 112,
    timeSignature: '4/4',
    rhythmPattern: '↓ ↓ ↑ ↑ ↓ ↑',
    difficulty: 'Çətin',
    isFeatured: false,
    viewsCount: 0,
    chordProContent: `[Giriş]
[Em]   [Am]   [B7]   [Em]

[Bənd 1]
[Em]Çox keçmişəm bu dağlardan,
[Am]Durna gözlü [D]bulaqlardan,
[G]Eşitmişəm [C]uzaqlardan,
[Am]Sakit axan [B7]Arazları,
[Em]Sınamışam [B7]dostu, [Em]yarı.

{soc}
[Em]El bilir ki, [Am]sən mənimsən,
[D]Yurdum, yuvam, [G]məskənimsən,
[C]Anam, doğma [Am]vətənimsən!
[F#7]Ayrılarmı [B7]könül candan?
[Am]Azərbaycan, [B7]Azər[Em]baycan!
{eoc}`,
  },
];
