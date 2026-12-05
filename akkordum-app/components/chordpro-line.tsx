'use client';

import React from 'react';
import { groupSegmentsIntoWords, type ParsedChordProLine } from '@/lib/chordpro';

const LEFT_CH_CLASSES = [
  'left-0',
  'left-[1ch]',
  'left-[2ch]',
  'left-[3ch]',
  'left-[4ch]',
  'left-[5ch]',
  'left-[6ch]',
  'left-[7ch]',
  'left-[8ch]',
  'left-[9ch]',
  'left-[10ch]',
  'left-[12ch]',
] as const;

const PR_CH_CLASSES = [
  '',
  'pr-[1ch]',
  'pr-[2ch]',
  'pr-[3ch]',
  'pr-[4ch]',
  'pr-[5ch]',
  'pr-[6ch]',
  'pr-[7ch]',
  'pr-[8ch]',
  'pr-[9ch]',
  'pr-[10ch]',
  'pr-[12ch]',
] as const;

function getLeftChClass(offsetCh: number): string {
  if (offsetCh <= 0) return LEFT_CH_CLASSES[0];
  const steps = Math.ceil(offsetCh);
  if (steps >= 11) return LEFT_CH_CLASSES[LEFT_CH_CLASSES.length - 1];
  return LEFT_CH_CLASSES[Math.min(steps, LEFT_CH_CLASSES.length - 1)];
}

function getTrailingPadClass(padCh: number): string {
  if (padCh <= 0) return PR_CH_CLASSES[0];
  const steps = Math.ceil(padCh);
  if (steps >= 11) return PR_CH_CLASSES[PR_CH_CLASSES.length - 1];
  return PR_CH_CLASSES[Math.min(steps, PR_CH_CLASSES.length - 1)];
}

export interface ChordProLineProps {
  line: ParsedChordProLine;
  lyricFontSizeClass: string;
  chordFontSizeClass: string;
  chordRowPaddingClass: string;
  selectedChord?: string | null;
  onSelectChord?: (chord: string) => void;
  compact?: boolean;
}

export function ChordProLine({
  line,
  lyricFontSizeClass,
  chordFontSizeClass,
  chordRowPaddingClass,
  selectedChord = null,
  onSelectChord,
  compact = false,
}: ChordProLineProps) {
  if (line.type === 'empty') {
    return <div className={compact ? 'h-3' : 'h-4'} />;
  }

  if (line.type === 'section') {
    return (
      <div className={compact ? 'pt-2' : 'pt-4 pb-1 break-inside-avoid'}>
        <span className="text-xs font-mono font-bold uppercase tracking-wider text-stone-400 dark:text-stone-500">
          [{line.sectionLabel}]
        </span>
      </div>
    );
  }

  if (line.type === 'chords-only') {
    return (
      <div
        className={`flex flex-wrap items-center ${
          compact ? 'gap-2.5 py-1' : 'gap-4 py-1.5 break-inside-avoid'
        }`}
      >
        {line.segments.map((seg, segIdx) =>
          seg.chord ? (
            onSelectChord ? (
              <button
                key={`seg-${segIdx}`}
                type="button"
                onClick={() => onSelectChord(seg.chord!)}
                className={`font-mono ${chordFontSizeClass} font-bold px-2 py-0.5 rounded transition-colors cursor-pointer ${
                  selectedChord === seg.chord
                    ? 'bg-amber-500 text-stone-950'
                    : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/15'
                }`}
              >
                {seg.chord}
              </button>
            ) : (
              <span
                key={`seg-${segIdx}`}
                className={`font-mono ${chordFontSizeClass} font-bold text-amber-600 dark:text-amber-400`}
              >
                {seg.chord}
              </span>
            )
          ) : null
        )}
      </div>
    );
  }

  const groups = groupSegmentsIntoWords(line.segments);
  const hasChords = line.segments.some((seg) => Boolean(seg.chord));

  return (
    <div
      data-testid="chordpro-lyric-line"
      className={`${lyricFontSizeClass} leading-relaxed text-stone-900 dark:text-stone-100 whitespace-pre-wrap break-inside-avoid rounded-xl transition-colors ${
        compact ? 'py-0.5' : 'py-1'
      } ${
        !compact && line.isChorus
          ? 'bg-stone-50 dark:bg-stone-800/35 px-3.5 py-2 my-1'
          : ''
      }`}
    >
      {groups.map((group, gIdx) => {
        if (group.type === 'space') {
          if (!group.spaceChord) {
            return <React.Fragment key={`sp-${gIdx}`}>{group.spaceText}</React.Fragment>;
          }

          const isHighlighted = selectedChord === group.spaceChord;
          const padClass = getTrailingPadClass(group.trailingPadCh);

          return (
            <span
              key={`sp-${gIdx}`}
              className={`inline-block whitespace-pre align-baseline ${
                hasChords ? chordRowPaddingClass : ''
              } ${padClass}`}
            >
              <span className="relative inline-block w-0 h-[1.15em] align-baseline select-none">
                {onSelectChord ? (
                  <button
                    type="button"
                    onClick={() => onSelectChord(group.spaceChord!)}
                    className={`absolute bottom-full left-0 mb-0.5 whitespace-nowrap font-mono ${chordFontSizeClass} font-bold leading-none px-1 py-0.5 rounded transition-colors cursor-pointer ${
                      isHighlighted
                        ? 'bg-amber-500 text-stone-950'
                        : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/15'
                    }`}
                  >
                    {group.spaceChord}
                  </button>
                ) : (
                  <span
                    className={`absolute bottom-full left-0 mb-0.5 whitespace-nowrap font-mono ${chordFontSizeClass} font-bold leading-none text-amber-600 dark:text-amber-400`}
                  >
                    {group.spaceChord}
                  </span>
                )}
              </span>
              {group.spaceText}
            </span>
          );
        }

        const padClass = getTrailingPadClass(group.trailingPadCh);

        return (
          <span
            key={`word-${gIdx}`}
            data-testid="chordpro-word"
            className={`inline-block whitespace-nowrap align-baseline ${
              hasChords ? chordRowPaddingClass : ''
            } ${padClass}`}
          >
            {group.parts.map((part, pIdx) => {
              const isHighlighted = Boolean(part.chord && selectedChord === part.chord);
              const leftClass = getLeftChClass(part.chordOffsetCh);

              return (
                <React.Fragment key={`part-${pIdx}`}>
                  {part.chord && (
                    <span className="relative inline-block w-0 h-[1.15em] align-baseline select-none">
                      {onSelectChord ? (
                        <button
                          type="button"
                          onClick={() => onSelectChord(part.chord!)}
                          className={`absolute bottom-full ${leftClass} mb-0.5 whitespace-nowrap font-mono ${chordFontSizeClass} font-bold leading-none px-1 py-0.5 rounded transition-colors cursor-pointer ${
                            isHighlighted
                              ? 'bg-amber-500 text-stone-950'
                              : 'text-amber-600 dark:text-amber-400 hover:bg-amber-500/15'
                          }`}
                        >
                          {part.chord}
                        </button>
                      ) : (
                        <span
                          className={`absolute bottom-full ${leftClass} mb-0.5 whitespace-nowrap font-mono ${chordFontSizeClass} font-bold leading-none text-amber-600 dark:text-amber-400`}
                        >
                          {part.chord}
                        </span>
                      )}
                    </span>
                  )}
                  {part.text}
                </React.Fragment>
              );
            })}
          </span>
        );
      })}
    </div>
  );
}
