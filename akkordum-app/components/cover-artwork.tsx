'use client';

import React, { useMemo, useState } from 'react';
import { Music, Disc, User } from 'lucide-react';

interface CoverArtworkProps {
  src?: string | null;
  fallbackSrcs?: Array<string | null | undefined>;
  alt: string;
  variant?: 'song' | 'album' | 'artist';
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CoverArtworkProps['size']>, string> = {
  xs: 'w-11 h-11 text-xs',
  sm: 'w-14 h-14 text-sm',
  md: 'w-20 h-20 sm:w-24 sm:h-24 text-base',
  lg: 'w-24 h-24 sm:w-28 sm:h-28 text-lg',
  xl: 'w-28 h-28 sm:w-36 sm:h-36 text-xl',
};

function normalizeImageUrl(raw: string | null | undefined): string | null {
  if (!raw || typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (/^http:\/\//i.test(trimmed)) return trimmed.replace(/^http:\/\//i, 'https://');
  if (/^https?:\/\//i.test(trimmed) || trimmed.startsWith('/')) return trimmed;
  return null;
}

function buildCandidateUrls(
  primary: string | null | undefined,
  fallbacks?: Array<string | null | undefined>
): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushUrl = (raw: string | null | undefined) => {
    const normalized = normalizeImageUrl(raw);
    if (!normalized) return;
    if (!seen.has(normalized)) {
      seen.add(normalized);
      candidates.push(normalized);
    }
    // If an upgraded 600x600 iTunes URL fails, also try 300x300 and 100x100
    if (/mzstatic\.com/i.test(normalized) && /\/600x600bb\./i.test(normalized)) {
      const medium = normalized.replace(/\/600x600bb\./i, '/300x300bb.');
      if (!seen.has(medium)) {
        seen.add(medium);
        candidates.push(medium);
      }
      const small = normalized.replace(/\/600x600bb\./i, '/100x100bb.');
      if (!seen.has(small)) {
        seen.add(small);
        candidates.push(small);
      }
    }
    // If a 1000x1000 Deezer URL fails, also try 500x500
    if (/dzcdn\.net/i.test(normalized) && /\/1000x1000-/i.test(normalized)) {
      const medium = normalized.replace(/\/1000x1000-/i, '/500x500-');
      if (!seen.has(medium)) {
        seen.add(medium);
        candidates.push(medium);
      }
    }
  };

  pushUrl(primary);
  if (fallbacks) {
    for (const fb of fallbacks) {
      pushUrl(fb);
    }
  }
  return candidates;
}

export function CoverArtwork({
  src,
  fallbackSrcs,
  alt,
  variant = 'song',
  size = 'md',
  className = '',
}: CoverArtworkProps) {
  const fallbackKey = (fallbackSrcs || []).map((u) => u || '').join('|');
  const candidateUrls = useMemo(
    () => buildCandidateUrls(src, fallbackSrcs),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [src, fallbackKey]
  );

  const [failedUrls, setFailedUrls] = useState<Record<string, true>>({});

  const shapeClass =
    variant === 'artist'
      ? 'rounded-full'
      : size === 'xs' || size === 'sm'
      ? 'rounded-xl'
      : 'rounded-2xl';
  const sizeClass = SIZE_CLASSES[size];

  const activeSrc = candidateUrls.find((u) => !failedUrls[u]) ?? null;

  return (
    <div
      className={`relative overflow-hidden shrink-0 border border-stone-200/80 dark:border-stone-800 bg-stone-100 dark:bg-stone-800/90 flex items-center justify-center select-none shadow-xs ${shapeClass} ${sizeClass} ${className}`}
    >
      {activeSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          key={activeSrc}
          src={activeSrc}
          alt={alt}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() =>
            setFailedUrls((prev) =>
              prev[activeSrc] ? prev : { ...prev, [activeSrc]: true }
            )
          }
          className="w-full h-full object-cover"
        />
      ) : (
        <div className="flex items-center justify-center w-full h-full bg-gradient-to-br from-amber-500/15 to-stone-200/60 dark:from-amber-500/20 dark:to-stone-800 text-amber-600 dark:text-amber-400">
          {variant === 'artist' ? (
            <User className="w-1/2 h-1/2 opacity-80" />
          ) : variant === 'album' ? (
            <Disc className="w-1/2 h-1/2 opacity-80" />
          ) : (
            <Music className="w-1/2 h-1/2 opacity-80" />
          )}
        </div>
      )}
    </div>
  );
}
