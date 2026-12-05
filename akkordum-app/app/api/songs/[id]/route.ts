import { NextRequest, NextResponse } from 'next/server';
import {
  updateSongRecord,
  deleteSongRecord,
  incrementSongViewsRecord,
  getAllCatalogData,
  getAllSongsIncludingPending,
  CreateSongInput,
} from '../../../../src/db/repository.ts';
import {
  verifyRequestAuth,
  ADMIN_EMAIL,
} from '../../../../src/lib/auth-helper.ts';

export async function PUT(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const songId = Number(id);
    if (!songId || Number.isNaN(songId)) {
      return NextResponse.json({ error: 'Yanlış mahnı ID-si.' }, { status: 400 });
    }

    const body = (await req.json()) as Partial<CreateSongInput> & { action?: string };

    if (body.action === 'increment_view') {
      await incrementSongViewsRecord(songId);
      return NextResponse.json({ ok: true });
    }

    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Düzəliş etmək üçün hesabınıza daxil olun.' },
        { status: 401 }
      );
    }

    const allSongs = await getAllSongsIncludingPending();
    const targetSong = allSongs.find((s) => s.id === songId);
    const isAdmin = Boolean(authUser.email_verified && authUser.email === ADMIN_EMAIL);
    const isAuthor = Boolean(targetSong?.authorUid && targetSong.authorUid === authUser.uid);

    if (body.action === 'approve') {
      if (!isAdmin) {
        return NextResponse.json(
          { error: 'İcazə yoxdur: Yalnız sayt idarəçisi (admin) mahnı sorğusunu təsdiqləyə bilər.' },
          { status: 403 }
        );
      }
      const approved = await updateSongRecord(songId, { isPublished: true });
      const catalog = await getAllCatalogData();
      return NextResponse.json({ song: approved, catalog });
    }

    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Yalnız öz əlavə etdiyiniz mahnını və ya idarəçi kimi düzəliş edə bilərsiniz.' },
        { status: 403 }
      );
    }

    const sanitizedUpdate: Partial<CreateSongInput> = {
      ...body,
      // Non-admin authors cannot self-publish; admins can publish when saving edits
      isPublished: isAdmin
        ? body.isPublished !== undefined
          ? Boolean(body.isPublished)
          : true
        : targetSong?.isPublished ?? false,
    };

    const updated = await updateSongRecord(songId, sanitizedUpdate);
    const catalog = await getAllCatalogData();
    return NextResponse.json({ song: updated, catalog });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Mahnını yeniləmək mümkün olmadı.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Mahnı silmək üçün hesabınıza daxil olun.' },
        { status: 401 }
      );
    }

    const { id } = await context.params;
    const songId = Number(id);
    if (!songId || Number.isNaN(songId)) {
      return NextResponse.json({ error: 'Yanlış mahnı ID-si.' }, { status: 400 });
    }

    const allSongs = await getAllSongsIncludingPending();
    const targetSong = allSongs.find((s) => s.id === songId);
    const isAdmin = Boolean(authUser.email_verified && authUser.email === ADMIN_EMAIL);
    const isAuthor = Boolean(targetSong?.authorUid && targetSong.authorUid === authUser.uid);

    if (!isAdmin && !isAuthor) {
      return NextResponse.json(
        { error: 'İcazə yoxdur: Yalnız öz əlavə etdiyiniz mahnını silə bilərsiniz.' },
        { status: 403 }
      );
    }

    await deleteSongRecord(songId);
    const catalog = await getAllCatalogData();
    return NextResponse.json({ ok: true, catalog });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Mahnını silmək mümkün olmadı.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
