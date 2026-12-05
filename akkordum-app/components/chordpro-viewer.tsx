'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  parseChordPro,
  extractUniqueChords,
  getEffectiveKey,
  shouldPreferFlatsForKey,
} from '@/lib/chordpro';
import { ChordDiagramCard } from './chord-diagram';
import { ChordProLine } from './chordpro-line';
import { CoverArtwork } from './cover-artwork';
import { Button } from './ui/button';
import {
  ArrowLeft,
  Minus,
  Plus,
  RotateCcw,
  Play,
  Pause,
  Columns2,
  Rows3,
  Copy,
  Check,
  Music,
  Edit3,
} from 'lucide-react';
import { buildArtistPath, buildSongPath } from '@/lib/seo';
import type { SongWithRelations } from '@/src/db/repository';

interface ChordProViewerProps {
  song: SongWithRelations;
  allSongs?: SongWithRelations[];
  onBack?: () => void;
  onSelectArtist?: (artistId: number) => void;
  onEditSong?: (song: SongWithRelations) => void;
}

export function ChordProViewer({
  song,
  allSongs = [],
  onBack,
  onSelectArtist,
  onEditSong,
}: ChordProViewerProps) {
  const [transpose, setTranspose] = useState(0);
  const [accidentalOverride, setAccidentalOverride] = useState<'sharp' | 'flat' | null>(null);
  const [capo, setCapo] = useState(song.capo || 0);

  const preferFlats = useMemo(
    () =>
      accidentalOverride !== null
        ? accidentalOverride === 'flat'
        : shouldPreferFlatsForKey(song.originalKey, transpose),
    [accidentalOverride, song.originalKey, transpose]
  );
  const [fontSize, setFontSize] = useState<'sm' | 'base' | 'lg'>('base');
  const [twoColumns, setTwoColumns] = useState(false);
  const [autoScrollSpeed, setAutoScrollSpeed] = useState(0);
  const [selectedChord, setSelectedChord] = useState<string | null>(null);

  // Auto-scroll loop
  useEffect(() => {
    if (autoScrollSpeed <= 0) return;
    const intervalMs = Math.max(18, 65 - autoScrollSpeed * 12);
    const timer = window.setInterval(() => {
      window.scrollBy({ top: 1, behavior: 'auto' });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [autoScrollSpeed]);

  const parsedLines = useMemo(
    () => parseChordPro(song.chordProContent, transpose, preferFlats),
    [song.chordProContent, transpose, preferFlats]
  );

  const uniqueChords = useMemo(
    () => extractUniqueChords(song.chordProContent, transpose, preferFlats),
    [song.chordProContent, transpose, preferFlats]
  );

  const effectiveKey = useMemo(
    () => getEffectiveKey(song.originalKey, transpose, preferFlats),
    [song.originalKey, transpose, preferFlats]
  );

  const soundingKeyWithCapo = useMemo(
    () => getEffectiveKey(song.originalKey, transpose + capo, preferFlats),
    [song.originalKey, transpose, capo, preferFlats]
  );


  const lyricFontSizeClass =
    fontSize === 'sm'
      ? 'text-sm leading-relaxed'
      : fontSize === 'lg'
      ? 'text-lg leading-relaxed'
      : 'text-base leading-relaxed';

  const chordFontSizeClass =
    fontSize === 'sm'
      ? 'text-xs'
      : fontSize === 'lg'
      ? 'text-base'
      : 'text-sm';

  const chordRowPaddingClass =
    fontSize === 'sm'
      ? 'pt-6'
      : fontSize === 'lg'
      ? 'pt-8'
      : 'pt-7';

  return (
    <div className="space-y-6">
      {/* Top Navigation & Clean Song Header with iTunes Cover Artwork */}
      <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-stone-100 dark:border-stone-800">
          <div className="flex items-center gap-3">
            {onBack && (
              <Button
                variant="outline"
                size="sm"
                onClick={onBack}
                aria-label="Siyahıya qayıt"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Mahnılara Qayıt</span>
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {onEditSong && (
              <Button
                variant="secondary"
                size="sm"
                onClick={() => onEditSong(song)}
                aria-label="Mahnını redaktə et"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Redaktə Et</span>
              </Button>
            )}
          </div>
        </div>

        {/* Cover Artwork + Title, Artist, Key & Strumming Summary */}
        <div className="pt-5 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-center gap-5 sm:gap-6">
            <CoverArtwork
              src={song.coverUrl || song.albumCoverUrl || song.artistCoverUrl}
              fallbackSrcs={[song.albumCoverUrl, song.artistCoverUrl]}
              alt={song.title}
              variant="song"
              size="xl"
              className="shadow-sm"
            />
            <div className="space-y-2">
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-950 dark:text-stone-50 text-balance">
                {song.title}
              </h1>
              <div className="flex flex-wrap items-center gap-2.5 text-sm text-stone-600 dark:text-stone-300">
                <Link
                  href={buildArtistPath({
                    id: song.artistId,
                    name: song.artistName,
                    slug: song.artistSlug,
                  })}
                  onClick={(e) => {
                    if (onSelectArtist && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                      // Allow real navigation to /artist/[slug] for SEO & shareable URLs
                    }
                  }}
                  className="inline-flex items-center gap-2.5 font-semibold text-amber-600 dark:text-amber-400 hover:underline"
                >
                  <CoverArtwork
                    src={song.artistCoverUrl || song.coverUrl}
                    fallbackSrcs={[song.coverUrl, song.albumCoverUrl]}
                    alt={song.artistName}
                    variant="artist"
                    size="xs"
                    className="w-7 h-7"
                  />
                  <span>{song.artistName}</span>
                </Link>
                {song.albumTitle && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="text-stone-500 dark:text-stone-400">{song.albumTitle}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          {/* Essential Musical Metadata Strip */}
          <div className="flex flex-wrap items-center gap-6 sm:gap-8 pt-4 lg:pt-0 border-t lg:border-t-0 border-stone-100 dark:border-stone-800">
            <div>
              <div className="text-xs text-stone-500 dark:text-stone-400">Tonallıq</div>
              <div
                data-testid="current-effective-key"
                className="font-mono text-base font-bold text-amber-600 dark:text-amber-400 tabular-nums"
              >
                {effectiveKey}
                {transpose !== 0 && (
                  <span className="ml-1.5 text-xs font-normal text-stone-500">
                    ({transpose > 0 ? `+${transpose}` : transpose})
                  </span>
                )}
              </div>
            </div>

            {capo > 0 && (
              <div>
                <div className="text-xs text-stone-500 dark:text-stone-400">Kapo</div>
                <div className="font-mono text-base font-semibold text-stone-900 dark:text-stone-100 tabular-nums">
                  {capo}. Pərdə ({soundingKeyWithCapo})
                </div>
              </div>
            )}

            <div>
              <div className="text-xs text-stone-500 dark:text-stone-400">Ritm</div>
              <div className="font-mono text-base font-bold tracking-wider text-amber-600 dark:text-amber-400">
                {song.rhythmPattern}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Control Toolbar (Transpose, Capo, Auto-Scroll, Font, Columns) */}
      <div
        role="region"
        aria-label="Akkord transpoze və oxucu alətləri"
        className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/90 dark:bg-stone-900/90 p-4 flex flex-wrap items-center justify-between gap-4"
      >
        {/* Transpose Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-stone-600 dark:text-stone-400 mr-1">
            Ton dəyişdir:
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTranspose((prev) => prev - 1)}
            aria-label="Tonallığı yarım ton aşağı sal (-1)"
          >
            <Minus className="w-3.5 h-3.5" />
            <span>-1</span>
          </Button>
          <span
            data-testid="transpose-value"
            className="font-mono text-sm font-bold px-2.5 py-1 rounded-lg bg-white dark:bg-stone-950 border border-stone-200 dark:border-stone-800 text-stone-900 dark:text-stone-100 tabular-nums min-w-[68px] text-center"
          >
            {transpose === 0 ? 'Orijinal' : transpose > 0 ? `+${transpose}` : transpose}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTranspose((prev) => prev + 1)}
            aria-label="Tonallığı yarım ton yuxarı qaldır (+1)"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>+1</span>
          </Button>
          {transpose !== 0 && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setTranspose(0);
                setAccidentalOverride(null);
              }}
              aria-label="Transpozeni sıfırla"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Sıfırla</span>
            </Button>
          )}

          {/* Sharp / Flat Toggle (defaults automatically based on song key) */}
          <div className="flex items-center rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 p-0.5 ml-1">
            <button
              type="button"
              aria-pressed={!preferFlats}
              onClick={() => setAccidentalOverride('sharp')}
              className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                !preferFlats
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              ♯ Diez
            </button>
            <button
              type="button"
              aria-pressed={preferFlats}
              onClick={() => setAccidentalOverride('flat')}
              className={`px-2.5 py-1 text-xs font-mono font-semibold rounded-md transition-colors cursor-pointer ${
                preferFlats
                  ? 'bg-amber-500 text-stone-950'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              ♭ Bemol
            </button>
          </div>
        </div>

        {/* Capo, Auto-Scroll & View Controls */}
        <div className="flex flex-wrap items-center gap-3">
          {/* Capo Selector */}
          <div className="flex items-center gap-1.5">
            <label
              htmlFor="capo-select"
              className="text-xs font-medium text-stone-600 dark:text-stone-400 whitespace-nowrap"
            >
              Kapo:
            </label>
            <select
              id="capo-select"
              value={capo}
              onChange={(e) => setCapo(Number(e.target.value))}
              className="h-8 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 px-2.5 text-xs font-mono text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
            >
              <option value={0}>Yoxdur</option>
              {[1, 2, 3, 4, 5, 6, 7].map((fret) => (
                <option key={fret} value={fret}>
                  {fret}. Pərdə
                </option>
              ))}
            </select>
          </div>

          {/* Auto-Scroll Control */}
          <div className="flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 p-0.5">
            <button
              type="button"
              onClick={() => setAutoScrollSpeed((s) => (s > 0 ? 0 : 1))}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                autoScrollSpeed > 0
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-900'
              }`}
            >
              {autoScrollSpeed > 0 ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>Avto-Skrol</span>
            </button>
            {[1, 2, 3].map((spd) => (
              <button
                key={spd}
                type="button"
                onClick={() => setAutoScrollSpeed(spd)}
                className={`px-2 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer tabular-nums ${
                  autoScrollSpeed === spd
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950 font-bold'
                    : 'text-stone-500 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>

          {/* Font Size Control */}
          <div className="flex items-center rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-950 p-0.5">
            {(['sm', 'base', 'lg'] as const).map((sz, i) => (
              <button
                key={sz}
                type="button"
                onClick={() => setFontSize(sz)}
                aria-label={`Şrift ölçüsü ${sz}`}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors cursor-pointer ${
                  fontSize === sz
                    ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950 font-semibold'
                    : 'text-stone-600 dark:text-stone-400'
                }`}
              >
                {i === 0 ? 'A-' : i === 1 ? 'A' : 'A+'}
              </button>
            ))}
          </div>

          {/* 1 / 2 Column Toggle */}
          <Button
            variant="outline"
            size="sm"
            onClick={() => setTwoColumns((prev) => !prev)}
            className="hidden md:inline-flex"
            aria-label={twoColumns ? 'Bir sütunlu görünüş' : 'İki sütunlu görünüş'}
          >
            {twoColumns ? <Rows3 className="w-3.5 h-3.5" /> : <Columns2 className="w-3.5 h-3.5" />}
            <span>{twoColumns ? '1 Sütun' : '2 Sütun'}</span>
          </Button>
        </div>
      </div>

      {/* Main Content Split: Lyrics Sheet + Guitar Fretboard Diagrams */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 8 Columns: Rendered Song Sheet */}
        <div
          data-testid="chordpro-sheet"
          className={`lg:col-span-8 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 sm:p-8 shadow-xs ${
            twoColumns ? 'md:columns-2 md:gap-10' : ''
          }`}
        >
          <div className="space-y-1.5">
            {parsedLines.map((line, lineIdx) => (
              <ChordProLine
                key={`line-${lineIdx}`}
                line={line}
                lyricFontSizeClass={lyricFontSizeClass}
                chordFontSizeClass={chordFontSizeClass}
                chordRowPaddingClass={chordRowPaddingClass}
                selectedChord={selectedChord}
                onSelectChord={(chord) =>
                  setSelectedChord((prev) => (prev === chord ? null : chord))
                }
              />
            ))}
          </div>
        </div>

        {/* Right 4 Columns: Interactive Guitar Chord Diagrams */}
        <div className="lg:col-span-4 space-y-6">
          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                  <Music className="w-4 h-4 text-amber-500" />
                  <span>Mahnının Akkordları</span>
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  Akkorda klikləyərək mətndəki yerini işarələyin
                </p>
              </div>
              {selectedChord && (
                <button
                  type="button"
                  onClick={() => setSelectedChord(null)}
                  className="text-xs text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  Təmizlə
                </button>
              )}
            </div>

            {uniqueChords.length === 0 ? (
              <p className="text-sm text-stone-500">Bu mahnıda akkord tapılmadı.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
                {uniqueChords.map((chord) => (
                  <ChordDiagramCard
                    key={chord}
                    chord={chord}
                    active={selectedChord === chord}
                    onSelect={(c) =>
                      setSelectedChord((prev) => (prev === c ? null : c))
                    }
                  />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related Songs Internal Linking Section for Discovery & SEO */}
      {(() => {
        const sameArtistSongs = allSongs.filter(
          (s) => s.id !== song.id && s.artistId === song.artistId
        );
        const otherPopularSongs = allSongs
          .filter((s) => s.id !== song.id && s.artistId !== song.artistId)
          .slice(0, Math.max(0, 6 - sameArtistSongs.length));
        const relatedSongs = [...sameArtistSongs.slice(0, 6), ...otherPopularSongs].slice(0, 6);
        if (relatedSongs.length === 0) return null;
        return (
          <section className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {sameArtistSongs.length > 0
                  ? `${song.artistName} və Digər Mahnı Akkordları`
                  : 'Digər Populyar Mahnı Akkordları'}
              </h2>
              <Link
                href={buildArtistPath({
                  id: song.artistId,
                  name: song.artistName,
                  slug: song.artistSlug,
                })}
                className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline shrink-0"
              >
                Bütün {song.artistName} mahnıları →
              </Link>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {relatedSongs.map((rel) => (
                <Link
                  key={rel.id}
                  href={buildSongPath(rel, allSongs)}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-stone-200/80 dark:border-stone-800 px-3.5 py-2.5 hover:border-amber-400 dark:hover:border-amber-500/60 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-stone-900 dark:text-stone-100 truncate group-hover:text-amber-600 dark:group-hover:text-amber-400">
                      {rel.title}
                    </div>
                    <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                      {rel.artistName}
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-amber-600 dark:text-amber-400 shrink-0">
                    {rel.originalKey}
                  </span>
                </Link>
              ))}
            </div>
          </section>
        );
      })()}
    </div>
  );
}
