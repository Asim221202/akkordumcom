'use client';

import React from 'react';
import { getChordDiagram } from '@/lib/chordpro';

interface ChordDiagramProps {
  chord: string;
  active?: boolean;
  onSelect?: (chord: string) => void;
}

const STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e'];

export function ChordDiagramCard({ chord, active = false, onSelect }: ChordDiagramProps) {
  const diagram = getChordDiagram(chord);
  const numStrings = 6;
  const numFrets = 4;

  const width = 124;
  const height = 148;
  const padLeft = 22;
  const padRight = 16;
  const padTop = 30;
  const padBottom = 22;

  const gridWidth = width - padLeft - padRight;
  const gridHeight = height - padTop - padBottom;
  const stringSpacing = gridWidth / (numStrings - 1);
  const fretSpacing = gridHeight / numFrets;

  return (
    <button
      type="button"
      onClick={() => onSelect?.(chord)}
      aria-label={`${chord} gitara akkord sxemi`}
      className={`group flex flex-col items-center rounded-xl border p-3 transition-all text-left cursor-pointer ${
        active
          ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/15 ring-1 ring-amber-500/40'
          : 'border-stone-200 dark:border-stone-800 bg-stone-50/70 dark:bg-stone-900/60 hover:border-amber-500/50'
      }`}
    >
      <div className="flex items-center justify-between w-full mb-1 px-1">
        <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
          {diagram.chord}
        </span>
        <span className="font-mono text-[11px] text-stone-500 dark:text-stone-400 tabular-nums">
          {diagram.baseFret > 1 ? `${diagram.baseFret}fr` : 'Açıq'}
        </span>
      </div>

      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        className="overflow-visible select-none"
        role="img"
        aria-label={`${diagram.chord} pərdə sxemi`}
      >
        {/* Top Nut or Base Fret Line */}
        <line
          x1={padLeft}
          y1={padTop}
          x2={padLeft + gridWidth}
          y2={padTop}
          stroke="currentColor"
          strokeWidth={diagram.baseFret === 1 ? 3.5 : 1.5}
          className="text-stone-800 dark:text-stone-200"
        />

        {/* Base Fret Indicator on Left */}
        {diagram.baseFret > 1 && (
          <text
            x={padLeft - 8}
            y={padTop + fretSpacing * 0.65}
            textAnchor="end"
            className="fill-amber-600 dark:fill-amber-400 font-mono text-[10px] font-bold"
          >
            {diagram.baseFret}
          </text>
        )}

        {/* Horizontal Fret Lines */}
        {Array.from({ length: numFrets }).map((_, idx) => {
          const y = padTop + (idx + 1) * fretSpacing;
          return (
            <line
              key={`fret-${idx}`}
              x1={padLeft}
              y1={y}
              x2={padLeft + gridWidth}
              y2={y}
              stroke="currentColor"
              strokeWidth={1}
              className="text-stone-300 dark:text-stone-700"
            />
          );
        })}

        {/* Vertical Guitar Strings */}
        {Array.from({ length: numStrings }).map((_, sIdx) => {
          const x = padLeft + sIdx * stringSpacing;
          return (
            <g key={`str-${sIdx}`}>
              <line
                x1={x}
                y1={padTop}
                x2={x}
                y2={padTop + gridHeight}
                stroke="currentColor"
                strokeWidth={sIdx < 3 ? 1.4 : 1}
                className="text-stone-400 dark:text-stone-600"
              />
              {/* Bottom String Label */}
              <text
                x={x}
                y={padTop + gridHeight + 15}
                textAnchor="middle"
                className="fill-stone-400 dark:fill-stone-500 font-mono text-[9px]"
              >
                {STRING_NAMES[sIdx]}
              </text>
            </g>
          );
        })}

        {/* Barre Chord Bar if present */}
        {diagram.barre && (
          <rect
            x={padLeft + diagram.barre.fromString * stringSpacing - 5}
            y={padTop + (diagram.barre.fret - 0.5) * fretSpacing - 5}
            width={(diagram.barre.toString - diagram.barre.fromString) * stringSpacing + 10}
            height={10}
            rx={5}
            className="fill-amber-500 dark:fill-amber-400"
          />
        )}

        {/* Finger Positions & Open/Muted Indicators */}
        {diagram.frets.map((fretVal, sIdx) => {
          const x = padLeft + sIdx * stringSpacing;

          if (fretVal === -1) {
            // Muted string 'X'
            return (
              <text
                key={`marker-${sIdx}`}
                x={x}
                y={padTop - 8}
                textAnchor="middle"
                className="fill-stone-400 dark:fill-stone-500 font-mono text-[11px] font-bold"
              >
                ×
              </text>
            );
          }

          if (fretVal === 0) {
            // Open string 'O'
            return (
              <circle
                key={`marker-${sIdx}`}
                cx={x}
                cy={padTop - 11}
                r={3.5}
                fill="none"
                stroke="currentColor"
                strokeWidth={1.5}
                className="text-emerald-600 dark:text-emerald-400"
              />
            );
          }

          // Fretted note
          const cy = padTop + (fretVal - 0.5) * fretSpacing;
          const fingerNum = diagram.fingers?.[sIdx];

          return (
            <g key={`marker-${sIdx}`}>
              <circle
                cx={x}
                cy={cy}
                r={6.5}
                className="fill-amber-500 dark:fill-amber-400"
              />
              {fingerNum && fingerNum > 0 ? (
                <text
                  x={x}
                  y={cy + 3}
                  textAnchor="middle"
                  className="fill-stone-950 font-mono text-[9px] font-bold"
                >
                  {fingerNum}
                </text>
              ) : null}
            </g>
          );
        })}
      </svg>
    </button>
  );
}
