import { NextRequest, NextResponse } from 'next/server';
import {
  getAllSongRequests,
  createSongRequestRecord,
  deleteSongRequestRecord,
  type CreateSongRequestInput,
} from '../../../src/db/repository.ts';
import { verifyRequestAuth, ADMIN_EMAIL } from '../../../src/lib/auth-helper.ts';

export async function GET(req: NextRequest) {
  try {
    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json({ requests: [] });
    }
    const isAdmin = Boolean(authUser.email_verified && authUser.email === ADMIN_EMAIL);
    const allRequests = await getAllSongRequests();
    const filtered = isAdmin
      ? allRequests
      : allRequests.filter((r) => r.authorUid === authUser.uid);
    return NextResponse.json({ requests: filtered });
  } catch {
    return NextResponse.json({ requests: [] });
  }
}

export async function POST(req: NextRequest) {
  try {
    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json(
        { error: 'Mahnı istəyi göndərmək üçün hesabınıza daxil olmalısınız.' },
        { status: 401 }
      );
    }

    const body = (await req.json()) as CreateSongRequestInput;
    if (!body.title?.trim()) {
      return NextResponse.json(
        { error: 'Zəhmət olmasa istədiyiniz mahnının adını yazın.' },
        { status: 400 }
      );
    }

    const created = await createSongRequestRecord({
      id: body.id,
      title: body.title.trim(),
      artistName: body.artistName?.trim() || 'Digər İfaçılar',
      note: body.note?.trim() || '',
      authorUid: authUser.uid,
    });

    const allRequests = await getAllSongRequests();
    return NextResponse.json({ request: created, requests: allRequests }, { status: 201 });
  } catch (error: unknown) {
    const message =
      error instanceof Error ? error.message : 'Mahnı istəyini göndərmək mümkün olmadı.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const authUser = await verifyRequestAuth(req);
    if (!authUser) {
      return NextResponse.json({ error: 'İcazə yoxdur.' }, { status: 401 });
    }
    const { searchParams } = new URL(req.url);
    const idParam = Number(searchParams.get('id') || 0);
    if (!idParam) {
      return NextResponse.json({ error: 'İstək ID-si göstərilməyib.' }, { status: 400 });
    }

    await deleteSongRequestRecord(idParam);
    const allRequests = await getAllSongRequests();
    return NextResponse.json({ requests: allRequests });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Silinmə xətası baş verdi.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
