'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  BarChart3,
  Music2,
  Users,
  Eye,
  Inbox,
  Disc3,
  Globe,
  ExternalLink,
  Edit3,
  RefreshCw,
  Search,
  AlertTriangle,
  CheckCircle2,
  TrendingUp,
  Clock,
  Plus,
} from 'lucide-react';
import {
  fetchAllUsersClient,
  type AdminUserRecord,
} from '@/src/lib/firestore-client';
import { buildArtistPath, buildSongPath } from '@/lib/seo';
import { CoverArtwork } from './cover-artwork';
import { Button } from './ui/button';
import { Input } from './ui/input';
import type {
  AlbumRecord,
  ArtistRecord,
  SongRequestRecord,
  SongWithRelations,
} from '@/src/db/repository';

interface AdminDashboardProps {
  songs: SongWithRelations[];
  pendingOrUserSongs: SongWithRelations[];
  songRequests: SongRequestRecord[];
  artists: ArtistRecord[];
  albums: AlbumRecord[];
  onEditSong: (song: SongWithRelations) => void;
  onSelectSongToView: (song: SongWithRelations) => void;
  onJumpToEditor: () => void;
  onJumpToRequests: () => void;
}

type DashboardTab = 'overview' | 'users' | 'artists' | 'health';

export function AdminDashboard({
  songs,
  pendingOrUserSongs,
  songRequests,
  artists,
  albums,
  onEditSong,
  onSelectSongToView,
  onJumpToEditor,
  onJumpToRequests,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [userSearch, setUserSearch] = useState('');
  const [artistSearch, setArtistSearch] = useState('');

  const loadUsers = async () => {
    setLoadingUsers(true);
    const list = await fetchAllUsersClient(true);
    setUsers(list);
    setLoadingUsers(false);
  };

  useEffect(() => {
    loadUsers();
  }, []);

  const stats = useMemo(() => {
    const totalViews = songs.reduce((sum, s) => sum + (s.viewsCount || 0), 0);
    const featuredCount = songs.filter((s) => s.isFeatured).length;
    const pendingCount = pendingOrUserSongs.filter((s) => s.isPublished === false).length;
    const missingSongCover = songs.filter(
      (s) => !s.coverUrl && !s.albumCoverUrl && !s.artistCoverUrl
    );
    const missingArtistCover = artists.filter((a) => !a.coverUrl);

    const topSongs = [...songs]
      .sort((a, b) => (b.viewsCount || 0) - (a.viewsCount || 0))
      .slice(0, 8);

    const recentSongs = [...songs]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 8);

    const difficultyMap: Record<string, number> = { Asan: 0, Orta: 0, 'Çətin': 0 };
    const keyMap = new Map<string, number>();
    for (const s of songs) {
      if (difficultyMap[s.difficulty] !== undefined) {
        difficultyMap[s.difficulty] += 1;
      }
      const k = s.originalKey || 'Am';
      keyMap.set(k, (keyMap.get(k) || 0) + 1);
    }

    const topKeys = Array.from(keyMap.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);

    const artistRows = artists
      .map((art) => {
        const artSongs = songs.filter((s) => s.artistId === art.id);
        const views = artSongs.reduce((sum, s) => sum + (s.viewsCount || 0), 0);
        return {
          artist: art,
          songCount: artSongs.length,
          totalViews: views,
        };
      })
      .sort((a, b) => b.songCount - a.songCount || b.totalViews - a.totalViews);

    const indexableUrls = 1 + artists.length + songs.length;

    return {
      totalViews,
      featuredCount,
      pendingCount,
      missingSongCover,
      missingArtistCover,
      topSongs,
      recentSongs,
      difficultyMap,
      topKeys,
      artistRows,
      indexableUrls,
    };
  }, [songs, pendingOrUserSongs, artists]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    );
  }, [users, userSearch]);

  const filteredArtists = useMemo(() => {
    const q = artistSearch.trim().toLowerCase();
    if (!q) return stats.artistRows;
    return stats.artistRows.filter(
      (r) =>
        r.artist.name.toLowerCase().includes(q) ||
        r.artist.genre.toLowerCase().includes(q)
    );
  }, [stats.artistRows, artistSearch]);

  const formatDate = (iso: string) => {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('az-AZ', {
      year: 'numeric',
      month: 'short',
      day: '2-digit',
    });
  };

  return (
    <section className="space-y-6">
      {/* Top Admin Header */}
      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500 text-stone-950 flex items-center justify-center shrink-0">
              <BarChart3 className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                Admin Panel — Ümumi Məlumatlar
              </h1>
              <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
                Kataloq statistikası, istifadəçilər, baxışlar, SEO sağlamlığı və istəklərin idarəsi
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={onJumpToEditor}>
            <Plus className="w-4 h-4" />
            <span>Yeni Mahnı Əlavə Et</span>
          </Button>
          {songRequests.length > 0 && (
            <Button size="sm" variant="outline" onClick={onJumpToRequests}>
              <Inbox className="w-4 h-4 text-sky-500" />
              <span>İstəklər ({songRequests.length})</span>
            </Button>
          )}
          <a
            href="/sitemap.xml"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-amber-400 transition-colors"
          >
            <Globe className="w-3.5 h-3.5 text-amber-500" />
            <span>sitemap.xml</span>
            <ExternalLink className="w-3 h-3 opacity-60" />
          </a>
        </div>
      </div>

      {/* KPI Cards Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 sm:gap-4">
        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>Mahnılar</span>
            <Music2 className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {songs.length}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            {stats.featuredCount} önə çıxarılan
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>Ümumi Baxış</span>
            <Eye className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {stats.totalViews.toLocaleString('az-AZ')}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            Ort. {songs.length > 0 ? Math.round(stats.totalViews / songs.length) : 0} / mahnı
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>İfaçılar</span>
            <Users className="w-4 h-4 text-violet-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {artists.length}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            {albums.length} albom
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>İstifadəçilər</span>
            <Users className="w-4 h-4 text-sky-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {loadingUsers ? '…' : users.length}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            Qeydiyyatlı hesab
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>Gözləyən İstək</span>
            <Inbox className="w-4 h-4 text-amber-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {songRequests.length}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            {stats.pendingCount} təsdiq gözləyən
          </div>
        </div>

        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs text-stone-500 dark:text-stone-400">
            <span>SEO Səhifə</span>
            <Globe className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="mt-2 text-2xl font-bold text-stone-950 dark:text-stone-50 tabular-nums">
            {stats.indexableUrls}
          </div>
          <div className="text-[11px] text-stone-500 mt-0.5">
            Sitemap URL sayı
          </div>
        </div>
      </div>

      {/* Dashboard Navigation Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-stone-200 dark:border-stone-800 pb-3">
        {(
          [
            { id: 'overview', label: 'Ümumi İcmal' },
            { id: 'artists', label: `İfaçılar (${artists.length})` },
            { id: 'users', label: `İstifadəçilər (${loadingUsers ? '…' : users.length})` },
            { id: 'health', label: 'SEO & Kataloq Sağlamlığı' },
          ] as { id: DashboardTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveTab(tab.id)}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              activeTab === tab.id
                ? 'bg-stone-900 text-white dark:bg-amber-500 dark:text-stone-950'
                : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Top Viewed Songs */}
          <div className="lg:col-span-6 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-amber-500" />
              <span>Ən Çox Baxılan Mahnılar</span>
            </h2>
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {stats.topSongs.map((song, idx) => (
                <div
                  key={song.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-5 text-xs font-mono font-bold text-stone-400">
                      {idx + 1}.
                    </span>
                    <CoverArtwork
                      src={song.coverUrl || song.albumCoverUrl || song.artistCoverUrl}
                      fallbackSrcs={[song.albumCoverUrl, song.artistCoverUrl]}
                      alt={song.title}
                      variant="song"
                      size="xs"
                    />
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => onSelectSongToView(song)}
                        className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 hover:text-amber-600 dark:hover:text-amber-400 truncate block text-left cursor-pointer"
                      >
                        {song.title}
                      </button>
                      <div className="text-[11px] text-stone-500 truncate">
                        {song.artistName} · {song.originalKey}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-xs font-mono font-semibold text-stone-600 dark:text-stone-300 tabular-nums">
                      {(song.viewsCount || 0).toLocaleString('az-AZ')} baxış
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditSong(song)}
                      title="Redaktə et"
                      className="p-1.5 rounded-lg text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Recent Songs */}
          <div className="lg:col-span-6 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Clock className="w-4 h-4 text-sky-500" />
              <span>Son Əlavə Edilən Mahnılar</span>
            </h2>
            <div className="divide-y divide-stone-100 dark:divide-stone-800">
              {stats.recentSongs.map((song) => (
                <div
                  key={song.id}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <Link
                      href={buildSongPath(song, songs)}
                      className="text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 hover:text-amber-600 dark:hover:text-amber-400 truncate block"
                    >
                      {song.title}
                    </Link>
                    <div className="text-[11px] text-stone-500 truncate">
                      {song.artistName} · {song.originalKey} · {song.difficulty}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="text-[11px] text-stone-400">
                      {formatDate(song.createdAt)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onEditSong(song)}
                      title="Redaktə et"
                      className="p-1.5 rounded-lg text-stone-500 hover:text-amber-600 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Difficulty & Key Distribution */}
          <div className="lg:col-span-6 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Çətinlik Paylanması
            </h2>
            <div className="space-y-3">
              {Object.entries(stats.difficultyMap).map(([label, count]) => {
                const pct = songs.length > 0 ? Math.round((count / songs.length) * 100) : 0;
                return (
                  <div key={label} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-stone-700 dark:text-stone-200">
                        {label}
                      </span>
                      <span className="font-mono text-stone-500">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-6 rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Ən Çox İstifadə Olunan Tonallıqlar
            </h2>
            <div className="flex flex-wrap gap-2">
              {stats.topKeys.map(([keyName, count]) => (
                <div
                  key={keyName}
                  className="inline-flex items-center gap-2 rounded-xl border border-stone-200 dark:border-stone-700 px-3 py-1.5 text-xs"
                >
                  <span className="font-mono font-bold text-amber-600 dark:text-amber-400">
                    {keyName}
                  </span>
                  <span className="text-stone-500">{count} mahnı</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Artists */}
      {activeTab === 'artists' && (
        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Disc3 className="w-4 h-4 text-violet-500" />
              <span>Bütün İfaçılar ({filteredArtists.length})</span>
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <Input
                value={artistSearch}
                onChange={(e) => setArtistSearch(e.target.value)}
                placeholder="İfaçı və ya janr axtar..."
                className="pl-8 h-8 text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                  <th className="py-2 pr-3 font-semibold">İfaçı</th>
                  <th className="py-2 px-3 font-semibold">Janr</th>
                  <th className="py-2 px-3 font-semibold text-right">Mahnı</th>
                  <th className="py-2 px-3 font-semibold text-right">Ümumi Baxış</th>
                  <th className="py-2 pl-3 font-semibold text-right">SEO Səhifə</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                {filteredArtists.map(({ artist, songCount, totalViews }) => (
                  <tr key={artist.id}>
                    <td className="py-2.5 pr-3">
                      <div className="flex items-center gap-2.5">
                        <CoverArtwork
                          src={artist.coverUrl}
                          alt={artist.name}
                          variant="artist"
                          size="xs"
                        />
                        <span className="font-semibold text-stone-900 dark:text-stone-100">
                          {artist.name}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-stone-500">{artist.genre}</td>
                    <td className="py-2.5 px-3 text-right font-mono font-semibold">
                      {songCount}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono text-stone-600 dark:text-stone-300">
                      {totalViews.toLocaleString('az-AZ')}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <Link
                        href={buildArtistPath(artist)}
                        className="inline-flex items-center gap-1 text-amber-600 dark:text-amber-400 hover:underline font-mono"
                      >
                        <span>{buildArtistPath(artist)}</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: Users */}
      {activeTab === 'users' && (
        <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100 flex items-center gap-2">
              <Users className="w-4 h-4 text-sky-500" />
              <span>Qeydiyyatlı İstifadəçilər ({filteredUsers.length})</span>
            </h2>
            <div className="flex items-center gap-2">
              <div className="relative w-full sm:w-64">
                <Search className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <Input
                  value={userSearch}
                  onChange={(e) => setUserSearch(e.target.value)}
                  placeholder="Ad və ya e-poçt axtar..."
                  className="pl-8 h-8 text-xs"
                />
              </div>
              <Button size="sm" variant="outline" onClick={loadUsers} disabled={loadingUsers}>
                <RefreshCw className={`w-3.5 h-3.5 ${loadingUsers ? 'animate-spin' : ''}`} />
              </Button>
            </div>
          </div>

          {loadingUsers ? (
            <p className="text-xs text-stone-500 py-4">İstifadəçilər yüklənir...</p>
          ) : filteredUsers.length === 0 ? (
            <p className="text-xs text-stone-500 py-4">Qeydiyyatlı istifadəçi tapılmadı.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500">
                    <th className="py-2 pr-3 font-semibold">Ad</th>
                    <th className="py-2 px-3 font-semibold">E-poçt</th>
                    <th className="py-2 pl-3 font-semibold text-right">Qeydiyyat Tarixi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800">
                  {filteredUsers.map((u) => (
                    <tr key={u.uid}>
                      <td className="py-2.5 pr-3 font-semibold text-stone-900 dark:text-stone-100">
                        {u.displayName || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-stone-600 dark:text-stone-300">
                        {u.email}
                      </td>
                      <td className="py-2.5 pl-3 text-right text-stone-500">
                        {formatDate(u.createdAt)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: SEO & Catalog Health */}
      {activeTab === 'health' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              Katalog Sağlamlığı
            </h2>
            <div className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-300">
                  Üz qabığı (cover) olmayan mahnılar
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    stats.missingSongCover.length === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {stats.missingSongCover.length === 0 ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {stats.missingSongCover.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-300">
                  Şəkli olmayan ifaçılar
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-semibold ${
                    stats.missingArtistCover.length === 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {stats.missingArtistCover.length === 0 ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <AlertTriangle className="w-3.5 h-3.5" />
                  )}
                  {stats.missingArtistCover.length}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-stone-600 dark:text-stone-300">
                  Ümumi indekslənən URL (Ana + İfaçı + Mahnı)
                </span>
                <span className="font-mono font-semibold text-stone-900 dark:text-stone-100">
                  {stats.indexableUrls}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-5 shadow-xs space-y-3">
            <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
              SEO Sürətli Keçidlər
            </h2>
            <div className="flex flex-wrap gap-2">
              <a
                href="/sitemap.xml"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:border-amber-400"
              >
                <span>sitemap.xml</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="/robots.txt"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:border-amber-400"
              >
                <span>robots.txt</span>
                <ExternalLink className="w-3 h-3" />
              </a>
              <a
                href="https://search.google.com/search-console"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700 text-xs font-medium hover:border-amber-400"
              >
                <span>Google Search Console</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
