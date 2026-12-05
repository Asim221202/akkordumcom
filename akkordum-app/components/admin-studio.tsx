'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  parseChordPro,
  extractUniqueChords,
  transposeChordPro,
  shouldPreferFlatsForKey,
  MUSICAL_KEY_GROUPS,
} from '@/lib/chordpro';
import {
  doesArtistMatch,
  doesTitleMatch,
  type ItunesArtworkResult,
} from '@/lib/itunes';
import {
  formatLyricsWithSections,
  type SongLookupCandidate,
  type SongLookupResponse,
} from '@/lib/song-lookup';
import {
  createSongInFirestoreClient,
  updateSongInFirestoreClient,
  deleteSongInFirestoreClient,
  approveSongInFirestoreClient,
  createSongRequestInFirestoreClient,
  deleteSongRequestInFirestoreClient,
} from '@/src/lib/firestore-client';
import { ChordDiagramCard } from './chord-diagram';
import { ChordProLine } from './chordpro-line';
import { CoverArtwork } from './cover-artwork';
import { AdminDashboard } from './admin-dashboard';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Textarea } from './ui/textarea';
import {
  Plus,
  Save,
  Trash2,
  Edit3,
  Eye,
  Music2,
  Sparkles,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  LogIn,
  Search,
  Image as ImageIcon,
  ArrowLeft,
  Clock,
  Check,
  X,
  Send,
  Inbox,
  RefreshCw,
} from 'lucide-react';
import type {
  ArtistRecord,
  AlbumRecord,
  SongWithRelations,
  SongRequestRecord,
} from '@/src/db/repository';

interface AdminStudioProps {
  songs: SongWithRelations[];
  pendingOrUserSongs?: SongWithRelations[];
  songRequests?: SongRequestRecord[];
  artists: ArtistRecord[];
  albums: AlbumRecord[];
  idToken: string | null;
  isAdmin: boolean;
  userUid?: string | null;
  userEmail?: string | null;
  prefillTitle?: string;
  initialFocusSection?: 'editor' | 'requests' | 'approvals';
  onSignIn: () => void;
  onBackToCatalog?: () => void;
  editingSong?: SongWithRelations | null;
  onCatalogUpdated: (
    catalog: {
      songs: SongWithRelations[];
      artists: ArtistRecord[];
      albums: AlbumRecord[];
    },
    createdOrUpdatedSong?: SongWithRelations
  ) => void;
  onPendingSongsRefresh?: () => Promise<void> | void;
  onSongRequestsRefresh?: () => Promise<void> | void;
  onSelectSongToView: (song: SongWithRelations) => void;
}

const QUICK_CHORDS = [
  'Am',
  'Dm',
  'Em',
  'Bm',
  'Cm',
  'Gm',
  'F#m',
  'C#m',
  'G#m',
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
  'E7',
  'A7',
  'B7',
];
const QUICK_SECTIONS = [
  { label: 'İntro', token: '[İntro]\n' },
  { label: 'Bənd 1', token: '[Bənd 1]\n' },
  { label: 'Bənd 2', token: '[Bənd 2]\n' },
  { label: 'Nəqərat', token: '[Nəqərat]\n' },
  { label: 'Solo', token: '[Solo]\n' },
  { label: 'Outro', token: '[Outro]\n' },
];

export function AdminStudio({
  songs,
  pendingOrUserSongs = [],
  songRequests = [],
  artists,
  albums,
  idToken,
  isAdmin,
  userUid,
  userEmail,
  prefillTitle = '',
  initialFocusSection = 'editor',
  onSignIn,
  onBackToCatalog,
  editingSong,
  onCatalogUpdated,
  onPendingSongsRefresh,
  onSongRequestsRefresh,
  onSelectSongToView,
}: AdminStudioProps) {
  const [editId, setEditId] = useState<number | null>(editingSong?.id ?? null);
  const [editingSongIsPending, setEditingSongIsPending] = useState<boolean>(
    editingSong ? editingSong.isPublished === false : false
  );
  const [fulfillingRequest, setFulfillingRequest] = useState<SongRequestRecord | null>(null);
  const [songSearchQuery, setSongSearchQuery] = useState(prefillTitle || '');
  const [showManualFields, setShowManualFields] = useState<boolean>(Boolean(editingSong));
  const [lookupNoMatchQuery, setLookupNoMatchQuery] = useState<string | null>(null);

  const [title, setTitle] = useState(editingSong?.title ?? prefillTitle);
  const [artistMode, setArtistMode] = useState<'existing' | 'new'>('existing');
  const [selectedArtistId, setSelectedArtistId] = useState<number | ''>(
    editingSong?.artistId ?? ''
  );
  const [newArtistName, setNewArtistName] = useState('');
  const [newArtistGenre, setNewArtistGenre] = useState('Azərbaycan Rok / Akustik');
  const [newArtistCoverUrl, setNewArtistCoverUrl] = useState('');

  const [albumMode, setAlbumMode] = useState<'existing' | 'new'>('existing');
  const [selectedAlbumId, setSelectedAlbumId] = useState<number | ''>(
    editingSong?.albumId ?? ''
  );
  const [newAlbumTitle, setNewAlbumTitle] = useState('');
  const [newAlbumYear, setNewAlbumYear] = useState<number>(new Date().getFullYear());
  const [newAlbumCoverUrl, setNewAlbumCoverUrl] = useState('');

  const [coverUrl, setCoverUrl] = useState(editingSong?.coverUrl ?? '');
  const [refreshingCover, setRefreshingCover] = useState(false);
  const [lookupCandidates, setLookupCandidates] = useState<SongLookupCandidate[]>([]);
  const [lookingUpSong, setLookingUpSong] = useState(false);

  const [originalKey, setOriginalKey] = useState(editingSong?.originalKey ?? 'Am');
  const [capo, setCapo] = useState<number>(editingSong?.capo ?? 0);
  const [tempo, setTempo] = useState<number>(editingSong?.tempo ?? 105);
  const [timeSignature, setTimeSignature] = useState(editingSong?.timeSignature ?? '4/4');
  const [rhythmPattern, setRhythmPattern] = useState(
    editingSong?.rhythmPattern ?? '↓ ↓ ↑ ↑ ↓ ↑'
  );
  const [difficulty, setDifficulty] = useState(editingSong?.difficulty ?? 'Orta');
  const [isFeatured, setIsFeatured] = useState(editingSong?.isFeatured ?? true);
  const [chordProContent, setChordProContent] = useState(
    editingSong?.chordProContent ?? ''
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const editorFormRef = useRef<HTMLFormElement | null>(null);
  const requestsSectionRef = useRef<HTMLDivElement | null>(null);
  const approvalsSectionRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (initialFocusSection === 'requests' && requestsSectionRef.current) {
      requestsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else if (initialFocusSection === 'approvals' && approvalsSectionRef.current) {
      approvalsSectionRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [initialFocusSection]);

  const filteredAlbums = useMemo(
    () =>
      artistMode === 'existing' && selectedArtistId
        ? albums.filter((alb) => alb.artistId === Number(selectedArtistId))
        : [],
    [albums, artistMode, selectedArtistId]
  );

  const previewPreferFlats = useMemo(
    () => shouldPreferFlatsForKey(originalKey),
    [originalKey]
  );

  const previewLines = useMemo(
    () => parseChordPro(chordProContent, 0, previewPreferFlats),
    [chordProContent, previewPreferFlats]
  );

  const previewChords = useMemo(
    () => extractUniqueChords(chordProContent, 0, previewPreferFlats),
    [chordProContent, previewPreferFlats]
  );

  const currentArtistName = useMemo(() => {
    if (artistMode === 'new') return newArtistName.trim();
    if (!selectedArtistId) return '';
    const found = artists.find((a) => a.id === Number(selectedArtistId));
    return found?.name || '';
  }, [artistMode, newArtistName, artists, selectedArtistId]);

  const currentAlbumTitle = useMemo(() => {
    if (albumMode === 'new') return newAlbumTitle.trim();
    if (!selectedAlbumId) return '';
    const found = albums.find((al) => al.id === Number(selectedAlbumId));
    return found?.title || '';
  }, [albumMode, newAlbumTitle, albums, selectedAlbumId]);

  // Automatically resolve song cover artwork in the background once title & artist are present
  useEffect(() => {
    const cleanTitle = title.trim();
    if (!cleanTitle || !currentArtistName || coverUrl) return;

    const timer = window.setTimeout(async () => {
      try {
        const params = new URLSearchParams();
        params.set('artist', currentArtistName);
        params.set('title', cleanTitle);
        if (currentAlbumTitle) params.set('album', currentAlbumTitle);
        params.set('limit', '6');

        const res = await fetch(`/api/itunes?${params.toString()}`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          bestMatch: ItunesArtworkResult | null;
        };
        if (data.bestMatch?.artworkUrl) {
          setCoverUrl((prev) => prev || data.bestMatch!.artworkUrl);
          if (data.bestMatch.artistArtworkUrl) {
            setNewArtistCoverUrl((prev) => prev || data.bestMatch!.artistArtworkUrl || '');
          }
        }
      } catch {
        // Silent background cover resolution
      }
    }, 500);

    return () => window.clearTimeout(timer);
  }, [title, currentArtistName, currentAlbumTitle, coverUrl]);

  const handleRefreshCoverArtwork = async () => {
    const cleanTitle = title.trim();
    const cleanArtist = currentArtistName.trim();
    if (!cleanTitle && !cleanArtist) return;

    setRefreshingCover(true);
    try {
      const params = new URLSearchParams();
      if (cleanArtist) params.set('artist', cleanArtist);
      if (cleanTitle) params.set('title', cleanTitle);
      if (currentAlbumTitle) params.set('album', currentAlbumTitle);
      params.set('limit', '6');

      const res = await fetch(`/api/itunes?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        bestMatch: ItunesArtworkResult | null;
      };
      if (data.bestMatch?.artworkUrl) {
        setCoverUrl(data.bestMatch.artworkUrl);
        if (data.bestMatch.artistArtworkUrl) {
          setNewArtistCoverUrl(data.bestMatch.artistArtworkUrl);
        }
        setNewAlbumCoverUrl((prev) => prev || data.bestMatch!.artworkUrl);
        setStatusMsg('Mahnının üz qabığı şəkli uğurla tapıldı və yeniləndi.');
      } else {
        setErrorMsg(
          'Bu mahnı üçün avtomatik qapaq şəkli tapılmadı. Aşağıdakı qapaq linki xanasından şəkil linki əlavə edə bilərsiniz.'
        );
      }
    } catch {
      setErrorMsg('Qapaq şəkli axtarılarkən şəbəkə xətası baş verdi.');
    } finally {
      setRefreshingCover(false);
    }
  };

  const pendingRequests = useMemo(
    () => pendingOrUserSongs.filter((s) => s.isPublished === false),
    [pendingOrUserSongs]
  );

  const allKnownSongs = useMemo(() => {
    const map = new Map<number, SongWithRelations>();
    pendingOrUserSongs.forEach((s) => map.set(s.id, s));
    songs.forEach((s) => {
      if (!map.has(s.id)) map.set(s.id, s);
    });
    return Array.from(map.values());
  }, [songs, pendingOrUserSongs]);

  const userSubmittedSongs = useMemo(() => {
    if (!userUid) return [];
    return allKnownSongs.filter((s) => s.authorUid === userUid);
  }, [allKnownSongs, userUid]);

  const isAuthenticated = Boolean(userUid || userEmail || idToken);

  if (!isAuthenticated) {
    return (
      <div className="max-w-lg mx-auto my-12 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 p-8 text-center space-y-5 shadow-xs">
        <div className="w-12 h-12 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-bold text-stone-950 dark:text-stone-50">
            Mahnı Əlavə Etmək Üçün Hesaba Daxil Olun
          </h1>
          <p className="text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            Kataloqa yeni mahnı və akkord sorğusu göndərmək üçün hesabınıza daxil olun və ya qeydiyyatdan keçin.
          </p>
        </div>
        <div className="pt-2">
          <Button onClick={onSignIn}>
            <LogIn className="w-4 h-4" />
            <span>Daxil Ol / Qeydiyyat</span>
          </Button>
        </div>
      </div>
    );
  }

  const applyLookupCandidate = async (candidate: SongLookupCandidate) => {
    setErrorMsg(null);
    setLookupNoMatchQuery(null);
    if (candidate.title) {
      setTitle(candidate.title);
    }

    // Match or fill artist (using diacritic & fuzzy matching)
    if (candidate.artistName) {
      const matchedArtist = artists.find(
        (a) =>
          a.name.toLowerCase() === candidate.artistName.toLowerCase() ||
          doesArtistMatch(a.name, candidate.artistName)
      );
      if (matchedArtist) {
        setArtistMode('existing');
        setSelectedArtistId(matchedArtist.id);
      } else {
        setArtistMode('new');
        setNewArtistName(candidate.artistName);
        if (candidate.genre) {
          setNewArtistGenre(candidate.genre);
        }
        if (candidate.artistCoverUrl || candidate.coverUrl) {
          setNewArtistCoverUrl(candidate.artistCoverUrl || candidate.coverUrl || '');
        }
      }
    }

    // Match or fill album (using diacritic & fuzzy matching)
    if (candidate.albumTitle) {
      const matchedAlbum = albums.find(
        (al) =>
          al.title.toLowerCase() === candidate.albumTitle!.toLowerCase() ||
          doesTitleMatch(al.title, candidate.albumTitle)
      );
      if (matchedAlbum) {
        setAlbumMode('existing');
        setSelectedAlbumId(matchedAlbum.id);
      } else {
        setAlbumMode('new');
        setNewAlbumTitle(candidate.albumTitle);
        if (candidate.releaseYear) {
          setNewAlbumYear(candidate.releaseYear);
        }
        if (candidate.coverUrl) {
          setNewAlbumCoverUrl(candidate.coverUrl);
        }
      }
    } else {
      setAlbumMode('existing');
      setSelectedAlbumId('');
    }

    // Always update coverUrl cleanly (clearing any previous song's stale cover)
    setCoverUrl(candidate.coverUrl || '');

    // If this candidate lacks a cover URL, immediately try targeted iTunes/Deezer cover lookup
    if (!candidate.coverUrl && candidate.title && candidate.artistName) {
      const coverParams = new URLSearchParams({
        artist: candidate.artistName,
        title: candidate.title,
        limit: '6',
      });
      if (candidate.albumTitle) coverParams.set('album', candidate.albumTitle);
      void fetch(`/api/itunes?${coverParams.toString()}`)
        .then((res) => (res.ok ? res.json() : null))
        .then((data: { bestMatch?: ItunesArtworkResult | null } | null) => {
          if (data?.bestMatch?.artworkUrl) {
            setCoverUrl(data.bestMatch.artworkUrl);
            if (data.bestMatch.artistArtworkUrl) {
              setNewArtistCoverUrl((prev) => prev || data.bestMatch!.artistArtworkUrl || '');
            }
            setNewAlbumCoverUrl((prev) => prev || data.bestMatch!.artworkUrl);
          }
        })
        .catch(() => {});
    }

    if (candidate.lyrics) {
      setChordProContent(formatLyricsWithSections(candidate.lyrics));
      setStatusMsg(
        `"${candidate.title}" (${candidate.artistName}${
          candidate.albumTitle ? ` · ${candidate.albumTitle}` : ''
        }) seçildi — adı, ifaçısı, albomu və bölmələrə ayrılmış sözləri ([İntro], [Bənd], [Nəqərat]) dolduruldu!`
      );
      return;
    }

    // If this candidate came from iTunes/Deezer without pre-attached lyrics, fetch its lyrics specifically
    if (candidate.title && candidate.artistName) {
      setLookingUpSong(true);
      try {
        const params = new URLSearchParams({
          title: candidate.title,
          artist: candidate.artistName,
        });
        const res = await fetch(`/api/song-lookup?${params.toString()}`);
        if (res.ok) {
          const detail = (await res.json()) as SongLookupResponse;
          const lrcFound =
            detail.bestMatch?.lyrics ||
            detail.candidates.find((c) => Boolean(c.lyrics))?.lyrics;
          if (lrcFound) {
            setChordProContent(formatLyricsWithSections(lrcFound));
            setStatusMsg(
              `"${candidate.title}" (${candidate.artistName}) seçildi — adı, ifaçısı, albomu və sözləri avtomatik əlavə olundu!`
            );
            return;
          }
        }
      } catch {
        // Ignore secondary lyric fetch error
      } finally {
        setLookingUpSong(false);
      }
    }

    // Even if external lyrics weren't found for this specific track, pre-populate the section template
    setChordProContent((prev) =>
      prev.trim()
        ? prev
        : `[İntro]\n\n[Bənd 1]\n\n[Nəqərat]\n\n[Bənd 2]\n`
    );
    setStatusMsg(
      `"${candidate.title}" (${candidate.artistName}${
        candidate.albumTitle ? ` · ${candidate.albumTitle}` : ''
      }) seçildi — mahnının adı, ifaçısı və albomu dolduruldu!`
    );
  };

  const handleLookupSongLyricsAndAlbum = async (overrideQuery?: string) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setLookupNoMatchQuery(null);

    const rawSearch = (overrideQuery ?? songSearchQuery).trim();
    const searchTitle = title.trim();
    const searchArtist = currentArtistName;

    if (!rawSearch && !searchTitle && !searchArtist) {
      setErrorMsg('Axtarış xanasında mahnının və ya ifaçının adını yazın.');
      return;
    }

    setLookingUpSong(true);
    try {
      const params = new URLSearchParams();
      if (rawSearch) {
        params.set('q', rawSearch);
      } else {
        if (searchTitle) params.set('title', searchTitle);
        if (searchArtist) params.set('artist', searchArtist);
      }

      const res = await fetch(`/api/song-lookup?${params.toString()}`);
      if (!res.ok) {
        throw new Error('Məlumatları əldə etmək mümkün olmadı.');
      }

      const data = (await res.json()) as SongLookupResponse;
      setLookupCandidates(data.candidates || []);

      if (data.bestMatch) {
        await applyLookupCandidate(data.bestMatch);
      } else {
        const fallbackQuery = rawSearch || searchTitle;
        setLookupNoMatchQuery(fallbackQuery);
        if (fallbackQuery.includes(' - ')) {
          const [left, ...rest] = fallbackQuery.split(' - ');
          const parsedArtist = left.trim();
          const parsedTitle = rest.join(' - ').trim();
          if (parsedTitle) setTitle(parsedTitle);
          const matchedArt = artists.find((a) => doesArtistMatch(a.name, parsedArtist));
          if (matchedArt) {
            setArtistMode('existing');
            setSelectedArtistId(matchedArt.id);
          } else if (parsedArtist) {
            setArtistMode('new');
            setNewArtistName(parsedArtist);
          }
        } else if (fallbackQuery) {
          setTitle(fallbackQuery);
        }
        setShowManualFields(true);
      }
    } catch {
      setErrorMsg('Mahnı axtarışı zamanı xəta baş verdi.');
    } finally {
      setLookingUpSong(false);
    }
  };

  const handleStudioQuickRequest = async () => {
    setErrorMsg(null);
    setStatusMsg(null);

    const rawQ = (title.trim() || songSearchQuery.trim() || lookupNoMatchQuery || '').trim();
    if (!rawQ) {
      setErrorMsg('Zəhmət olmasa mahnının adını yazın.');
      return;
    }

    let reqTitle = rawQ;
    let reqArtist = currentArtistName || 'Digər İfaçılar';
    if (rawQ.includes(' - ') && !currentArtistName) {
      const [left, ...rest] = rawQ.split(' - ');
      reqArtist = left.trim() || 'Digər İfaçılar';
      reqTitle = rest.join(' - ').trim() || rawQ;
    }

    setSubmitting(true);
    try {
      const createdRequestId = await createSongRequestInFirestoreClient(
        {
          title: reqTitle,
          artistName: reqArtist,
          note: '',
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
          note: '',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'İstək göndərilərkən xəta baş verdi.');
      }

      if (onSongRequestsRefresh) {
        await onSongRequestsRefresh();
      }
      setLookupNoMatchQuery(null);
      setStatusMsg(
        `"${reqTitle}" (${reqArtist}) üçün mahnı istəyiniz adminlərin "Mahnı İstəkləri" bölməsinə göndərildi!`
      );
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'İstək göndərilərkən xəta baş verdi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  /**
   * Admin clicks "Gör və Mahnını Əlavə Et" on a user's Song Request in the "Mahnı İstəkləri" queue.
   * Loads the requested song into the editor and triggers automatic lyrics + album lookup.
   */
  const handleStartFulfillingRequest = async (req: SongRequestRecord) => {
    setErrorMsg(null);
    setStatusMsg(null);
    setEditId(null);
    setEditingSongIsPending(false);
    setFulfillingRequest(req);
    setTitle(req.title);

    const hasSpecificArtist =
      req.artistName &&
      req.artistName.trim() !== '' &&
      req.artistName.trim() !== 'Digər İfaçılar';

    if (hasSpecificArtist) {
      const matchedArtist = artists.find(
        (a) =>
          a.name.trim().toLowerCase() === req.artistName.trim().toLowerCase() ||
          doesArtistMatch(a.name, req.artistName)
      );
      if (matchedArtist) {
        setArtistMode('existing');
        setSelectedArtistId(matchedArtist.id);
      } else {
        setArtistMode('new');
        setNewArtistName(req.artistName.trim());
      }
    } else {
      setArtistMode('existing');
      setSelectedArtistId('');
      setNewArtistName('');
    }

    const combinedQuery = hasSpecificArtist
      ? `${req.artistName.trim()} ${req.title.trim()}`
      : req.title.trim();

    setSongSearchQuery(combinedQuery);
    setShowManualFields(true);

    if (editorFormRef.current) {
      editorFormRef.current.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }

    await handleLookupSongLyricsAndAlbum(combinedQuery);
  };

  const handleDeleteSongRequest = async (req: SongRequestRecord) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteSongRequestInFirestoreClient(req.id, Boolean(req.isLegacySongDoc));
      const headers: Record<string, string> = {};
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      await fetch(`/api/song-requests?id=${req.id}`, {
        method: 'DELETE',
        headers,
      });
      if (fulfillingRequest?.id === req.id) {
        setFulfillingRequest(null);
      }
      if (onSongRequestsRefresh) {
        await onSongRequestsRefresh();
      }
      if (req.isLegacySongDoc && onPendingSongsRefresh) {
        await onPendingSongsRefresh();
      }
      setStatusMsg(`"${req.title}" mahnı istəyi siyahıdan silindi.`);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Mahnı istəyini silmək mümkün olmadı.'
      );
    }
  };

  const handleFormatCurrentLyricsWithSections = () => {
    if (!chordProContent.trim()) return;
    setChordProContent(formatLyricsWithSections(chordProContent));
    setStatusMsg('Mahnı sözləri [İntro], [Bənd] və [Nəqərat] bölmələrinə ayrıldı.');
  };

  const insertTokenAtCursor = (token: string) => {
    const el = textareaRef.current;
    if (!el) {
      setChordProContent((prev) => `${prev}${token}`);
      return;
    }
    const start = el.selectionStart ?? chordProContent.length;
    const end = el.selectionEnd ?? chordProContent.length;
    const updated =
      chordProContent.slice(0, start) + token + chordProContent.slice(end);
    setChordProContent(updated);
    window.setTimeout(() => {
      el.focus();
      const newPos = start + token.length;
      el.setSelectionRange(newPos, newPos);
    }, 10);
  };

  const handleTransposeSource = (semitones: number) => {
    setChordProContent((prev) => transposeChordPro(prev, semitones, false));
  };

  const loadSongIntoEditor = (s: SongWithRelations) => {
    setFulfillingRequest(null);
    setEditId(s.id);
    setEditingSongIsPending(s.isPublished === false);
    setSongSearchQuery(`${s.artistName} ${s.title}`);
    setShowManualFields(true);
    setTitle(s.title);
    setArtistMode('existing');
    setSelectedArtistId(s.artistId);
    setAlbumMode('existing');
    setSelectedAlbumId(s.albumId ?? '');
    setCoverUrl(s.coverUrl ?? '');
    setOriginalKey(s.originalKey);
    setCapo(s.capo);
    setTempo(s.tempo);
    setTimeSignature(s.timeSignature);
    setRhythmPattern(s.rhythmPattern);
    setDifficulty(s.difficulty);
    setIsFeatured(s.isFeatured);
    setChordProContent(s.chordProContent);
    setErrorMsg(null);
    setStatusMsg(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const resetForm = () => {
    setFulfillingRequest(null);
    setEditId(null);
    setEditingSongIsPending(false);
    setSongSearchQuery('');
    setShowManualFields(false);
    setTitle('');
    setArtistMode('existing');
    setSelectedArtistId('');
    setNewArtistName('');
    setNewArtistCoverUrl('');
    setAlbumMode('existing');
    setSelectedAlbumId('');
    setNewAlbumTitle('');
    setNewAlbumCoverUrl('');
    setCoverUrl('');
    setLookupCandidates([]);
    setOriginalKey('Am');
    setCapo(0);
    setTempo(105);
    setTimeSignature('4/4');
    setRhythmPattern('↓ ↓ ↑ ↑ ↓ ↑');
    setDifficulty('Orta');
    setIsFeatured(true);
    setChordProContent('');
    setErrorMsg(null);
  };

  const handleFormKeyDown = (e: React.KeyboardEvent<HTMLFormElement>) => {
    if (e.key !== 'Enter') return;
    const target = e.target as HTMLElement | null;
    if (!target) return;
    if (target.tagName === 'INPUT' || target.tagName === 'SELECT') {
      e.preventDefault();
      if (
        (target.id === 'song-search-input' || target.id === 'song-title-input') &&
        !lookingUpSong
      ) {
        void handleLookupSongLyricsAndAlbum();
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!title.trim()) {
      setErrorMsg(
        'Zəhmət olmasa yuxarıdakı axtarış xanasından mahnını tapıb seçin və ya adı əllə daxil edin.'
      );
      return;
    }
    if (artistMode === 'existing' && !selectedArtistId) {
      setErrorMsg('Zəhmət olmasa mahnını axtarışdan seçin və ya ifaçını təyin edin.');
      return;
    }
    if (artistMode === 'new' && !newArtistName.trim()) {
      setErrorMsg('Yeni ifaçı adını daxil edin və ya mövcud ifaçını seçin.');
      return;
    }
    if (!chordProContent.trim()) {
      setErrorMsg('Mahnı sözləri və akkordları daxil edin.');
      return;
    }

    setSubmitting(true);
    try {
      let finalCoverUrl = coverUrl.trim();
      let finalArtistCover = newArtistCoverUrl.trim();
      let finalAlbumCover = newAlbumCoverUrl.trim();

      // Auto-resolve cover artwork if empty
      if (!finalCoverUrl && currentArtistName) {
        try {
          const params = new URLSearchParams();
          params.set('artist', currentArtistName);
          params.set('title', title.trim());
          if (currentAlbumTitle) params.set('album', currentAlbumTitle);
          const coverRes = await fetch(`/api/itunes?${params.toString()}`);
          if (coverRes.ok) {
            const coverData = (await coverRes.json()) as {
              bestMatch: ItunesArtworkResult | null;
            };
            if (coverData.bestMatch?.artworkUrl) {
              finalCoverUrl = coverData.bestMatch.artworkUrl;
              setCoverUrl(finalCoverUrl);
              if (!finalAlbumCover) finalAlbumCover = finalCoverUrl;
            }
          }
        } catch {
          // Server-side fallback will handle cover resolution if needed
        }
      }

      if (artistMode === 'new' && !finalArtistCover && newArtistName.trim()) {
        try {
          const params = new URLSearchParams();
          params.set('artist', newArtistName.trim());
          params.set('entity', 'musicArtist');
          const artistCoverRes = await fetch(`/api/itunes?${params.toString()}`);
          if (artistCoverRes.ok) {
            const artistCoverData = (await artistCoverRes.json()) as {
              bestMatch: ItunesArtworkResult | null;
            };
            if (artistCoverData.bestMatch?.artworkUrl) {
              finalArtistCover = artistCoverData.bestMatch.artworkUrl;
            }
          }
        } catch {
          // Ignore artist cover lookup errors
        }
      }

      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }

      const finalContent = chordProContent.includes('[')
        ? chordProContent
        : formatLyricsWithSections(chordProContent);

      const payload = {
        title: title.trim(),
        artistId: artistMode === 'existing' ? Number(selectedArtistId) : undefined,
        newArtistName: artistMode === 'new' ? newArtistName.trim() : undefined,
        newArtistGenre: artistMode === 'new' ? newArtistGenre.trim() : undefined,
        newArtistCoverUrl: artistMode === 'new' ? finalArtistCover : undefined,
        albumId:
          albumMode === 'existing' && selectedAlbumId
            ? Number(selectedAlbumId)
            : null,
        newAlbumTitle: albumMode === 'new' ? newAlbumTitle.trim() : undefined,
        newAlbumYear: albumMode === 'new' ? Number(newAlbumYear) : undefined,
        newAlbumCoverUrl: albumMode === 'new' ? finalAlbumCover : undefined,
        coverUrl: finalCoverUrl,
        originalKey,
        capo: Number(capo),
        tempo: Number(tempo),
        timeSignature,
        rhythmPattern,
        difficulty,
        chordProContent: finalContent,
        isFeatured,
        isPublished: isAdmin ? true : false,
      };

      let createdFirestoreId = 0;
      if (!editId) {
        createdFirestoreId = await createSongInFirestoreClient(
          payload,
          { songs, artists, albums },
          isAdmin,
          pendingOrUserSongs
        );
      } else {
        await updateSongInFirestoreClient(
          editId,
          payload,
          { songs, artists, albums },
          allKnownSongs,
          isAdmin
        );
      }

      const url = editId ? `/api/songs/${editId}` : '/api/songs';
      const method = editId ? 'PUT' : 'POST';

      const res = await fetch(url, {
        method,
        headers,
        body: JSON.stringify(
          !editId && createdFirestoreId > 0
            ? { ...payload, id: createdFirestoreId }
            : payload
        ),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Əməliyyat zamanı xəta baş verdi.');
      }

      // If this song was added to fulfill a user's Song Request, automatically remove that request
      if (fulfillingRequest) {
        try {
          await deleteSongRequestInFirestoreClient(
            fulfillingRequest.id,
            Boolean(fulfillingRequest.isLegacySongDoc)
          );
          await fetch(`/api/song-requests?id=${fulfillingRequest.id}`, {
            method: 'DELETE',
            headers,
          });
          setFulfillingRequest(null);
          if (onSongRequestsRefresh) {
            await onSongRequestsRefresh();
          }
        } catch {
          // Ignore cleanup error
        }
      }

      if (isAdmin) {
        setStatusMsg(
          editId
            ? editingSongIsPending
              ? `"${data.song.title}" üzərində düzəlişlər yadda saxlanıldı və mahnı təsdiqlənərək yayımlandı!`
              : `"${data.song.title}" uğurla yeniləndi!`
            : `"${data.song.title}" kataloqa əlavə edildi və yayımlandı!`
        );
        setEditingSongIsPending(false);
      } else {
        setStatusMsg(
          editId
            ? `"${data.song.title}" sorğunuz yeniləndi və admin təsdiqi gözləyir.`
            : `"${data.song.title}" mahnı sorğunuz adminlərə göndərildi! Admin tərəfindən yoxlanılıb təsdiqləndikdən sonra kataloqda yayımlanacaq.`
        );
      }

      onCatalogUpdated(data.catalog, isAdmin ? data.song : undefined);
      if (onPendingSongsRefresh) {
        await onPendingSongsRefresh();
      }
      if (!editId) {
        setSongSearchQuery('');
        setShowManualFields(false);
        setTitle('');
        setSelectedArtistId('');
        setNewArtistName('');
        setSelectedAlbumId('');
        setNewAlbumTitle('');
        setCoverUrl('');
        setChordProContent('');
        setLookupCandidates([]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Xəta baş verdi.';
      setErrorMsg(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleApproveSong = async (song: SongWithRelations) => {
    if (!isAdmin) return;
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await approveSongInFirestoreClient(song.id);
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch(`/api/songs/${song.id}`, {
        method: 'PUT',
        headers,
        body: JSON.stringify({ action: 'approve' }),
      });
      if (res.ok) {
        const data = await res.json();
        onCatalogUpdated(data.catalog, data.song);
      }
      if (onPendingSongsRefresh) {
        await onPendingSongsRefresh();
      }
      setStatusMsg(`"${song.title}" təsdiqləndi və əsas kataloqda yayımlandı!`);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Mahnını təsdiqləmək mümkün olmadı.'
      );
    }
  };

  const handleDeleteSong = async (
    songId: number,
    songTitle: string,
    isRejectingRequest = false
  ) => {
    setErrorMsg(null);
    setStatusMsg(null);
    try {
      await deleteSongInFirestoreClient(songId);
      const headers: Record<string, string> = {};
      if (idToken) {
        headers.Authorization = `Bearer ${idToken}`;
      }
      const res = await fetch(`/api/songs/${songId}`, {
        method: 'DELETE',
        headers,
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Mahnını silmək mümkün olmadı.');
      }
      setStatusMsg(
        isRejectingRequest
          ? `"${songTitle}" mahnı sorğusu rədd edildi və silindi.`
          : `"${songTitle}" kataloqdan silindi.`
      );
      if (editId === songId) {
        resetForm();
      }
      onCatalogUpdated(data.catalog);
      if (onPendingSongsRefresh) {
        await onPendingSongsRefresh();
      }
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Silinmə xətası');
    }
  };

  return (
    <div className="space-y-8">
      {onBackToCatalog && (
        <div>
          <button
            type="button"
            onClick={onBackToCatalog}
            className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Ana səhifəyə qayıt</span>
          </button>
        </div>
      )}

      {/* Admin Overview Dashboard */}
      {isAdmin && !editId && !fulfillingRequest && (
        <AdminDashboard
          songs={songs}
          pendingOrUserSongs={pendingOrUserSongs}
          songRequests={songRequests}
          artists={artists}
          albums={albums}
          onEditSong={(song) => {
            loadSongIntoEditor(song);
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          onSelectSongToView={onSelectSongToView}
          onJumpToEditor={() => {
            document
              .getElementById('admin-song-editor-banner')
              ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
          onJumpToRequests={() => {
            requestsSectionRef.current?.scrollIntoView({
              behavior: 'smooth',
              block: 'start',
            });
          }}
        />
      )}

      {/* Studio Banner */}
      <div id="admin-song-editor-banner" className="scroll-mt-20" />
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
              {editId
                ? editingSongIsPending && isAdmin
                  ? 'Mahnı Sorğusunu Yoxla və Düzəliş Et'
                  : 'Mahnı və Akkord Redaktoru'
                : fulfillingRequest
                ? `İstək Üzrə Mahnı Əlavə Et: "${fulfillingRequest.title}"`
                : isAdmin
                ? 'Yeni Mahnı və Akkord Əlavə Et'
                : 'Yeni Mahnı Sorğusu Göndər'}
            </h1>
            {!isAdmin && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                <Clock className="w-3.5 h-3.5" />
                <span>Admin təsdiqi ilə yayımlanır</span>
              </span>
            )}
          </div>
          <p className="text-sm text-stone-500 dark:text-stone-400">
            {isAdmin
              ? 'İstifadəçilərdən gələn mahnı istəklərinə baxıb əlavə edin, hazır göndərilmiş mahnıları təsdiqləyin və ya yeni mahnı yaradın.'
              : 'Əlavə etdiyiniz mahnı adminlərə sorğu kimi göndərilir. Admin yoxlayıb təsdiqlədikdən sonra saytda yayımlanır.'}
          </p>
        </div>
        {(editId || fulfillingRequest) && (
          <Button variant="outline" size="sm" onClick={resetForm}>
            <Plus className="w-4 h-4" />
            <span>Yeni Mahnı Rejiminə Keç</span>
          </Button>
        )}
      </div>

      {/* ADMIN SECTION 1: Gələn Mahnı İstəkləri (İstifadəçilərin axtarışda tapmayıb istədiyi mahnılar) */}
      {isAdmin && (
        <div
          id="admin-song-requests-section"
          ref={requestsSectionRef}
          className="rounded-2xl border border-sky-500/40 bg-sky-500/5 dark:bg-sky-500/10 overflow-hidden shadow-xs"
        >
          <div className="p-5 sm:p-6 border-b border-sky-500/20 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-sky-500 text-stone-950 flex items-center justify-center shrink-0 font-bold">
                <Inbox className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-950 dark:text-stone-50">
                  Mahnı İstəkləri ({songRequests.length})
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-300">
                  İstifadəçilərin axtarışda tapmayıb sayta əlavə olunmasını istədiyi mahnılar — buradan görüb bir kliklə axtarışa və redaktora yükləyərək əlavə edə bilərsiniz
                </p>
              </div>
            </div>
          </div>

          {songRequests.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Hazırda istifadəçilər tərəfindən göndərilmiş yeni mahnı istəyi yoxdur.
            </div>
          ) : (
            <div className="divide-y divide-sky-500/20">
              {songRequests.map((req) => {
                const isBeingFulfilled = fulfillingRequest?.id === req.id;
                return (
                  <div
                    key={req.id}
                    className={`p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors ${
                      isBeingFulfilled
                        ? 'bg-sky-500/15 dark:bg-sky-500/20'
                        : 'bg-white/80 dark:bg-stone-900/60'
                    }`}
                  >
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-stone-950 dark:text-stone-50">
                          {req.title}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-sky-500/20 text-sky-800 dark:text-sky-300">
                          Mahnı İstəyi
                        </span>
                        {isBeingFulfilled && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500 text-stone-950">
                            Redaktorda açıqdır
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-stone-600 dark:text-stone-300">
                        İfaçı:{' '}
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {req.artistName || 'Göstərilməyib'}
                        </span>
                        {req.note ? ` · Qeyd: "${req.note}"` : ''}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        type="button"
                        onClick={() => void handleStartFulfillingRequest(req)}
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Gör və Mahnını Əlavə Et</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        onClick={() => void handleDeleteSongRequest(req)}
                        className="text-red-600 hover:text-red-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>İstəyi Sil</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ADMIN SECTION 2: Təsdiq Gözləyən Hazır Mahnılar (İstifadəçilərin söz və akkordları ilə əlavə etdiyi mahnılar) */}
      {isAdmin && (
        <div
          id="admin-pending-approvals-section"
          ref={approvalsSectionRef}
          className="rounded-2xl border border-amber-500/40 bg-amber-500/5 dark:bg-amber-500/10 overflow-hidden shadow-xs"
        >
          <div className="p-5 sm:p-6 border-b border-amber-500/20 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center shrink-0 font-bold">
                <Clock className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-base font-bold text-stone-950 dark:text-stone-50">
                  Təsdiq Gözləyən Hazır Mahnılar ({pendingRequests.length})
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-300">
                  İstifadəçilər tərəfindən sözləri və akkordları yazılıb göndərilmiş mahnıları təsdiqləyin, üzərində düzəliş edin və ya rədd edin
                </p>
              </div>
            </div>
          </div>

          {pendingRequests.length === 0 ? (
            <div className="p-6 text-center text-xs sm:text-sm text-stone-500 dark:text-stone-400">
              Hazırda təsdiq gözləyən hazır mahnı yoxdur.
            </div>
          ) : (
            <div className="divide-y divide-amber-500/20">
              {pendingRequests.map((reqSong) => {
                const chords = extractUniqueChords(
                  reqSong.chordProContent,
                  0,
                  shouldPreferFlatsForKey(reqSong.originalKey)
                );
                return (
                  <div
                    key={reqSong.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white/70 dark:bg-stone-900/60"
                  >
                    <div className="flex items-center gap-3.5 min-w-0">
                      <CoverArtwork
                        src={
                          reqSong.coverUrl ||
                          reqSong.albumCoverUrl ||
                          reqSong.artistCoverUrl
                        }
                        alt={reqSong.title}
                        size="sm"
                        variant="song"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm sm:text-base text-stone-950 dark:text-stone-50">
                            {reqSong.title}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/20 text-amber-800 dark:text-amber-300">
                            Gözləmədə
                          </span>
                        </div>
                        <div className="text-xs text-stone-600 dark:text-stone-400">
                          {reqSong.artistName}
                          {reqSong.albumTitle ? ` · ${reqSong.albumTitle}` : ''} · Ton:{' '}
                          <span className="font-mono font-semibold text-amber-600 dark:text-amber-400">
                            {reqSong.originalKey}
                          </span>{' '}
                          · {chords.slice(0, 5).join(' ')}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <Button
                        size="sm"
                        onClick={() => handleApproveSong(reqSong)}
                        className="bg-emerald-600 hover:bg-emerald-500 text-white"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Təsdiqlə</span>
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => loadSongIntoEditor(reqSong)}
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Düzəliş Et və Təsdiqlə</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => onSelectSongToView(reqSong)}
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Bax</span>
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteSong(reqSong.id, reqSong.title, true)}
                        className="text-red-600 hover:text-red-500"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Rədd Et</span>
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Feedback Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-600 dark:text-red-300 flex items-center gap-2.5"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {statusMsg && (
        <div
          role="status"
          className="rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300 flex items-center gap-2.5"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusMsg}</span>
        </div>
      )}

      {/* Side-by-Side Editor & Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left 7 Columns: Song Form */}
        <form
          ref={editorFormRef}
          onSubmit={handleSubmit}
          onKeyDown={handleFormKeyDown}
          className="lg:col-span-7 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-5 shadow-xs"
        >
          {fulfillingRequest && (
            <div className="rounded-xl border border-sky-500/40 bg-sky-500/10 px-4 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm text-sky-900 dark:text-sky-200">
              <div className="flex items-center gap-2.5 min-w-0">
                <Inbox className="w-4 h-4 text-sky-500 shrink-0" />
                <span className="truncate">
                  İstifadəçi istəyi əlavə edilir: <strong>{fulfillingRequest.title}</strong> ({fulfillingRequest.artistName})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setFulfillingRequest(null)}
                className="text-xs font-medium text-sky-700 dark:text-sky-300 hover:underline shrink-0 cursor-pointer"
              >
                Ləğv et
              </button>
            </div>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-100 dark:border-stone-800 pb-4">
            <div>
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                {editId
                  ? editingSongIsPending && isAdmin
                    ? `Sorğunu Redaktə Et və Təsdiqlə (#${editId})`
                    : `Mahnını Redaktə Et (#${editId})`
                  : fulfillingRequest
                  ? `İstənilən Mahnını Tap və Əlavə Et`
                  : 'Mahnını Axtar və Seç'}
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Mahnının və ya ifaçının adını yazın — mahnı adı, ifaçı, albom və sözlər ([İntro], [Bənd], [Nəqərat]) avtomatik gələcək.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowManualFields((prev) => !prev)}
              className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
            >
              {showManualFields ? 'Əllə redaktəni gizlət' : 'Məlumatları əllə daxil et / dəyiş'}
            </button>
          </div>

          {/* Primary Unified Song Search Box */}
          <div className="space-y-2.5">
            <label
              htmlFor="song-search-input"
              className="text-xs font-semibold text-stone-700 dark:text-stone-300 flex items-center gap-1.5"
            >
              <Search className="w-3.5 h-3.5 text-amber-500" />
              <span>Mahnı və ya İfaçı Axtarışı</span>
            </label>
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Input
                  id="song-search-input"
                  placeholder="Mahnını yazıb axtarın... (məs: Miri Yusif Bağışla, Duman Yürekten, Qara Dərviş)"
                  value={songSearchQuery}
                  onChange={(e) => setSongSearchQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleLookupSongLyricsAndAlbum(songSearchQuery);
                    }
                  }}
                  className="h-11 text-sm"
                />
              </div>
              <Button
                type="button"
                onClick={() => void handleLookupSongLyricsAndAlbum(songSearchQuery)}
                disabled={lookingUpSong}
                className="h-11 px-5 shrink-0"
              >
                <Search className="w-4 h-4" />
                <span>{lookingUpSong ? 'Axtarılır...' : 'Mahnını Tap'}</span>
              </Button>
            </div>
          </div>

          {/* Search Results Picker */}
          {lookupCandidates.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-950/60 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-700 dark:text-stone-300">
                  Tapılan mahnılar (seçdikdə adı, ifaçısı, albomu və sözləri avtomatik dolur):
                </span>
                <span className="text-[11px] text-stone-500">
                  {lookupCandidates.length} nəticə
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
                {lookupCandidates.map((cand) => {
                  const isSelected =
                    title.toLowerCase() === cand.title.toLowerCase() &&
                    currentArtistName.toLowerCase() === cand.artistName.toLowerCase();
                  return (
                    <button
                      key={cand.id}
                      type="button"
                      onClick={() => void applyLookupCandidate(cand)}
                      className={`flex items-center gap-2.5 p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
                        isSelected
                          ? 'border-amber-500 bg-amber-500/10 dark:bg-amber-500/15'
                          : 'border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900 hover:border-amber-500/60'
                      }`}
                    >
                      <CoverArtwork
                        src={cand.coverUrl}
                        fallbackSrcs={[cand.artistCoverUrl]}
                        alt={cand.title}
                        size="xs"
                        variant="song"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-stone-900 dark:text-stone-100 truncate">
                          {cand.title}
                        </div>
                        <div className="text-[11px] text-stone-600 dark:text-stone-400 truncate">
                          {cand.artistName}
                          {cand.albumTitle ? ` · ${cand.albumTitle}` : ''}
                        </div>
                        <div className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                          {cand.lyrics
                            ? 'Sözlər ([İntro]/[Nəqərat]) + Albom'
                            : 'Adı + İfaçı + Albom'}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* No Match Found in Lookup: Offer Quick Request or Manual Addition */}
          {lookupNoMatchQuery && lookupCandidates.length === 0 && (
            <div className="rounded-xl border border-amber-500/35 bg-amber-500/5 dark:bg-amber-500/10 p-4 space-y-3">
              <div className="space-y-1">
                <p className="text-xs sm:text-sm font-bold text-stone-900 dark:text-stone-100">
                  &ldquo;{lookupNoMatchQuery}&rdquo; üzrə avtomatik bazada nəticə tapılmadı.
                </p>
                <p className="text-xs text-stone-600 dark:text-stone-400">
                  Bu mahnı üçün adminlərə bir kliklə <strong>Sürətli İstək Göndərə</strong> və ya aşağıdakı xanalardan mahnının söz və akkordlarını <strong>Özünüz Əlavə Edə</strong> bilərsiniz.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <Button
                  id="studio-quick-request-btn"
                  type="button"
                  size="sm"
                  disabled={submitting}
                  onClick={() => void handleStudioQuickRequest()}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {submitting
                      ? 'Göndərilir...'
                      : `"${lookupNoMatchQuery}" Üçün Sürətli İstək Göndər`}
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setShowManualFields(true);
                    setChordProContent((prev) =>
                      prev.trim()
                        ? prev
                        : `[İntro]\n\n[Bənd 1]\n\n[Nəqərat]\n\n[Bənd 2]\n`
                    );
                  }}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Söz və Akkordları Əllə Yaz</span>
                </Button>
              </div>
            </div>
          )}

          {/* Auto-Filled Song Metadata Summary Card */}
          {(title || currentArtistName) && !showManualFields && (
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 dark:bg-amber-500/10 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3.5 min-w-0">
                <CoverArtwork
                  src={coverUrl}
                  fallbackSrcs={[newAlbumCoverUrl, newArtistCoverUrl]}
                  alt={title || 'Seçilmiş Mahnı'}
                  size="sm"
                  variant="song"
                />
                <div className="min-w-0 space-y-0.5">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Seçilmiş Mahnı
                  </div>
                  <div className="text-sm sm:text-base font-bold text-stone-950 dark:text-stone-50 truncate">
                    {title || 'Ad təyin edilməyib'}
                  </div>
                  <div className="text-xs text-stone-600 dark:text-stone-300 truncate">
                    <span className="font-medium">{currentArtistName || 'İfaçı seçilməyib'}</span>
                    {currentAlbumTitle ? ` · Albom: ${currentAlbumTitle}` : ' · Sinql'}
                  </div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={refreshingCover}
                  onClick={() => void handleRefreshCoverArtwork()}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${refreshingCover ? 'animate-spin' : ''}`} />
                  <span>{refreshingCover ? 'Axtarılır...' : 'Qapaq Tap'}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowManualFields(true)}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Adı / İfaçını Dəyiş</span>
                </Button>
              </div>
            </div>
          )}

          {/* Optional / Expandable Manual Metadata Fields */}
          {showManualFields && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-950/40 p-4 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="song-title-input"
                  className="text-xs font-medium text-stone-700 dark:text-stone-300"
                >
                  Mahnının Adı *
                </label>
                <Input
                  id="song-title-input"
                  placeholder="Məsələn: Bakı Gecələri"
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    if (!editId) setCoverUrl('');
                  }}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {/* Artist */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="artist-select"
                      className="text-xs font-medium text-stone-700 dark:text-stone-300"
                    >
                      İfaçı *
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setArtistMode((m) => (m === 'existing' ? 'new' : 'existing'))
                      }
                      className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {artistMode === 'existing' ? '+ Yeni İfaçı Yarat' : 'Mövcud İfaçını Seç'}
                    </button>
                  </div>

                  {artistMode === 'existing' ? (
                    <select
                      id="artist-select"
                      value={selectedArtistId}
                      onChange={(e) => {
                        const nextVal = e.target.value ? Number(e.target.value) : '';
                        setSelectedArtistId(nextVal);
                        setSelectedAlbumId('');
                        if (!editId) setCoverUrl('');
                      }}
                      className="flex h-10 w-full rounded-lg border border-stone-300 dark:border-stone-800 bg-white dark:bg-stone-900/90 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    >
                      <option value="">İfaçı seçin...</option>
                      {artists.map((art) => (
                        <option key={art.id} value={art.id}>
                          {art.name} ({art.genre})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="space-y-2">
                      <Input
                        aria-label="Yeni İfaçı Adı"
                        placeholder="Yeni ifaçının adı (məs: Eyyub Yaqubov)"
                        value={newArtistName}
                        onChange={(e) => setNewArtistName(e.target.value)}
                      />
                      <Input
                        aria-label="Yeni İfaçı Janrı"
                        placeholder="Janr (məs: Şanson / Estrada)"
                        value={newArtistGenre}
                        onChange={(e) => setNewArtistGenre(e.target.value)}
                      />
                    </div>
                  )}
                </div>

                {/* Album */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="album-select"
                      className="text-xs font-medium text-stone-700 dark:text-stone-300"
                    >
                      Albom
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setAlbumMode((m) => (m === 'existing' ? 'new' : 'existing'))
                      }
                      className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                    >
                      {albumMode === 'existing' ? '+ Yeni Albom' : 'Mövcud Albom'}
                    </button>
                  </div>

                  {albumMode === 'existing' ? (
                    <select
                      id="album-select"
                      value={selectedAlbumId}
                      onChange={(e) =>
                        setSelectedAlbumId(e.target.value ? Number(e.target.value) : '')
                      }
                      className="flex h-10 w-full rounded-lg border border-stone-300 dark:border-stone-800 bg-white dark:bg-stone-900/90 px-3 py-2 text-sm text-stone-900 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-amber-500/40"
                    >
                      <option value="">Albom seçilməyib (Sinql)</option>
                      {filteredAlbums.map((alb) => (
                        <option key={alb.id} value={alb.id}>
                          {alb.title} {alb.releaseYear ? `(${alb.releaseYear})` : ''}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      <div className="col-span-2">
                        <Input
                          aria-label="Yeni Albom Adı"
                          placeholder="Albomun adı"
                          value={newAlbumTitle}
                          onChange={(e) => setNewAlbumTitle(e.target.value)}
                        />
                      </div>
                      <Input
                        type="number"
                        aria-label="Albom İli"
                        placeholder="İl"
                        value={newAlbumYear}
                        onChange={(e) => setNewAlbumYear(Number(e.target.value))}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Cover Artwork Preview + Refresh + Manual URL */}
              <div className="pt-2 border-t border-stone-200/80 dark:border-stone-800/80 flex flex-col sm:flex-row sm:items-center gap-3">
                <CoverArtwork
                  src={coverUrl}
                  fallbackSrcs={[newAlbumCoverUrl, newArtistCoverUrl]}
                  alt={title || 'Üz qabığı'}
                  size="sm"
                  variant="song"
                />
                <div className="flex-1 space-y-1.5 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="cover-url-input"
                      className="text-xs font-medium text-stone-700 dark:text-stone-300 flex items-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-amber-500" />
                      <span>Üz Qabığı Şəkli (URL — istəyə bağlı)</span>
                    </label>
                    <button
                      type="button"
                      disabled={refreshingCover || (!title.trim() && !currentArtistName.trim())}
                      onClick={() => void handleRefreshCoverArtwork()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline disabled:opacity-50 cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${refreshingCover ? 'animate-spin' : ''}`} />
                      <span>{refreshingCover ? 'Axtarılır...' : 'Avtomatik Tap'}</span>
                    </button>
                  </div>
                  <Input
                    id="cover-url-input"
                    type="url"
                    placeholder="https://... (boş qalarsa avtomatik tapılır)"
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* Musical Parameters Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label
                htmlFor="original-key-select"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Orijinal Ton
              </label>
              <select
                id="original-key-select"
                value={originalKey}
                onChange={(e) => setOriginalKey(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-stone-300 dark:border-stone-800 bg-white dark:bg-stone-900/90 px-2.5 text-sm font-mono text-stone-900 dark:text-stone-100"
              >
                <optgroup label="Minor Tonlar">
                  {MUSICAL_KEY_GROUPS.minor.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Major Tonlar">
                  {MUSICAL_KEY_GROUPS.major.map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </optgroup>
              </select>
            </div>

            <div className="space-y-1">
              <label
                htmlFor="capo-input"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Kapo (Pərdə)
              </label>
              <Input
                id="capo-input"
                type="number"
                min={0}
                max={12}
                value={capo}
                onChange={(e) => setCapo(Number(e.target.value))}
                className="font-mono tabular-nums"
              />
            </div>

            <div className="space-y-1 col-span-2 sm:col-span-1">
              <label
                htmlFor="rhythm-input"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Ritm
              </label>
              <Input
                id="rhythm-input"
                value={rhythmPattern}
                onChange={(e) => setRhythmPattern(e.target.value)}
                className="font-mono"
              />
            </div>
          </div>

          {/* Quick Chord Insertion Palette */}
          <div className="space-y-2 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50 dark:bg-stone-950/70 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-stone-600 dark:text-stone-400 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                <span>Sürətli Akkord və Bölmə ([İntro], [Bənd], [Nəqərat]) Əlavə Et:</span>
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleTransposeSource(-1)}
                  className="px-2 py-0.5 text-xs font-mono rounded border border-stone-300 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-800 cursor-pointer"
                >
                  Mətni -1 Ton
                </button>
                <button
                  type="button"
                  onClick={() => handleTransposeSource(1)}
                  className="px-2 py-0.5 text-xs font-mono rounded border border-stone-300 dark:border-stone-700 hover:bg-stone-200 dark:hover:bg-stone-800 cursor-pointer"
                >
                  Mətni +1 Ton
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHORDS.map((ch) => (
                <button
                  key={ch}
                  type="button"
                  onClick={() => insertTokenAtCursor(`[${ch}]`)}
                  className="px-2.5 py-1 text-xs font-mono font-bold rounded-md bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500 hover:text-stone-950 transition-colors cursor-pointer"
                >
                  [{ch}]
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5 pt-1">
              {QUICK_SECTIONS.map((sec) => (
                <button
                  key={sec.label}
                  type="button"
                  onClick={() => insertTokenAtCursor(sec.token)}
                  className="px-2.5 py-1 text-xs font-medium rounded-md bg-stone-200/70 dark:bg-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-300 dark:hover:bg-stone-700 transition-colors cursor-pointer"
                >
                  + [{sec.label}]
                </button>
              ))}
            </div>
          </div>

          {/* Song Lyrics & Chords Editor */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="chordpro-textarea"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Mahnı Sözləri və Akkordlar ([İntro], [Bənd 1], [Nəqərat]) *
              </label>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={handleFormatCurrentLyricsWithSections}
                  className="text-xs font-medium text-stone-600 dark:text-stone-400 hover:text-amber-600 dark:hover:text-amber-400 hover:underline cursor-pointer"
                >
                  Bölmələrə ayır ([İntro] / [Nəqərat])
                </button>
                <button
                  type="button"
                  onClick={() => void handleLookupSongLyricsAndAlbum()}
                  disabled={lookingUpSong}
                  className="text-xs font-medium text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
                >
                  {lookingUpSong ? 'Axtarılır...' : 'Sözləri yenidən çək'}
                </button>
              </div>
            </div>
            <Textarea
              id="chordpro-textarea"
              ref={textareaRef}
              rows={12}
              value={chordProContent}
              onChange={(e) => setChordProContent(e.target.value)}
              className="font-mono text-sm leading-relaxed"
              placeholder={`[İntro]\n[Am]   [Dm]   [G]   [C]\n\n[Bənd 1]\nMahnını yuxarıdakı axtarışdan seçdikdə sözlər və bölmələr avtomatik bura gələcək...\n\n[Nəqərat]\n...`}
            />
          </div>

          {/* Submit Row */}
          <div className="flex items-center justify-end pt-2">
            <Button type="submit" disabled={submitting}>
              {isAdmin ? <Save className="w-4 h-4" /> : <Send className="w-4 h-4" />}
              <span>
                {submitting
                  ? 'Göndərilir...'
                  : editId
                  ? editingSongIsPending && isAdmin
                    ? 'Düzəlişləri Yadda Saxla və Təsdiqlə'
                    : 'Dəyişiklikləri Yadda Saxla'
                  : isAdmin
                  ? 'Mahnını Əlavə Et və Yayımla'
                  : 'Təsdiq Üçün Adminə Göndər'}
              </span>
            </Button>
          </div>
        </form>

        {/* Right 5 Columns: Real-Time Preview, Mahnı Üz Qabığı, & Guitar Diagrams */}
        <div className="lg:col-span-5 space-y-6">
          {/* Mahnı Üz Qabığı */}
          {(title.trim() || coverUrl || chordProContent.trim().length > 10) && (
            <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 flex items-center gap-4 shadow-xs">
              <CoverArtwork
                src={coverUrl}
                fallbackSrcs={[newAlbumCoverUrl, newArtistCoverUrl]}
                alt={title || 'Mahnı Üz Qabığı'}
                variant="song"
                size="lg"
              />
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 dark:text-amber-400">
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>Mahnı Üz Qabığı</span>
                </div>
                <div className="text-sm font-bold text-stone-950 dark:text-stone-50 truncate">
                  {title.trim() || 'Yeni Mahnı'}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                  {currentArtistName || 'İfaçı'}
                  {currentAlbumTitle ? ` · ${currentAlbumTitle}` : ''}
                </div>
              </div>
            </div>
          )}

          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-4 shadow-xs">
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                  Canlı Önizləmə
                </h3>
                <p className="text-xs text-stone-500 dark:text-stone-400">
                  Akkordların sözlərin üzərində görünüşü
                </p>
              </div>
              <span className="font-mono text-xs text-amber-600 dark:text-amber-400 tabular-nums">
                {previewChords.length} akkord
              </span>
            </div>

            <div
              data-testid="studio-live-preview"
              className="max-h-[420px] overflow-y-auto space-y-1 pr-2 pb-4"
            >
              {previewLines.map((line, idx) => (
                <ChordProLine
                  key={idx}
                  line={line}
                  lyricFontSizeClass="text-sm"
                  chordFontSizeClass="text-xs"
                  chordRowPaddingClass="pt-5"
                  compact
                />
              ))}
            </div>
          </div>

          {/* Detected Fretboard Diagrams */}
          <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-4 shadow-xs">
            <h3 className="text-sm font-semibold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Music2 className="w-4 h-4 text-amber-500" />
              <span>Gitara Akkord Sxemləri</span>
            </h3>
            {previewChords.length === 0 ? (
              <p className="text-xs text-stone-500">
                Mətndə <code>[Am]</code> kimi akkord yazdıqda sxemlər burada görünəcək.
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {previewChords.slice(0, 6).map((ch) => (
                  <ChordDiagramCard key={ch} chord={ch} />
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Bottom List: For Admins -> All Published Catalog Songs; For Regular Users -> Their Submitted Requests */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 overflow-hidden shadow-xs">
        <div className="p-6 border-b border-stone-100 dark:border-stone-800 flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {isAdmin
                ? `Yayımlanmış Mahnılar (${songs.length})`
                : `Göndərdiyiniz Mahnı Sorğuları (${userSubmittedSongs.length})`}
            </h2>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-stone-100 dark:border-stone-800 text-xs font-medium text-stone-500 dark:text-stone-400 bg-stone-50/60 dark:bg-stone-950/40">
                <th className="py-3 px-4">Mahnı</th>
                <th className="py-3 px-4">İfaçı</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Tonallıq</th>
                <th className="py-3 px-4">Akkordlar</th>
                <th className="py-3 px-4 text-right">Əməliyyatlar</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100 dark:divide-stone-800 text-sm">
              {(isAdmin ? songs : userSubmittedSongs).map((s) => {
                const chords = extractUniqueChords(
                  s.chordProContent,
                  0,
                  shouldPreferFlatsForKey(s.originalKey)
                );
                const canManageSong = isAdmin || Boolean(userUid && s.authorUid === userUid);
                const isPending = s.isPublished === false;
                return (
                  <tr
                    key={s.id}
                    className="hover:bg-stone-50 dark:hover:bg-stone-800/40 transition-colors"
                  >
                    <td className="py-3 px-4 font-medium text-stone-900 dark:text-stone-100">
                      <div className="flex items-center gap-3">
                        <CoverArtwork
                          src={s.coverUrl || s.albumCoverUrl || s.artistCoverUrl}
                          alt={s.title}
                          size="xs"
                          variant="song"
                        />
                        <span>{s.title}</span>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-stone-600 dark:text-stone-300">
                      <span>{s.artistName}</span>
                    </td>
                    <td className="py-3 px-4">
                      {isPending ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          <Clock className="w-3 h-3" />
                          <span>Təsdiq gözləyir</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Yayımlanıb</span>
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 font-mono text-amber-600 dark:text-amber-400 font-semibold">
                      {s.originalKey}
                    </td>
                    <td className="py-3 px-4 font-mono text-xs text-stone-500 dark:text-stone-400">
                      {chords.slice(0, 5).join(' · ')}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onSelectSongToView(s)}
                          aria-label={`${s.title} mahnısına bax`}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Bax</span>
                        </Button>
                        {canManageSong && (
                          <>
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={() => loadSongIntoEditor(s)}
                              aria-label={`${s.title} mahnısını redaktə et`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>Redaktə</span>
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteSong(s.id, s.title)}
                              className="text-red-600 hover:text-red-500"
                              aria-label={`${s.title} mahnısını sil`}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
