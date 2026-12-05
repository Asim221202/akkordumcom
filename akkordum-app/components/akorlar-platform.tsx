'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { extractUniqueChords, shouldPreferFlatsForKey } from '@/lib/chordpro';
import { computeFuzzySearchScore } from '@/lib/itunes';
import { buildArtistPath, buildSongPath } from '@/lib/seo';
import { ChordProViewer } from './chordpro-viewer';
import { AdminStudio } from './admin-studio';
import { AccountAuthView } from './account-auth-view';
import { ChordDiagramCard } from './chord-diagram';
import { CoverArtwork } from './cover-artwork';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { useAuth } from './auth-provider';
import {
  fetchFirestoreCatalogClient,
  fetchPendingAndUserSongsClient,
  fetchSongRequestsClient,
  createSongRequestInFirestoreClient,
  subscribeToPublishedSongs,
  subscribeToPendingOrUserSongs,
  subscribeToSongRequests,
  incrementSongViewInFirestoreClient,
} from '@/src/lib/firestore-client';
import {
  Search,
  Music,
  Users,
  Disc,
  LogIn,
  LogOut,
  Sun,
  Moon,
  Plus,
  User as UserIcon,
  UserPlus,
  Settings,
  ShieldCheck,
  ChevronDown,
  Clock,
  Send,
  CheckCircle2,
  AlertCircle,
  Inbox,
} from 'lucide-react';
import type {
  ArtistRecord,
  AlbumRecord,
  SongWithRelations,
  SongRequestRecord,
} from '@/src/db/repository';

const ADMIN_EMAIL = 'rahimasim15@gmail.com';

interface AkorlarPlatformProps {
  initialSongs: SongWithRelations[];
  initialArtists: ArtistRecord[];
  initialAlbums: AlbumRecord[];
  initialView?: 'catalog' | 'song' | 'artists' | 'albums' | 'chords' | 'admin' | 'account';
  initialSong?: SongWithRelations | null;
  initialSearchQuery?: string;
  initialAuthMode?: 'login' | 'register';
}

const COMMON_REFERENCE_CHORDS = [
  'Am',
  'Dm',
  'Em',
  'Bm',
  'Cm',
  'Gm',
  'Fm',
  'F#m',
  'C#m',
  'G#m',
  'D#m',
  'A#m',
  'C',
  'G',
  'F',
  'D',
  'A',
  'E',
  'B',
  'Bb',
  'Eb',
  'F#',
  'G#',
  'E7',
  'A7',
  'B7',
];

export function AkorlarPlatform({
  initialSongs,
  initialArtists,
  initialAlbums,
  initialView = 'catalog',
  initialSong = null,
  initialSearchQuery = '',
  initialAuthMode = 'login',
}: AkorlarPlatformProps) {
  const router = useRouter();
  const pathname = usePathname();
  const {
    user,
    displayName,
    idToken,
    loading: authLoading,
    logout,
  } = useAuth();

  const isAdmin = Boolean(
    user && user.email === ADMIN_EMAIL && user.emailVerified
  );

  // Keep /login, /register, and /hesab strictly synced with real auth state
  useEffect(() => {
    if (authLoading) return;
    if (user && (pathname === '/login' || pathname === '/register')) {
      router.replace('/hesab');
    } else if (!user && pathname === '/hesab') {
      router.replace('/login');
    }
  }, [authLoading, user, pathname, router]);

  // Theme state: default is 'light' (White theme) with Ağ / Qara toggle
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  };

  const [songs, setSongs] = useState<SongWithRelations[]>(initialSongs);
  const [artists, setArtists] = useState<ArtistRecord[]>(initialArtists);
  const [albums, setAlbums] = useState<AlbumRecord[]>(initialAlbums);
  const [selectedSong, setSelectedSong] = useState<SongWithRelations | null>(
    initialSong ?? initialSongs[0] ?? null
  );
  const [pendingOrUserSongs, setPendingOrUserSongs] = useState<SongWithRelations[]>([]);
  const [songRequests, setSongRequests] = useState<SongRequestRecord[]>([]);
  const [adminFocusSection, setAdminFocusSection] = useState<
    'editor' | 'requests' | 'approvals'
  >('editor');

  // Automatically enrich any missing covers from iTunes API in the background
  const hasMissingCovers = useMemo(
    () =>
      songs.some((s) => !s.coverUrl) ||
      artists.some((a) => !a.coverUrl) ||
      albums.some((al) => !al.coverUrl),
    [songs, artists, albums]
  );

  useEffect(() => {
    if (!hasMissingCovers) return;
    let active = true;
    fetch('/api/itunes', { method: 'POST' })
      .then((res) => (res.ok ? res.json() : null))
      .then(
        (
          data: {
            catalog?: {
              songs?: SongWithRelations[];
              artists?: ArtistRecord[];
              albums?: AlbumRecord[];
            };
          } | null
        ) => {
          if (!active || !data?.catalog) return;

          // Only merge newly resolved coverUrl fields onto existing catalog items;
          // NEVER replace the live Firestore song/artist/album arrays wholesale.
          if (Array.isArray(data.catalog.songs) && data.catalog.songs.length > 0) {
            const coverBySongKey = new Map<string, string>();
            for (const s of data.catalog.songs) {
              if (s.coverUrl) {
                coverBySongKey.set(`id:${s.id}`, s.coverUrl);
                if (s.slug) coverBySongKey.set(`slug:${s.slug}`, s.coverUrl);
              }
            }
            if (coverBySongKey.size > 0) {
              setSongs((prev) =>
                prev.map((song) => {
                  if (song.coverUrl) return song;
                  const resolved =
                    coverBySongKey.get(`id:${song.id}`) ||
                    coverBySongKey.get(`slug:${song.slug}`);
                  return resolved ? { ...song, coverUrl: resolved } : song;
                })
              );
            }
          }

          if (Array.isArray(data.catalog.artists) && data.catalog.artists.length > 0) {
            const coverByArtistKey = new Map<string, string>();
            for (const a of data.catalog.artists) {
              if (a.coverUrl) {
                coverByArtistKey.set(`id:${a.id}`, a.coverUrl);
                if (a.slug) coverByArtistKey.set(`slug:${a.slug}`, a.coverUrl);
              }
            }
            if (coverByArtistKey.size > 0) {
              setArtists((prev) =>
                prev.map((art) => {
                  if (art.coverUrl) return art;
                  const resolved =
                    coverByArtistKey.get(`id:${art.id}`) ||
                    coverByArtistKey.get(`slug:${art.slug}`);
                  return resolved ? { ...art, coverUrl: resolved } : art;
                })
              );
            }
          }

          if (Array.isArray(data.catalog.albums) && data.catalog.albums.length > 0) {
            const coverByAlbumKey = new Map<string, string>();
            for (const al of data.catalog.albums) {
              if (al.coverUrl) {
                coverByAlbumKey.set(`id:${al.id}`, al.coverUrl);
                coverByAlbumKey.set(`title:${al.title.toLowerCase()}`, al.coverUrl);
              }
            }
            if (coverByAlbumKey.size > 0) {
              setAlbums((prev) =>
                prev.map((alb) => {
                  if (alb.coverUrl) return alb;
                  const resolved =
                    coverByAlbumKey.get(`id:${alb.id}`) ||
                    coverByAlbumKey.get(`title:${alb.title.toLowerCase()}`);
                  return resolved ? { ...alb, coverUrl: resolved } : alb;
                })
              );
            }
          }
        }
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [hasMissingCovers]);

  // Attach Firestore onSnapshot listener once auth readiness is resolved
  useEffect(() => {
    if (authLoading) return;

    const unsubscribe = subscribeToPublishedSongs(async () => {
      const firestoreCatalog = await fetchFirestoreCatalogClient();
      if (firestoreCatalog && firestoreCatalog.songs.length > 0) {
        setSongs(firestoreCatalog.songs);
        setArtists(firestoreCatalog.artists);
        setAlbums(firestoreCatalog.albums);
        setSelectedSong((prev) => {
          if (!prev) return prev;
          return firestoreCatalog.songs.find((s) => s.id === prev.id) ?? prev;
        });
      }
    });

    return () => unsubscribe();
  }, [authLoading, user]);

  // Subscribe to pending moderation requests (for admins) or user's own submitted full songs
  useEffect(() => {
    if (authLoading || !user || !user.emailVerified) return;

    const unsubscribePending = subscribeToPendingOrUserSongs(isAdmin, async () => {
      const list = await fetchPendingAndUserSongsClient(isAdmin, artists, albums);
      setPendingOrUserSongs(list);
      const reqList = await fetchSongRequestsClient(isAdmin);
      setSongRequests(reqList);
    });

    const unsubscribeSongRequests = subscribeToSongRequests(isAdmin, async () => {
      const reqList = await fetchSongRequestsClient(isAdmin);
      setSongRequests(reqList);
    });

    return () => {
      unsubscribePending();
      unsubscribeSongRequests();
    };
  }, [authLoading, user, isAdmin, artists, albums]);

  const refreshPendingOrUserSongs = async () => {
    if (!user || !user.emailVerified) {
      setPendingOrUserSongs([]);
      return;
    }
    const list = await fetchPendingAndUserSongsClient(isAdmin, artists, albums);
    setPendingOrUserSongs(list);
  };

  const refreshSongRequests = async () => {
    if (!user || !user.emailVerified) {
      setSongRequests([]);
      return;
    }
    const list = await fetchSongRequestsClient(isAdmin);
    setSongRequests(list);
  };

  const pendingRequestsCount = useMemo(
    () => pendingOrUserSongs.filter((s) => s.isPublished === false).length,
    [pendingOrUserSongs]
  );

  const [activeView, setActiveView] = useState<
    'catalog' | 'song' | 'artists' | 'albums' | 'chords' | 'admin' | 'account'
  >(initialView);
  const [editingSong, setEditingSong] = useState<SongWithRelations | null>(null);

  // Auth & Add-Song / Quick-Request Redirect State
  const [authInitialMode, setAuthInitialMode] = useState<'login' | 'register'>(initialAuthMode);
  const [redirectToAddSongAfterAuth, setRedirectToAddSongAfterAuth] = useState(false);
  const [redirectToQuickRequestAfterAuth, setRedirectToQuickRequestAfterAuth] = useState(false);
  const [prefillSongTitle, setPrefillSongTitle] = useState('');
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const accountMenuRef = useRef<HTMLDivElement | null>(null);

  // Quick Song Request (Sürətli İstək Göndər) State
  const [quickRequestOpen, setQuickRequestOpen] = useState(false);
  const [quickReqTitle, setQuickReqTitle] = useState('');
  const [quickReqArtist, setQuickReqArtist] = useState('');
  const [quickReqNote, setQuickReqNote] = useState('');
  const [quickReqSubmitting, setQuickReqSubmitting] = useState(false);
  const [quickReqSuccessMsg, setQuickReqSuccessMsg] = useState<string | null>(null);
  const [quickReqErrorMsg, setQuickReqErrorMsg] = useState<string | null>(null);

  // Close account dropdown when clicking outside
  useEffect(() => {
    if (!accountMenuOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (accountMenuRef.current && !accountMenuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [accountMenuOpen]);

  // Catalog Filters & Pagination
  const SONGS_PER_PAGE = 12;
  const POPULAR_ARTISTS_LIMIT = 8;
  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedArtistFilter, setSelectedArtistFilter] = useState<number | 'all'>('all');
  const [selectedKeyFilter, setSelectedKeyFilter] = useState<string>('all');
  const [currentPage, setCurrentPage] = useState<number>(1);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, selectedArtistFilter, selectedKeyFilter]);

  const popularArtists = useMemo(() => {
    const statsByArtist = new Map<number, { views: number; count: number }>();
    for (const s of songs) {
      const prev = statsByArtist.get(s.artistId) || { views: 0, count: 0 };
      prev.views += s.viewsCount || 0;
      prev.count += 1;
      statsByArtist.set(s.artistId, prev);
    }

    const sorted = [...artists].sort((a, b) => {
      const sa = statsByArtist.get(a.id) || { views: 0, count: 0 };
      const sb = statsByArtist.get(b.id) || { views: 0, count: 0 };
      if (sb.views !== sa.views) return sb.views - sa.views;
      if (sb.count !== sa.count) return sb.count - sa.count;
      return a.name.localeCompare(b.name);
    });

    const top = sorted.slice(0, POPULAR_ARTISTS_LIMIT);
    if (
      selectedArtistFilter !== 'all' &&
      !top.some((a) => a.id === Number(selectedArtistFilter))
    ) {
      const selected = artists.find((a) => a.id === Number(selectedArtistFilter));
      if (selected) top.push(selected);
    }
    return top;
  }, [artists, songs, selectedArtistFilter]);

  const popularAlbums = useMemo(() => {
    const viewsByAlbum = new Map<number, number>();
    for (const s of songs) {
      if (s.albumId) {
        viewsByAlbum.set(s.albumId, (viewsByAlbum.get(s.albumId) || 0) + (s.viewsCount || 0));
      }
    }
    return [...albums]
      .sort((a, b) => {
        const diff = (viewsByAlbum.get(b.id) || 0) - (viewsByAlbum.get(a.id) || 0);
        if (diff !== 0) return diff;
        return (b.releaseYear || 0) - (a.releaseYear || 0);
      })
      .slice(0, 6);
  }, [albums, songs]);

  const availableKeys = useMemo(() => {
    const set = new Set<string>();
    songs.forEach((s) => set.add(s.originalKey));
    return Array.from(set);
  }, [songs]);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim();
    const baseFiltered = songs.filter((song) => {
      if (
        selectedArtistFilter !== 'all' &&
        song.artistId !== Number(selectedArtistFilter)
      ) {
        return false;
      }
      if (selectedKeyFilter !== 'all' && song.originalKey !== selectedKeyFilter) {
        return false;
      }
      return true;
    });

    if (!q) {
      return [...baseFiltered].sort((a, b) => {
        const viewsDiff = (b.viewsCount || 0) - (a.viewsCount || 0);
        if (viewsDiff !== 0) return viewsDiff;
        if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
        return b.id - a.id;
      });
    }

    const scored = baseFiltered
      .map((song) => ({
        song,
        score: computeFuzzySearchScore(q, {
          title: song.title,
          artistName: song.artistName,
          albumTitle: song.albumTitle,
          lyrics: song.chordProContent,
        }),
      }))
      .filter((entry) => entry.score > 0);

    scored.sort((a, b) => b.score - a.score);
    return scored.map((entry) => entry.song);
  }, [songs, searchQuery, selectedArtistFilter, selectedKeyFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredSongs.length / SONGS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedSongs = useMemo(() => {
    const start = (safeCurrentPage - 1) * SONGS_PER_PAGE;
    return filteredSongs.slice(start, start + SONGS_PER_PAGE);
  }, [filteredSongs, safeCurrentPage]);

  const paginationItems = useMemo(() => {
    const items: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i += 1) items.push(i);
      return items;
    }
    items.push(1);
    if (safeCurrentPage > 3) items.push('ellipsis');
    const start = Math.max(2, safeCurrentPage - 1);
    const end = Math.min(totalPages - 1, safeCurrentPage + 1);
    for (let i = start; i <= end; i += 1) items.push(i);
    if (safeCurrentPage < totalPages - 2) items.push('ellipsis');
    items.push(totalPages);
    return items;
  }, [totalPages, safeCurrentPage]);

  const handlePageChange = (page: number) => {
    const next = Math.max(1, Math.min(totalPages, page));
    setCurrentPage(next);
    if (typeof window !== 'undefined') {
      document
        .getElementById('catalog-songs-section')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const trackSongView = (song: SongWithRelations) => {
    incrementSongViewInFirestoreClient(song.id).catch(() => {});
    fetch(`/api/songs/${song.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'increment_view' }),
    }).catch(() => {});
  };

  const navigateToCatalog = (resetArtist = false) => {
    if (resetArtist) {
      setSelectedArtistFilter('all');
    }
    setActiveView('catalog');
    if (pathname !== '/') {
      router.push('/');
    }
  };

  const handleOpenSong = (song: SongWithRelations) => {
    const targetPath = buildSongPath(song, songs);
    setSelectedSong(song);
    setActiveView('song');
    trackSongView(song);
    if (pathname !== targetPath) {
      router.push(targetPath);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const prepareQuickRequestFields = (rawQuery: string) => {
    const cleaned = rawQuery.trim();
    setQuickReqErrorMsg(null);
    setQuickReqSuccessMsg(null);
    if (cleaned.includes(' - ')) {
      const [left, ...rest] = cleaned.split(' - ');
      setQuickReqArtist(left.trim());
      setQuickReqTitle(rest.join(' - ').trim());
    } else {
      setQuickReqTitle(cleaned);
      if (selectedArtistFilter !== 'all') {
        const selectedArt = artists.find((a) => a.id === Number(selectedArtistFilter));
        setQuickReqArtist(selectedArt?.name || '');
      } else {
        setQuickReqArtist('');
      }
    }
    setQuickReqNote('');
  };

  /**
   * Opens the inline Quick Song Request form ("Sürətli İstək Göndər") in the empty search state,
   * redirecting to Login/Register first if the user is not signed in.
   */
  const handleStartQuickRequest = (initialQuery = '') => {
    const cleanQuery = initialQuery.trim();
    setPrefillSongTitle(cleanQuery);
    prepareQuickRequestFields(cleanQuery);
    setAccountMenuOpen(false);

    if (!user) {
      setRedirectToQuickRequestAfterAuth(true);
      setRedirectToAddSongAfterAuth(false);
      setAuthInitialMode('login');
      setActiveView('account');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setRedirectToQuickRequestAfterAuth(false);
    setQuickRequestOpen(true);
  };

  const handleQuickRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickReqErrorMsg(null);
    setQuickReqSuccessMsg(null);

    const reqTitle = quickReqTitle.trim();
    const reqArtist = quickReqArtist.trim() || 'Digər İfaçılar';

    if (!reqTitle) {
      setQuickReqErrorMsg('Zəhmət olmasa istədiyiniz mahnının adını yazın.');
      return;
    }
    if (!user) {
      handleStartQuickRequest(reqTitle);
      return;
    }

    setQuickReqSubmitting(true);
    try {
      const createdRequestId = await createSongRequestInFirestoreClient(
        {
          title: reqTitle,
          artistName: reqArtist,
          note: quickReqNote.trim(),
        },
        songRequests
      );

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const res = await fetch('/api/song-requests', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          id: createdRequestId > 0 ? createdRequestId : undefined,
          title: reqTitle,
          artistName: reqArtist,
          note: quickReqNote.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'İstək göndərilərkən xəta baş verdi.');
      }

      await refreshSongRequests();

      setQuickReqSuccessMsg(
        `"${reqTitle}" (${reqArtist}) üçün mahnı istəyiniz adminlərin "Mahnı İstəkləri" bölməsinə göndərildi!`
      );
      setQuickRequestOpen(false);
    } catch (err: unknown) {
      setQuickReqErrorMsg(
        err instanceof Error ? err.message : 'İstək göndərilərkən xəta baş verdi.'
      );
    } finally {
      setQuickReqSubmitting(false);
    }
  };

  /**
   * Handles "+ Mahnı Əlavə Et" from homepage, sidebar, or empty search state.
   * If user is not logged in, redirects them to the Login/Register page first.
   */
  const handleStartAddSong = (
    initialTitle = '',
    focusSection: 'editor' | 'requests' | 'approvals' = 'editor'
  ) => {
    const cleanTitle = initialTitle.trim();
    setPrefillSongTitle(cleanTitle);
    setEditingSong(null);
    setAdminFocusSection(focusSection);
    setAccountMenuOpen(false);
    setRedirectToQuickRequestAfterAuth(false);

    if (!user) {
      setRedirectToAddSongAfterAuth(true);
      setAuthInitialMode('login');
      setActiveView('account');
      if (pathname !== '/login') router.push('/login');
      return;
    }

    if (!isAdmin) {
      setRedirectToAddSongAfterAuth(false);
      setActiveView('catalog');
      if (pathname !== '/') router.push('/');
      return;
    }

    setRedirectToAddSongAfterAuth(false);
    setActiveView('admin');
    if (pathname !== '/admin') router.push('/admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleEditSong = (song: SongWithRelations) => {
    if (!user) {
      setAuthInitialMode('login');
      setActiveView('account');
      return;
    }
    const canEdit = isAdmin;
    if (!canEdit) return;
    setEditingSong(song);
    setPrefillSongTitle('');
    setActiveView('admin');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenAuthOrAccount = (mode: 'login' | 'register' = 'login') => {
    setAuthInitialMode(mode);
    setRedirectToAddSongAfterAuth(false);
    setAccountMenuOpen(false);
    setActiveView('account');
    const targetPath = user ? '/hesab' : mode === 'register' ? '/register' : '/login';
    if (pathname !== targetPath) {
      router.push(targetPath);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleCatalogUpdated = (
    catalog: {
      songs: SongWithRelations[];
      artists: ArtistRecord[];
      albums: AlbumRecord[];
    },
    createdOrUpdatedSong?: SongWithRelations
  ) => {
    setSongs(catalog.songs);
    setArtists(catalog.artists);
    setAlbums(catalog.albums);
    if (createdOrUpdatedSong) {
      setSelectedSong(createdOrUpdatedSong);
    }
  };

  const userInitial = (displayName || user?.email || '').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen flex flex-col bg-stone-50/50 dark:bg-stone-950 text-stone-900 dark:text-stone-100 transition-colors">
      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-stone-200/80 dark:border-stone-800 bg-white/95 dark:bg-stone-950/95 backdrop-blur-md">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-6 px-4 sm:px-6 py-3.5">
          {/* Zone 1: Brand Wordmark */}
          <Link
            href="/"
            onClick={() => {
              setActiveView('catalog');
              setSelectedArtistFilter('all');
            }}
            className="text-xl font-bold tracking-tight text-stone-950 dark:text-stone-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Akkordum.com
          </Link>

          {/* Zone 2: 4 Clean Public Music Navigation Links */}
          <nav
            aria-label="Əsas naviqasiya"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-stone-600 dark:text-stone-400"
          >
            <Link
              href="/"
              onClick={() => setActiveView('catalog')}
              className={`hover:text-stone-950 dark:hover:text-stone-50 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === 'catalog' || activeView === 'song'
                  ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-500 font-semibold'
                  : ''
              }`}
            >
              Mahnılar
            </Link>
            <Link
              href="/ifacilar"
              className={`hover:text-stone-950 dark:hover:text-stone-50 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === 'artists'
                  ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-500 font-semibold'
                  : ''
              }`}
            >
              İfaçılar
            </Link>
            <Link
              href="/albomlar"
              className={`hover:text-stone-950 dark:hover:text-stone-50 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === 'albums'
                  ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-500 font-semibold'
                  : ''
              }`}
            >
              Albomlar
            </Link>
            <Link
              href="/akkordlar"
              className={`hover:text-stone-950 dark:hover:text-stone-50 transition-colors whitespace-nowrap shrink-0 pb-0.5 ${
                activeView === 'chords'
                  ? 'text-amber-600 dark:text-amber-400 border-b-2 border-amber-500 font-semibold'
                  : ''
              }`}
            >
              Akkordlar
            </Link>
          </nav>

          {/* Zone 3: Quick Add Song + Light/Dark Theme Switcher + Top-Right Account Logo & Dropdown */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleStartAddSong(searchQuery)}
                className="hidden sm:inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-stone-950 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-2xs"
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Admin Panel</span>
              </button>
            )}

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'light' ? 'Qara temaya keç' : 'Ağ temaya keç'}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-stone-700" />
                  <span>Qara</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" />
                  <span>Ağ</span>
                </>
              )}
            </button>

            {/* Top-Right Account Logo & Menu */}
            <div ref={accountMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setAccountMenuOpen((prev) => !prev)}
                aria-label="Hesab menyusu"
                aria-expanded={accountMenuOpen}
                className={`inline-flex items-center gap-2 h-9 pl-2 pr-2.5 rounded-lg border transition-colors cursor-pointer ${
                  activeView === 'account' || accountMenuOpen
                    ? 'border-amber-500 bg-amber-500/10 text-stone-950 dark:text-white'
                    : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 text-stone-800 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {user ? (
                  <span className="w-6 h-6 rounded-full bg-amber-500 text-stone-950 font-bold text-xs flex items-center justify-center shrink-0">
                    {userInitial || 'İ'}
                  </span>
                ) : (
                  <span className="w-6 h-6 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 flex items-center justify-center shrink-0">
                    <UserIcon className="w-3.5 h-3.5" />
                  </span>
                )}
                <span className="text-xs font-semibold max-w-[110px] truncate hidden sm:inline">
                  {user ? displayName || user.email?.split('@')[0] : 'Hesab'}
                </span>
                <ChevronDown className="w-3.5 h-3.5 text-stone-400" />
              </button>

              {accountMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 shadow-lg p-2 z-50 space-y-1">
                  {user ? (
                    <>
                      <div className="px-3 py-2.5 border-b border-stone-100 dark:border-stone-800">
                        <div className="text-xs font-bold text-stone-950 dark:text-stone-50 truncate">
                          {displayName || user.email?.split('@')[0]}
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                          {user.email}
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenAuthOrAccount('login')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                      >
                        <Settings className="w-4 h-4 text-amber-500" />
                        <span>Hesabı İdarə Et</span>
                      </button>

                      {isAdmin && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleStartAddSong('', 'requests')}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                          >
                            <span className="flex items-center gap-2.5">
                              <Inbox className="w-4 h-4 text-sky-500" />
                              <span>Mahnı İstəkləri (İstəklər)</span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-sky-500/20 text-sky-700 dark:text-sky-300 font-mono text-[11px] font-bold">
                              {songRequests.length}
                            </span>
                          </button>

                          <button
                            type="button"
                            onClick={() => handleStartAddSong('', 'approvals')}
                            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                          >
                            <span className="flex items-center gap-2.5">
                              <Clock className="w-4 h-4 text-amber-500" />
                              <span>Təsdiq Gözləyən Mahnılar</span>
                            </span>
                            <span className="px-1.5 py-0.5 rounded-md bg-amber-500/20 text-amber-700 dark:text-amber-300 font-mono text-[11px] font-bold">
                              {pendingRequestsCount}
                            </span>
                          </button>
                        </>
                      )}

                      {isAdmin && (
                        <button
                          type="button"
                          onClick={() => handleStartAddSong('', 'editor')}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                        >
                          <Plus className="w-4 h-4 text-amber-500" />
                          <span>Yeni Mahnı Əlavə Et</span>
                        </button>
                      )}

                      <div className="pt-1 border-t border-stone-100 dark:border-stone-800">
                        <button
                          type="button"
                          onClick={async () => {
                            setAccountMenuOpen(false);
                            await logout();
                            setActiveView('catalog');
                            if (pathname !== '/') router.push('/');
                          }}
                          className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-red-600 dark:text-red-400 hover:bg-red-500/10 transition-colors cursor-pointer text-left"
                        >
                          <LogOut className="w-4 h-4" />
                          <span>Hesabdan Çıxış</span>
                        </button>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="px-3 py-2 border-b border-stone-100 dark:border-stone-800">
                        <div className="text-xs font-semibold text-stone-900 dark:text-stone-100">
                          Xoş gəlmisiniz!
                        </div>
                        <div className="text-[11px] text-stone-500 dark:text-stone-400">
                          Mahnı istəyi göndərmək və hesabınızı idarə etmək üçün daxil olun
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleOpenAuthOrAccount('login')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-stone-900 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                      >
                        <LogIn className="w-4 h-4 text-amber-500" />
                        <span>Daxil ol</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => handleOpenAuthOrAccount('register')}
                        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold text-stone-900 dark:text-stone-100 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors cursor-pointer text-left"
                      >
                        <UserPlus className="w-4 h-4 text-amber-500" />
                        <span>Qeydiyyat</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {/* Mobile Navigation Strip (visible only below md) */}
        <div
          role="navigation"
          aria-label="Mobil bölmə menyusu"
          className="flex md:hidden items-center justify-between gap-1.5 overflow-x-auto pb-4 mb-4 border-b border-stone-200 dark:border-stone-800"
        >
          <div className="flex items-center gap-1.5">
            <Link
              href="/"
              onClick={() => setActiveView('catalog')}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'catalog' || activeView === 'song'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-800'
              }`}
            >
              Mahnılar
            </Link>
            <Link
              href="/ifacilar"
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'artists'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-800'
              }`}
            >
              İfaçılar
            </Link>
            <Link
              href="/albomlar"
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'albums'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-800'
              }`}
            >
              Albomlar
            </Link>
            <Link
              href="/akkordlar"
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                activeView === 'chords'
                  ? 'bg-amber-500 text-stone-950 font-semibold'
                  : 'bg-white dark:bg-stone-900 text-stone-700 dark:text-stone-300 border border-stone-200 dark:border-stone-800'
              }`}
            >
              Akkordlar
            </Link>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleStartAddSong(searchQuery)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-amber-500 text-stone-950 whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Mahnı Əlavə Et</span>
            </button>
          )}
        </div>

        {activeView === 'catalog' && (
          <div className="space-y-8">
            {/* Clean Hero Section: Exact Heading + Search Bar Directly Underneath */}
            <section className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 sm:p-10 shadow-xs">
              <div className="max-w-2xl mx-auto text-center space-y-5">
                <h1 className="text-2xl sm:text-4xl font-bold tracking-tight text-stone-950 dark:text-stone-50 text-balance">
                  İstədiyiniz mahnının akkordlarını tapın
                </h1>

                {/* Live Search Bar Directly Underneath */}
                <div className="flex flex-col sm:flex-row gap-2.5">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-stone-400 absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <Input
                      type="search"
                      aria-label="Mahnı, ifaçı və ya söz axtar"
                      placeholder="Mahnı adı, ifaçı və ya söz axtar..."
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      className="pl-11 h-12 text-base rounded-xl bg-stone-50/70 dark:bg-stone-950 border-stone-200 dark:border-stone-800"
                    />
                  </div>
                  {searchQuery && (
                    <Button
                      variant="outline"
                      onClick={() => setSearchQuery('')}
                      className="h-12 px-5 rounded-xl"
                    >
                      Təmizlə
                    </Button>
                  )}
                </div>

                {/* Quick Artist Filter Row */}
                <div className="pt-2 flex items-center justify-center gap-1.5 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setSelectedArtistFilter('all')}
                    className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                      selectedArtistFilter === 'all'
                        ? 'bg-amber-500 text-stone-950 font-semibold'
                        : 'bg-stone-100 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
                    }`}
                  >
                    Bütün mahnılar
                  </button>
                  {popularArtists.map((art) => (
                    <button
                      key={art.id}
                      type="button"
                      onClick={() => setSelectedArtistFilter(art.id)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                        selectedArtistFilter === art.id
                          ? 'bg-amber-500 text-stone-950 font-semibold'
                          : 'bg-stone-100 dark:bg-stone-800/80 text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white'
                      }`}
                    >
                      {art.name}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            {/* Main Catalog Grid + Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left 8 Columns: Clean Song Repertoire List with iTunes Cover Art */}
              <div id="catalog-songs-section" className="lg:col-span-8 space-y-4 scroll-mt-20">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h2 className="text-lg font-semibold text-stone-900 dark:text-stone-100">
                    {searchQuery.trim() ||
                    selectedArtistFilter !== 'all' ||
                    selectedKeyFilter !== 'all'
                      ? 'Mahnılar'
                      : 'Populyar Mahnılar'}
                  </h2>

                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-1.5">
                      <label
                        htmlFor="filter-key-select"
                        className="text-xs text-stone-500 whitespace-nowrap"
                      >
                        Ton:
                      </label>
                      <select
                        id="filter-key-select"
                        value={selectedKeyFilter}
                        onChange={(e) => setSelectedKeyFilter(e.target.value)}
                        className="h-8 rounded-lg border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 px-2.5 text-xs font-mono text-stone-900 dark:text-stone-100"
                      >
                        <option value="all">Hamısı</option>
                        {availableKeys.map((k) => (
                          <option key={k} value={k}>
                            {k}
                          </option>
                        ))}
                      </select>
                    </div>

                    {(selectedArtistFilter !== 'all' ||
                      selectedKeyFilter !== 'all' ||
                      searchQuery) && (
                      <button
                        type="button"
                        onClick={() => {
                          setSearchQuery('');
                          setSelectedArtistFilter('all');
                          setSelectedKeyFilter('all');
                        }}
                        className="text-xs text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                      >
                        Sıfırla
                      </button>
                    )}

                    {isAdmin && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStartAddSong(searchQuery)}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Mahnı Əlavə Et</span>
                      </Button>
                    )}
                  </div>
                </div>

                {filteredSongs.length === 0 ? (
                  <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-8 sm:p-10 text-center space-y-5 shadow-xs">
                    <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                      <Music className="w-6 h-6" />
                    </div>
                    <div className="space-y-1.5 max-w-lg mx-auto">
                      <p className="text-base font-semibold text-stone-900 dark:text-stone-100">
                        {searchQuery.trim()
                          ? `"${searchQuery.trim()}" axtarışına uyğun mahnı tapılmadı.`
                          : 'Axtarışınıza uyğun mahnı tapılmadı.'}
                      </p>
                      <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                        Bu mahnının akkordlarının sayta əlavə olunması üçün adminlərə sürətli istək göndərə bilərsiniz.
                      </p>
                    </div>

                    {quickReqSuccessMsg && (
                      <div className="max-w-lg mx-auto rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 flex items-center justify-center gap-2">
                        <CheckCircle2 className="w-4 h-4 shrink-0" />
                        <span>{quickReqSuccessMsg}</span>
                      </div>
                    )}

                    {quickReqErrorMsg && (
                      <div className="max-w-lg mx-auto rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-600 dark:text-rose-400 flex items-center justify-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{quickReqErrorMsg}</span>
                      </div>
                    )}

                    <div className="pt-1 flex flex-wrap items-center justify-center gap-3">
                      <Button
                        id="quick-request-toggle-btn"
                        type="button"
                        onClick={() => handleStartQuickRequest(searchQuery)}
                      >
                        <Send className="w-4 h-4" />
                        <span>Sürətli İstək Göndər</span>
                      </Button>

                      {isAdmin && (
                        <Button
                          id="empty-add-song-btn"
                          type="button"
                          variant="outline"
                          onClick={() => handleStartAddSong(searchQuery)}
                        >
                          <Plus className="w-4 h-4" />
                          <span>
                            {searchQuery.trim()
                              ? `"${searchQuery.trim()}" Mahnısını Əlavə Et`
                              : 'Mahnı Əlavə Et'}
                          </span>
                        </Button>
                      )}

                      {(searchQuery ||
                        selectedArtistFilter !== 'all' ||
                        selectedKeyFilter !== 'all') && (
                        <Button
                          type="button"
                          variant="ghost"
                          onClick={() => {
                            setSearchQuery('');
                            setSelectedArtistFilter('all');
                            setSelectedKeyFilter('all');
                            setQuickRequestOpen(false);
                            setQuickReqSuccessMsg(null);
                            setQuickReqErrorMsg(null);
                          }}
                        >
                          Axtarışı Təmizlə
                        </Button>
                      )}
                    </div>

                    {/* Inline Quick Song Request Form */}
                    {quickRequestOpen && (
                      <form
                        onSubmit={handleQuickRequestSubmit}
                        className="max-w-lg mx-auto mt-4 pt-5 border-t border-stone-200 dark:border-stone-800 text-left space-y-3.5"
                      >
                        <div className="flex items-center justify-between">
                          <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                            Adminlərə Mahnı Sifarişi (İstək Göndər)
                          </h3>
                          <button
                            type="button"
                            onClick={() => setQuickRequestOpen(false)}
                            className="text-xs text-stone-500 hover:text-stone-800 dark:hover:text-stone-200 cursor-pointer"
                          >
                            Bağla
                          </button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div className="space-y-1">
                            <label
                              htmlFor="quick-req-title"
                              className="text-xs font-medium text-stone-700 dark:text-stone-300"
                            >
                              Mahnının adı *
                            </label>
                            <Input
                              id="quick-req-title"
                              placeholder="Məs: Bakı Gecələri"
                              value={quickReqTitle}
                              onChange={(e) => setQuickReqTitle(e.target.value)}
                              className="h-10 text-sm"
                            />
                          </div>

                          <div className="space-y-1">
                            <label
                              htmlFor="quick-req-artist"
                              className="text-xs font-medium text-stone-700 dark:text-stone-300"
                            >
                              İfaçı adı (istəyə bağlı)
                            </label>
                            <Input
                              id="quick-req-artist"
                              placeholder="Məs: Eyyub Yaqubov"
                              value={quickReqArtist}
                              onChange={(e) => setQuickReqArtist(e.target.value)}
                              className="h-10 text-sm"
                            />
                          </div>
                        </div>

                        <div className="space-y-1">
                          <label
                            htmlFor="quick-req-note"
                            className="text-xs font-medium text-stone-700 dark:text-stone-300"
                          >
                            Əlavə qeyd (istəyə bağlı)
                          </label>
                          <Input
                            id="quick-req-note"
                            placeholder="Məs: Akustik gitara versiyası və ya orijinal tonallıqda..."
                            value={quickReqNote}
                            onChange={(e) => setQuickReqNote(e.target.value)}
                            className="h-10 text-sm"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2 pt-1">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => setQuickRequestOpen(false)}
                          >
                            Ləğv et
                          </Button>
                          <Button
                            id="quick-req-submit-btn"
                            type="submit"
                            size="sm"
                            disabled={quickReqSubmitting}
                          >
                            <Send className="w-3.5 h-3.5" />
                            <span>
                              {quickReqSubmitting ? 'Göndərilir...' : 'İstəyi Təsdiqlə və Göndər'}
                            </span>
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                  <div className="divide-y divide-stone-100 dark:divide-stone-800/80 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 overflow-hidden shadow-xs">
                    {paginatedSongs.map((song) => {
                      const songChords = extractUniqueChords(
                        song.chordProContent,
                        0,
                        shouldPreferFlatsForKey(song.originalKey)
                      );
                      const songHref = buildSongPath(song, songs);
                      return (
                        <Link
                          key={song.id}
                          href={songHref}
                          onClick={() => {
                            setSelectedSong(song);
                            trackSongView(song);
                          }}
                          className="p-4 sm:p-5 hover:bg-stone-50/90 dark:hover:bg-stone-800/40 transition-colors flex items-center justify-between gap-4 cursor-pointer group"
                        >
                          <div className="flex items-center gap-4 sm:gap-5 min-w-0">
                            <CoverArtwork
                              src={song.coverUrl || song.albumCoverUrl || song.artistCoverUrl}
                              fallbackSrcs={[song.albumCoverUrl, song.artistCoverUrl]}
                              alt={song.title}
                              variant="song"
                              size="md"
                            />
                            <div className="space-y-1.5 min-w-0">
                              <span className="text-base sm:text-lg font-semibold text-stone-950 dark:text-stone-50 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors text-left truncate block">
                                {song.title}
                              </span>

                              <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                                <span className="font-medium text-stone-700 dark:text-stone-300">
                                  {song.artistName}
                                </span>
                                {song.albumTitle && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="truncate">{song.albumTitle}</span>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center justify-end gap-6 shrink-0">
                            <div className="hidden md:block text-xs font-mono text-stone-500 dark:text-stone-400">
                              {songChords.slice(0, 5).join(' · ')}
                            </div>

                            <div className="text-right pl-2">
                              <span className="font-mono text-sm font-bold text-amber-600 dark:text-amber-400">
                                {song.originalKey}
                              </span>
                            </div>
                          </div>
                        </Link>
                      );
                    })}
                  </div>

                  {totalPages > 1 && (
                    <nav
                      aria-label="Mahnı səhifələri"
                      className="flex flex-wrap items-center justify-center gap-1.5 pt-2"
                    >
                      <button
                        type="button"
                        onClick={() => handlePageChange(safeCurrentPage - 1)}
                        disabled={safeCurrentPage === 1}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 text-stone-700 dark:text-stone-200 hover:border-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        ← Əvvəlki
                      </button>

                      {paginationItems.map((item, idx) =>
                        item === 'ellipsis' ? (
                          <span
                            key={`ellipsis-${idx}`}
                            className="px-2 text-xs text-stone-400 select-none"
                          >
                            …
                          </span>
                        ) : (
                          <button
                            key={item}
                            type="button"
                            onClick={() => handlePageChange(item)}
                            aria-current={item === safeCurrentPage ? 'page' : undefined}
                            className={`min-w-8 h-8 px-2.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                              item === safeCurrentPage
                                ? 'bg-amber-500 text-stone-950 shadow-2xs'
                                : 'border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 text-stone-700 dark:text-stone-300 hover:border-amber-400'
                            }`}
                          >
                            {item}
                          </button>
                        )
                      )}

                      <button
                        type="button"
                        onClick={() => handlePageChange(safeCurrentPage + 1)}
                        disabled={safeCurrentPage === totalPages}
                        className="px-3 py-1.5 rounded-lg text-xs font-medium border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 text-stone-700 dark:text-stone-200 hover:border-amber-400 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
                      >
                        Növbəti →
                      </button>
                    </nav>
                  )}
                  </div>
                )}
              </div>

              {/* Right 4 Columns: Add Song Card + Artists & Albums Sidebar */}
              <aside className="lg:col-span-4 space-y-6">
                {/* Add Song CTA Card in Sidebar (Admin only) */}
                {isAdmin && (
                  <div className="rounded-2xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-500/10 p-6 space-y-3.5 shadow-xs">
                    <div className="space-y-1">
                      <h3 className="text-sm font-bold text-stone-950 dark:text-stone-50 flex items-center gap-2">
                        <Music className="w-4 h-4 text-amber-500" />
                        <span>Mahnı və Akkord Əlavə Et</span>
                      </h3>
                      <p className="text-xs text-stone-600 dark:text-stone-300 leading-relaxed">
                        Yeni mahnı, akkord və ritm məlumatlarını kataloqa əlavə edin.
                      </p>
                    </div>
                    <Button
                      onClick={() => handleStartAddSong(searchQuery)}
                      className="w-full"
                    >
                      <Plus className="w-4 h-4" />
                      <span>Yeni Mahnı Əlavə Et</span>
                    </Button>
                  </div>
                )}

                {/* Recently Added Songs Card */}
                <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Clock className="w-4 h-4 text-amber-500" />
                      <span>Yeni Əlavə Olunanlar</span>
                    </h3>
                  </div>

                  <div className="divide-y divide-stone-100 dark:divide-stone-800">
                    {[...songs]
                      .sort((a, b) => {
                        const tDiff =
                          (Date.parse(b.createdAt || '') || 0) -
                          (Date.parse(a.createdAt || '') || 0);
                        return tDiff !== 0 ? tDiff : b.id - a.id;
                      })
                      .slice(0, 6)
                      .map((song) => (
                        <Link
                          key={song.id}
                          href={buildSongPath(song, songs)}
                          onClick={() => {
                            setSelectedSong(song);
                            trackSongView(song);
                          }}
                          className="py-3 flex items-center justify-between gap-3 group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CoverArtwork
                              src={song.coverUrl || song.albumCoverUrl || song.artistCoverUrl}
                              fallbackSrcs={[song.albumCoverUrl, song.artistCoverUrl]}
                              alt={song.title}
                              variant="song"
                              size="sm"
                            />
                            <div className="min-w-0">
                              <span className="text-sm font-medium text-stone-800 dark:text-stone-200 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors truncate block">
                                {song.title}
                              </span>
                              <span className="text-xs text-stone-500 dark:text-stone-400 truncate block">
                                {song.artistName}
                              </span>
                            </div>
                          </div>
                          <span className="text-xs font-mono text-stone-400 shrink-0">
                            {song.originalKey}
                          </span>
                        </Link>
                      ))}
                  </div>
                </div>

                {/* Artists Directory Card */}
                <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Users className="w-4 h-4 text-amber-500" />
                      <span>İfaçılar</span>
                    </h3>
                    <Link
                      href="/ifacilar"
                      className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Hamısı
                    </Link>
                  </div>

                  <div className="divide-y divide-stone-100 dark:divide-stone-800">
                    {popularArtists.slice(0, 6).map((art) => {
                      const count = songs.filter((s) => s.artistId === art.id).length;
                      return (
                        <div
                          key={art.id}
                          className="py-3 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedArtistFilter(art.id)}
                            className="flex items-center gap-3 text-sm font-medium text-stone-800 dark:text-stone-200 hover:text-amber-600 dark:hover:text-amber-400 transition-colors text-left cursor-pointer min-w-0"
                          >
                            <CoverArtwork
                              src={art.coverUrl}
                              alt={art.name}
                              variant="artist"
                              size="sm"
                            />
                            <span className="truncate">{art.name}</span>
                          </button>
                          <span className="text-xs font-mono text-stone-400 tabular-nums shrink-0">
                            {count} mahnı
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Albums Card */}
                <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-4 shadow-xs">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
                      <Disc className="w-4 h-4 text-amber-500" />
                      <span>Albomlar</span>
                    </h3>
                    <Link
                      href="/albomlar"
                      className="text-xs text-amber-600 dark:text-amber-400 hover:underline"
                    >
                      Hamısı
                    </Link>
                  </div>
                  <div className="divide-y divide-stone-100 dark:divide-stone-800 text-xs">
                    {popularAlbums.map((alb) => {
                      const art = artists.find((a) => a.id === alb.artistId);
                      return (
                        <Link
                          key={alb.id}
                          href="/albomlar"
                          className="py-3 flex items-center justify-between gap-3 cursor-pointer group"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <CoverArtwork
                              src={alb.coverUrl || art?.coverUrl}
                              alt={alb.title}
                              variant="album"
                              size="sm"
                            />
                            <div className="min-w-0">
                              <div className="font-medium text-sm text-stone-800 dark:text-stone-200 group-hover:text-amber-600 dark:group-hover:text-amber-400 transition-colors truncate">
                                {alb.title}
                              </div>
                              <div className="text-stone-500 truncate">{art?.name}</div>
                            </div>
                          </div>
                          {alb.releaseYear && (
                            <span className="font-mono text-stone-400 tabular-nums shrink-0">
                              {alb.releaseYear}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </aside>
            </div>
          </div>
        )}

        {/* Active Song View */}
        {activeView === 'song' && selectedSong && (
          <ChordProViewer
            key={selectedSong.id}
            song={selectedSong}
            allSongs={songs}
            onBack={() => navigateToCatalog(false)}
            onSelectArtist={(artistId) => {
              setSelectedArtistFilter(artistId);
              setActiveView('catalog');
              if (pathname !== '/' && typeof window !== 'undefined') {
                window.history.pushState(null, '', '/');
              }
            }}
            onEditSong={isAdmin ? handleEditSong : undefined}
          />
        )}

        {/* Artists View with iTunes Artist Photos */}
        {activeView === 'artists' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-stone-950 dark:text-stone-50">
                İfaçılar
              </h1>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                İfaçıya klikləyərək onun mahnı və akkordlarına baxın
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {artists.map((artist) => {
                const artistSongs = songs.filter((s) => s.artistId === artist.id);
                return (
                  <div
                    key={artist.id}
                    className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 flex flex-col justify-between space-y-4 shadow-xs"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center gap-4">
                        <CoverArtwork
                          src={artist.coverUrl}
                          alt={artist.name}
                          variant="artist"
                          size="lg"
                        />
                        <div>
                          <div className="text-xs text-amber-600 dark:text-amber-400 font-medium">
                            {artist.genre}
                          </div>
                          <h2 className="text-lg font-bold text-stone-950 dark:text-stone-50">
                            <Link
                              href={buildArtistPath(artist)}
                              className="hover:text-amber-600 dark:hover:text-amber-400 transition-colors"
                            >
                              {artist.name}
                            </Link>
                          </h2>
                        </div>
                      </div>
                      {artist.bio && (
                        <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                          {artist.bio}
                        </p>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-stone-100 dark:border-stone-800">
                      {artistSongs.map((s) => (
                        <Link
                          key={s.id}
                          href={buildSongPath(s, songs)}
                          onClick={() => {
                            setSelectedSong(s);
                            trackSongView(s);
                          }}
                          className="w-full flex items-center justify-between text-xs py-1.5 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                        >
                          <span className="font-medium">{s.title}</span>
                          <span className="font-mono text-amber-600 dark:text-amber-400">
                            {s.originalKey}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Albums View with High-Res iTunes Album Cover Artwork */}
        {activeView === 'albums' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-stone-950 dark:text-stone-50">
                Albomlar
              </h1>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Albomlar üzrə mahnı və akkord siyahısı
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {albums.map((album) => {
                const art = artists.find((a) => a.id === album.artistId);
                const albumSongs = songs.filter((s) => s.albumId === album.id);
                return (
                  <div
                    key={album.id}
                    className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 flex flex-col justify-between space-y-4 shadow-xs"
                  >
                    <div className="flex items-center gap-4">
                      <CoverArtwork
                        src={album.coverUrl || art?.coverUrl}
                        alt={album.title}
                        variant="album"
                        size="xl"
                      />
                      <div className="space-y-1 min-w-0">
                        <div className="text-xs text-amber-600 dark:text-amber-400 font-medium truncate">
                          {art?.name} {album.releaseYear ? `· ${album.releaseYear}` : ''}
                        </div>
                        <h2 className="text-lg font-bold text-stone-950 dark:text-stone-50 leading-snug">
                          {album.title}
                        </h2>
                      </div>
                    </div>

                    <div className="space-y-1.5 pt-3 border-t border-stone-100 dark:border-stone-800">
                      {albumSongs.map((s) => (
                        <Link
                          key={s.id}
                          href={buildSongPath(s, songs)}
                          onClick={() => {
                            setSelectedSong(s);
                            trackSongView(s);
                          }}
                          className="w-full flex items-center justify-between text-xs py-1.5 hover:text-amber-600 dark:hover:text-amber-400 transition-colors cursor-pointer"
                        >
                          <span className="font-medium">{s.title}</span>
                          <span className="font-mono text-amber-600 dark:text-amber-400">
                            {s.originalKey}
                          </span>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Chords Dictionary View */}
        {activeView === 'chords' && (
          <div className="space-y-6">
            <div>
              <h1 className="text-2xl font-bold text-stone-950 dark:text-stone-50">
                Gitara Akkordları
              </h1>
              <p className="text-sm text-stone-500 dark:text-stone-400 mt-1">
                Mahnılarda ən çox istifadə olunan akkordların barmaq düzülüşü
              </p>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-4">
              {COMMON_REFERENCE_CHORDS.map((ch) => (
                <ChordDiagramCard key={ch} chord={ch} />
              ))}
            </div>
          </div>
        )}

        {/* Account Management & Login/Register View */}
        {activeView === 'account' && (
          <AccountAuthView
            initialMode={authInitialMode}
            redirectToAddSong={redirectToAddSongAfterAuth || redirectToQuickRequestAfterAuth}
            prefillSongTitle={prefillSongTitle}
            isAdmin={isAdmin}
            songs={songs}
            pendingOrUserSongs={pendingOrUserSongs}
            songRequests={songRequests}
            onAuthSuccess={() => {
              if (redirectToQuickRequestAfterAuth) {
                setRedirectToQuickRequestAfterAuth(false);
                prepareQuickRequestFields(prefillSongTitle || searchQuery);
                setQuickRequestOpen(true);
                setActiveView('catalog');
              } else if (redirectToAddSongAfterAuth) {
                setRedirectToAddSongAfterAuth(false);
                setActiveView('admin');
              } else {
                setActiveView('account');
              }
            }}
            onGoToAddSong={(prefill) => {
              setEditingSong(null);
              setAdminFocusSection('editor');
              if (prefill !== undefined) setPrefillSongTitle(prefill);
              setActiveView('admin');
            }}
            onGoToSongRequests={() => {
              setEditingSong(null);
              setAdminFocusSection('requests');
              setActiveView('admin');
            }}
            onSelectSong={handleOpenSong}
            onEditSong={handleEditSong}
            onBackToCatalog={() => {
              setRedirectToAddSongAfterAuth(false);
              setRedirectToQuickRequestAfterAuth(false);
              setActiveView('catalog');
            }}
          />
        )}

        {/* Song Addition & Management Studio View (Admin only) */}
        {activeView === 'admin' && !isAdmin && (
          <div className="max-w-lg mx-auto my-12 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-8 text-center space-y-4 shadow-xs">
            <h1 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              Yalnız Admin Üçündür
            </h1>
            <p className="text-sm text-stone-600 dark:text-stone-400">
              {user
                ? 'Hələlik yeni mahnı əlavə etmək yalnız sayt admini tərəfindən mümkündür.'
                : 'Admin panelinə daxil olmaq üçün əvvəlcə admin hesabınızla giriş edin.'}
            </p>
            <div className="flex items-center justify-center gap-3 pt-1">
              {!user && (
                <Button onClick={() => handleOpenAuthOrAccount('login')}>
                  Admin Girişi
                </Button>
              )}
              <Button variant="outline" onClick={() => navigateToCatalog(false)}>
                Kataloqa Qayıt
              </Button>
            </div>
          </div>
        )}

        {activeView === 'admin' && isAdmin && (
          <AdminStudio
            key={`${editingSong?.id ?? 'new'}-${prefillSongTitle}`}
            songs={songs}
            pendingOrUserSongs={pendingOrUserSongs}
            songRequests={songRequests}
            artists={artists}
            albums={albums}
            idToken={idToken}
            isAdmin={isAdmin}
            userUid={user?.uid}
            userEmail={user?.email}
            prefillTitle={prefillSongTitle}
            initialFocusSection={adminFocusSection}
            onSignIn={() => handleOpenAuthOrAccount('login')}
            onBackToCatalog={() => setActiveView('catalog')}
            editingSong={editingSong}
            onCatalogUpdated={handleCatalogUpdated}
            onPendingSongsRefresh={refreshPendingOrUserSongs}
            onSongRequestsRefresh={refreshSongRequests}
            onSelectSongToView={handleOpenSong}
          />
        )}
      </main>

      {/* Clean Footer */}
      <footer className="border-t border-stone-200/80 dark:border-stone-800 bg-white dark:bg-stone-950 py-6 mt-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-500 dark:text-stone-400">
          <div className="flex items-center gap-2">
            <Music className="w-3.5 h-3.5 text-amber-500" />
            <span>Akkordum.com — Azərbaycan Mahnı Akkordları</span>
          </div>

          <div className="flex items-center gap-4">
            {isAdmin && (
              <button
                type="button"
                onClick={() => handleStartAddSong()}
                className="text-amber-600 dark:text-amber-400 font-medium hover:underline cursor-pointer"
              >
                + Mahnı Əlavə Et
              </button>
            )}
            {user ? (
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => handleOpenAuthOrAccount('login')}
                  className="font-medium text-stone-700 dark:text-stone-300 hover:underline cursor-pointer"
                >
                  {displayName || user.email}
                </button>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1 text-stone-700 dark:text-stone-300 hover:underline cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>Çıxış</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => handleOpenAuthOrAccount('login')}
                className="inline-flex items-center gap-1.5 text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200 transition-colors cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Daxil Ol / Qeydiyyat</span>
              </button>
            )}
          </div>
        </div>
      </footer>
    </div>
  );
}
