import { NextRequest, NextResponse } from 'next/server';
import { verifyRequestAuth } from '../../../../src/lib/auth-helper.ts';

export async function POST(req: NextRequest) {
  try {
    const decoded = await verifyRequestAuth(req);
    if (!decoded) {
      return NextResponse.json({ error: 'Unauthorized: Missing or invalid token' }, { status: 401 });
    }
    return NextResponse.json({
      uid: decoded.uid,
      email: decoded.email,
      name: decoded.name || decoded.email,
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : 'Authentication sync failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
