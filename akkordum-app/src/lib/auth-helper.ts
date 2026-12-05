import { NextRequest } from 'next/server';
import { adminAuth } from './firebase-admin.ts';
import { DecodedIdToken } from 'firebase-admin/auth';
import { getOrCreateUser } from '../db/repository.ts';

export const ADMIN_EMAIL = 'rahimasim15@gmail.com';

export async function verifyRequestAuth(req: NextRequest): Promise<DecodedIdToken | null> {
  const authHeader = req.headers.get('authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null;
  }

  const token = authHeader.split('Bearer ')[1]?.trim();
  if (!token) return null;

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (decoded.uid && decoded.email) {
      await getOrCreateUser(decoded.uid, decoded.email, decoded.name);
    }
    return decoded;
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    return null;
  }
}

export async function verifyAdminRequest(req: NextRequest): Promise<DecodedIdToken | null> {
  const decoded = await verifyRequestAuth(req);
  if (!decoded) return null;
  if (decoded.email_verified && decoded.email === ADMIN_EMAIL) {
    return decoded;
  }
  return null;
}
