'use client';

import React, { useMemo, useState } from 'react';
import Image from 'next/image';
import { useAuth } from './auth-provider';
import { CoverArtwork } from './cover-artwork';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { extractUniqueChords, shouldPreferFlatsForKey } from '@/lib/chordpro';
import type { SongWithRelations, SongRequestRecord } from '@/src/db/repository';
import {
  User as UserIcon,
  Mail,
  Lock,
  LogIn,
  UserPlus,
  LogOut,
  Plus,
  CheckCircle2,
  AlertCircle,
  ShieldCheck,
  Music,
  Edit3,
  Eye,
  ArrowLeft,
  Save,
  Sparkles,
  Clock,
  Inbox,
} from 'lucide-react';

interface AccountAuthViewProps {
  initialMode?: 'login' | 'register';
  redirectToAddSong?: boolean;
  prefillSongTitle?: string;
  isAdmin: boolean;
  songs: SongWithRelations[];
  pendingOrUserSongs?: SongWithRelations[];
  songRequests?: SongRequestRecord[];
  onAuthSuccess: () => void;
  onGoToAddSong: (prefillTitle?: string) => void;
  onGoToSongRequests?: () => void;
  onSelectSong: (song: SongWithRelations) => void;
  onEditSong: (song: SongWithRelations) => void;
  onBackToCatalog: () => void;
}

export function AccountAuthView({
  initialMode = 'login',
  redirectToAddSong = false,
  prefillSongTitle = '',
  isAdmin,
  songs,
  pendingOrUserSongs = [],
  songRequests = [],
  onAuthSuccess,
  onGoToAddSong,
  onGoToSongRequests,
  onSelectSong,
  onEditSong,
  onBackToCatalog,
}: AccountAuthViewProps) {
  const {
    user,
    displayName,
    signInWithGoogle,
    loginWithEmail,
    registerWithEmail,
    updateUserDisplayName,
    logout,
  } = useAuth();

  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [nameInput, setNameInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Account management state
  const [customProfileName, setCustomProfileName] = useState<string | null>(null);
  const profileNameEdit = customProfileName ?? (displayName || user?.displayName || '');
  const [savingProfile, setSavingProfile] = useState(false);

  const pendingRequests = useMemo(
    () => pendingOrUserSongs.filter((s) => s.isPublished === false),
    [pendingOrUserSongs]
  );

  const mySongs = useMemo(() => {
    if (!user) return [];
    const map = new Map<number, SongWithRelations>();
    pendingOrUserSongs.forEach((s) => {
      if (isAdmin || s.authorUid === user.uid) {
        map.set(s.id, s);
      }
    });
    songs.forEach((s) => {
      if (s.authorUid === user.uid || isAdmin) {
        if (!map.has(s.id)) {
          map.set(s.id, s);
        }
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      const aPending = a.isPublished === false ? 1 : 0;
      const bPending = b.isPublished === false ? 1 : 0;
      if (aPending !== bPending) return bPending - aPending;
      return b.id - a.id;
    });
  }, [songs, pendingOrUserSongs, user, isAdmin]);

  const formatFirebaseAuthError = (err: unknown): string => {
    const raw = err instanceof Error ? err.message : String(err);
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'E-poçt və ya şifrə yanlışdır. Yenidən yoxlayın və ya Google ilə daxil olun.';
    }
    if (raw.includes('auth/user-not-found')) {
      return 'Bu e-poçt ünvanı ilə hesab tapılmadı. Qeydiyyat bölməsindən yeni hesab yaradın.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'Bu e-poçt ünvanı artıq qeydiyyatdan keçib. Giriş bölməsindən daxil olun.';
    }
    if (raw.includes('auth/weak-password')) {
      return 'Şifrə ən azı 6 simvoldan ibarət olmalıdır.';
    }
    if (raw.includes('auth/operation-not-allowed')) {
      return 'E-poçt/şifrə provayderi Firebase konsolda aktiv edilməyib. "Google ilə daxil ol" düyməsindən istifadə edin.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Giriş pəncərəsi bağlandı. Zəhmət olmasa yenidən cəhd edin.';
    }
    return 'Giriş zamanı xəta baş verdi. Zəhmət olmasa yenidən yoxlayın.';
  };

  const handleGoogleAuth = async () => {
    setErrorMsg(null);
    setStatusMsg(null);
    setSubmitting(true);
    try {
      const signedInUser = await signInWithGoogle();
      if (signedInUser) {
        onAuthSuccess();
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);

    if (!emailInput.trim() || !passwordInput) {
      setErrorMsg('Zəhmət olmasa e-poçt və şifrəni daxil edin.');
      return;
    }
    if (mode === 'register' && !nameInput.trim()) {
      setErrorMsg('Zəhmət olmasa adınızı daxil edin.');
      return;
    }
    if (passwordInput.length < 6) {
      setErrorMsg('Şifrə ən azı 6 simvoldan ibarət olmalıdır.');
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'login') {
        const loggedUser = await loginWithEmail(emailInput, passwordInput);
        if (loggedUser) {
          onAuthSuccess();
        }
      } else {
        const registeredUser = await registerWithEmail(nameInput, emailInput, passwordInput);
        if (registeredUser) {
          onAuthSuccess();
        }
      }
    } catch (err) {
      setErrorMsg(formatFirebaseAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setStatusMsg(null);
    if (!profileNameEdit.trim()) {
      setErrorMsg('Görünən ad boş ola bilməz.');
      return;
    }
    setSavingProfile(true);
    try {
      await updateUserDisplayName(profileNameEdit.trim());
      setStatusMsg('Hesab məlumatlarınız uğurla yeniləndi!');
    } catch {
      setErrorMsg('Profil adını yeniləmək mümkün olmadı.');
    } finally {
      setSavingProfile(false);
    }
  };

  // ============================================================================
  // CASE 1: USER IS SIGNED IN -> ACCOUNT MANAGEMENT DASHBOARD ("Hesab İdarəetmə")
  // ============================================================================
  if (user) {
    const avatarInitial = (displayName || user.email || 'İ').charAt(0).toUpperCase();

    return (
      <div className="max-w-5xl mx-auto space-y-8">
        {/* Top Back & Action Row */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <button
            type="button"
            onClick={onBackToCatalog}
            className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Ana səhifəyə qayıt</span>
          </button>

          <div className="flex items-center gap-2.5 flex-wrap">
            {isAdmin && (
              <Button
                variant="outline"
                onClick={() =>
                  onGoToSongRequests ? onGoToSongRequests() : onGoToAddSong()
                }
              >
                <Inbox className="w-4 h-4 text-sky-500" />
                <span>Mahnı İstəkləri ({songRequests.length})</span>
              </Button>
            )}
            {isAdmin && (
              <Button onClick={() => onGoToAddSong(prefillSongTitle)}>
                <Plus className="w-4 h-4" />
                <span>Mahnı İdarəetmə və Əlavə Et</span>
              </Button>
            )}
            <Button
              variant="outline"
              onClick={async () => {
                await logout();
                onBackToCatalog();
              }}
            >
              <LogOut className="w-4 h-4" />
              <span>Çıxış</span>
            </Button>
          </div>
        </div>

        {/* Account Hero Summary */}
        <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/80 p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-xs">
          <div className="flex items-center gap-5">
            <div className="w-16 h-16 rounded-2xl bg-amber-500 text-stone-950 font-bold text-2xl flex items-center justify-center shrink-0 shadow-xs">
              {avatarInitial}
            </div>
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-stone-950 dark:text-stone-50">
                  {displayName || user.email?.split('@')[0]}
                </h1>
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-md text-xs font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>{isAdmin ? 'Sayt İdarəçisi (Admin)' : 'Təsdiqlənmiş İstifadəçi'}</span>
                </span>
              </div>
              <p className="text-sm text-stone-500 dark:text-stone-400">{user.email}</p>
            </div>
          </div>

          {isAdmin && (
            <div className="flex items-center gap-6 border-t sm:border-t-0 pt-4 sm:pt-0 border-stone-100 dark:border-stone-800">
              <div className="text-left sm:text-right">
                <div className="text-2xl font-bold font-mono text-sky-600 dark:text-sky-400 tabular-nums">
                  {songRequests.length}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  Mahnı istəyi
                </div>
              </div>
              {pendingRequests.length > 0 && (
                <div className="text-left sm:text-right">
                  <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                    {pendingRequests.length}
                  </div>
                  <div className="text-xs text-stone-500 dark:text-stone-400">
                    Gözləyən mahnı
                  </div>
                </div>
              )}
              <div className="text-left sm:text-right">
                <div className="text-2xl font-bold font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                  {mySongs.length}
                </div>
                <div className="text-xs text-stone-500 dark:text-stone-400">
                  İdarə olunan mahnı
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Admin Song Requests (İstəklər) Alert */}
        {isAdmin && songRequests.length > 0 && (
          <div className="rounded-2xl border border-sky-500/40 bg-sky-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Inbox className="w-5 h-5 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-stone-50">
                  İstifadəçilərdən Gələn {songRequests.length} Mahnı İstəyi Var
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                  İstifadəçilərin axtarışda tapmayıb istədiyi mahnılara baxın və bir kliklə sayta əlavə edin.
                </p>
              </div>
            </div>
            <Button
              size="sm"
              onClick={() =>
                onGoToSongRequests ? onGoToSongRequests() : onGoToAddSong()
              }
            >
              <span>İstəklərə Bax və Əlavə Et</span>
            </Button>
          </div>
        )}

        {/* Admin Pending Full Songs Alert */}
        {isAdmin && pendingRequests.length > 0 && (
          <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Clock className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-stone-50">
                  Təsdiq Gözləyən {pendingRequests.length} Hazır Mahnı Var
                </h2>
                <p className="text-xs text-stone-600 dark:text-stone-300 mt-0.5">
                  İstifadəçilər tərəfindən sözləri və akkordları yazılıb göndərilən mahnıları təsdiqləyə və ya düzəliş edə bilərsiniz.
                </p>
              </div>
            </div>
            <Button size="sm" onClick={() => onGoToAddSong()}>
              <span>Hazır Mahnıları Təsdiqlə</span>
            </Button>
          </div>
        )}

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

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left 5 Columns: Profile Settings */}
          <form
            onSubmit={handleSaveProfile}
            className={`${isAdmin ? "lg:col-span-5" : "lg:col-span-12 max-w-2xl"} rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-5 shadow-xs`}
          >
            <div className="border-b border-stone-100 dark:border-stone-800 pb-3">
              <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                Hesab Tənzimləmələri
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Profil adınızı və hesab məlumatlarınızı idarə edin
              </p>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="account-display-name"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Ad və Soyad (Görünən Ad)
              </label>
              <Input
                id="account-display-name"
                value={profileNameEdit}
                onChange={(e) => setCustomProfileName(e.target.value)}
                placeholder="Adınızı daxil edin"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-medium text-stone-700 dark:text-stone-300">
                E-poçt Ünvanı
              </label>
              <Input value={user.email || ''} disabled className="opacity-70" />
            </div>

            <div className="pt-2 flex items-center justify-between gap-3">
              <Button type="submit" disabled={savingProfile}>
                <Save className="w-4 h-4" />
                <span>{savingProfile ? 'Yadda saxlanılır...' : 'Yadda Saxla'}</span>
              </Button>
            </div>
          </form>

          {/* Right 7 Columns: Admin Songs & Requests (Admin only) */}
          {isAdmin && (
          <div className="lg:col-span-7 rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/70 p-6 space-y-5 shadow-xs">
            <div className="flex items-center justify-between border-b border-stone-100 dark:border-stone-800 pb-3">
              <div>
                <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
                  {isAdmin ? 'Mahnılar və Sorğular' : 'Göndərdiyim Mahnı Sorğuları'} ({mySongs.length})
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                  {isAdmin
                    ? 'Kataloqdakı və təsdiq gözləyən mahnılara baxın və düzəliş edin'
                    : 'Göndərdiyiniz mahnı sorğuları admin təsdiqindən sonra kataloqda yayımlanır'}
                </p>
              </div>
              <Button size="sm" onClick={() => onGoToAddSong()}>
                <Plus className="w-4 h-4" />
                <span>Mahnı Əlavə Et</span>
              </Button>
            </div>

            {mySongs.length === 0 ? (
              <div className="py-10 text-center space-y-3">
                <div className="w-11 h-11 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
                  <Music className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
                    Hələ heç bir mahnı sorğusu göndərməmisiniz
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                    Sevdiyiniz mahnıların sözlərini və akkordlarını göndərin — admin yoxlayıb təsdiqlədikdən sonra saytda dərc olunacaq.
                  </p>
                </div>
                <div className="pt-1">
                  <Button size="sm" onClick={() => onGoToAddSong()}>
                    <Plus className="w-4 h-4" />
                    <span>Mahnı Sorğusu Göndər</span>
                  </Button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-stone-100 dark:divide-stone-800">
                {mySongs.map((s) => {
                  const songChords = extractUniqueChords(
                    s.chordProContent,
                    0,
                    shouldPreferFlatsForKey(s.originalKey)
                  );
                  const isPending = s.isPublished === false;
                  return (
                    <div
                      key={s.id}
                      className="py-3.5 flex items-center justify-between gap-4"
                    >
                      <div className="flex items-center gap-3.5 min-w-0">
                        <CoverArtwork
                          src={s.coverUrl || s.albumCoverUrl || s.artistCoverUrl}
                          alt={s.title}
                          size="sm"
                          variant="song"
                        />
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-semibold text-sm text-stone-950 dark:text-stone-50 truncate">
                              {s.title}
                            </span>
                            {isPending ? (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                                <Clock className="w-3 h-3" />
                                <span>Təsdiq gözləyir</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
                                <CheckCircle2 className="w-3 h-3" />
                                <span>Təsdiqlənib</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-stone-500 dark:text-stone-400 truncate">
                            {s.artistName} ·{' '}
                            <span className="font-mono text-amber-600 dark:text-amber-400 font-semibold">
                              {s.originalKey}
                            </span>{' '}
                            · {songChords.slice(0, 4).join(' ')}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => onSelectSong(s)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>Bax</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => onEditSong(s)}
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                          <span>{isAdmin && isPending ? 'Yoxla / Düzəliş' : 'Redaktə'}</span>
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          )}
        </div>
      </div>
    );
  }

  // ============================================================================
  // CASE 2: USER IS SIGNED OUT -> LOGIN / REGISTER VIEW ("Giriş və Qeydiyyat")
  // ============================================================================
  return (
    <div className="max-w-md mx-auto my-6 sm:my-10 space-y-6">
      <button
        type="button"
        onClick={onBackToCatalog}
        className="inline-flex items-center gap-2 text-sm font-medium text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        <span>Ana səhifəyə qayıt</span>
      </button>

      {redirectToAddSong && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-xs sm:text-sm text-amber-800 dark:text-amber-200 flex items-start gap-3">
          <Sparkles className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <div className="font-semibold">
              {prefillSongTitle
                ? `"${prefillSongTitle}" mahnısını əlavə etmək üçün daxil olun`
                : 'Mahnı və akkord əlavə etmək üçün hesabınıza daxil olun'}
            </div>
            <p className="text-xs opacity-90">
              Hesabınıza daxil olduqdan və ya qeydiyyatdan keçdikdən dərhal sonra mahnı əlavə etmə səhifəsi açılacaq.
            </p>
          </div>
        </div>
      )}

      <div className="rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-stone-900/90 p-6 sm:p-8 space-y-6 shadow-xs">
        {/* Mode Switcher Tabs: Giriş vs Qeydiyyat */}
        <div className="grid grid-cols-2 p-1 rounded-xl bg-stone-100 dark:bg-stone-950 border border-stone-200/80 dark:border-stone-800">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setErrorMsg(null);
            }}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'login'
                ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-white shadow-2xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            Daxil ol
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setErrorMsg(null);
            }}
            className={`py-2 text-xs sm:text-sm font-semibold rounded-lg transition-colors cursor-pointer ${
              mode === 'register'
                ? 'bg-white dark:bg-stone-800 text-stone-950 dark:text-white shadow-2xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-white'
            }`}
          >
            Qeydiyyat (Yeni Hesab)
          </button>
        </div>

        <div className="text-center space-y-1.5">
          <h1 className="text-xl sm:text-2xl font-bold text-stone-950 dark:text-stone-50">
            {mode === 'login' ? 'Hesabınıza Daxil Olun' : 'Yeni Hesab Yaradın'}
          </h1>
          <p className="text-xs sm:text-sm text-stone-500 dark:text-stone-400">
            {mode === 'login'
              ? 'Mahnı əlavə etmək və hesabınızı idarə etmək üçün daxil olun'
              : 'Bir neçə saniyəyə qeydiyyatdan keçərək mahnı və akkordlar paylaşın'}
          </p>
        </div>

        {errorMsg && (
          <div
            role="alert"
            className="rounded-xl border border-red-500/40 bg-red-500/10 px-4 py-3 text-xs text-red-600 dark:text-red-300 flex items-start gap-2.5 leading-relaxed"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Primary Google Sign-In Button with Official Google Logo on the Left */}
        <Button
          type="button"
          onClick={handleGoogleAuth}
          disabled={submitting}
          className="w-full h-11 text-sm font-semibold flex items-center justify-center gap-2.5"
        >
          <span className="w-6 h-6 rounded-full bg-white flex items-center justify-center shrink-0 shadow-2xs">
            <Image
              src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg"
              alt="Google"
              width={16}
              height={16}
              referrerPolicy="no-referrer"
              className="w-4 h-4"
            />
          </span>
          <span>Google ilə daxil ol</span>
        </Button>

        <div className="relative flex items-center justify-center">
          <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
          <span className="bg-white dark:bg-stone-900 px-3 text-[11px] uppercase tracking-wider text-stone-400 whitespace-nowrap">
            və ya e-poçt ilə
          </span>
          <div className="border-t border-stone-200 dark:border-stone-800 w-full" />
        </div>

        {/* Email & Password Form */}
        <form onSubmit={handleEmailSubmit} className="space-y-4">
          {mode === 'register' && (
            <div className="space-y-1.5">
              <label
                htmlFor="auth-name-input"
                className="text-xs font-medium text-stone-700 dark:text-stone-300"
              >
                Ad və Soyad
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <Input
                  id="auth-name-input"
                  placeholder="Adınız və soyadınız"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <label
              htmlFor="auth-email-input"
              className="text-xs font-medium text-stone-700 dark:text-stone-300"
            >
              E-poçt Ünvanı
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                id="auth-email-input"
                type="email"
                placeholder="ornek@mail.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="auth-password-input"
              className="text-xs font-medium text-stone-700 dark:text-stone-300"
            >
              Şifrə
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <Input
                id="auth-password-input"
                type="password"
                placeholder="Ən azı 6 simvol"
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                className="pl-10"
              />
            </div>
          </div>

          <Button
            type="submit"
            variant="outline"
            disabled={submitting}
            className="w-full h-11 text-sm font-semibold"
          >
            {mode === 'login' ? (
              <>
                <LogIn className="w-4 h-4" />
                <span>{submitting ? 'Yoxlanılır...' : 'E-poçt ilə Daxil Ol'}</span>
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4" />
                <span>{submitting ? 'Qeydiyyat aparılır...' : 'Qeydiyyat'}</span>
              </>
            )}
          </Button>
        </form>
      </div>
    </div>
  );
}
