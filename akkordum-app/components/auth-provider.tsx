'use client';

import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { auth, googleAuthProvider, testFirestoreConnection } from '@/src/lib/firebase';
import {
  ensureUserProfileInFirestoreClient,
  updateUserProfileInFirestoreClient,
} from '@/src/lib/firestore-client';

interface AuthContextValue {
  user: User | null;
  displayName: string;
  idToken: string | null;
  loading: boolean;
  signInWithGoogle: () => Promise<User | null>;
  loginWithEmail: (email: string, password: string) => Promise<User | null>;
  registerWithEmail: (name: string, email: string, password: string) => Promise<User | null>;
  updateUserDisplayName: (newName: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  displayName: '',
  idToken: null,
  loading: true,
  signInWithGoogle: async () => null,
  loginWithEmail: async () => null,
  registerWithEmail: async () => null,
  updateUserDisplayName: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [displayName, setDisplayName] = useState<string>('');
  const [idToken, setIdToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Validate connection to Firestore on initial client boot
    testFirestoreConnection();

    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        const fallbackName =
          firebaseUser.displayName || firebaseUser.email?.split('@')[0] || 'İstifadəçi';
        setDisplayName(fallbackName);
        try {
          const token = await firebaseUser.getIdToken();
          setIdToken(token);
          await fetch('/api/auth/sync', {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${token}`,
            },
          });
          if (firebaseUser.email) {
            const syncedName = await ensureUserProfileInFirestoreClient(
              firebaseUser.uid,
              firebaseUser.email,
              fallbackName
            );
            setDisplayName(syncedName);
          }
        } catch (err) {
          console.error('Error syncing authenticated user:', err);
        }
      } else {
        setIdToken(null);
        setDisplayName('');
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async (): Promise<User | null> => {
    const cred = await signInWithPopup(auth, googleAuthProvider);
    const token = await cred.user.getIdToken();
    setIdToken(token);
    await fetch('/api/auth/sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return cred.user;
  };

  const loginWithEmail = async (email: string, password: string): Promise<User | null> => {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), password);
    const token = await cred.user.getIdToken();
    setIdToken(token);
    await fetch('/api/auth/sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return cred.user;
  };

  const registerWithEmail = async (
    name: string,
    email: string,
    password: string
  ): Promise<User | null> => {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    const cleanName = name.trim() || email.split('@')[0] || 'İstifadəçi';
    await updateProfile(cred.user, { displayName: cleanName });
    setDisplayName(cleanName);
    const token = await cred.user.getIdToken(true);
    setIdToken(token);
    await fetch('/api/auth/sync', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
      },
    });
    return cred.user;
  };

  const updateUserDisplayName = async (newName: string): Promise<void> => {
    if (!auth.currentUser) return;
    const cleanName = newName.trim().slice(0, 100);
    if (!cleanName) return;
    await updateProfile(auth.currentUser, { displayName: cleanName });
    await updateUserProfileInFirestoreClient(auth.currentUser.uid, cleanName);
    setDisplayName(cleanName);
  };

  const logout = async () => {
    try {
      await signOut(auth);
      setIdToken(null);
      setDisplayName('');
    } catch (error) {
      console.error('Sign out failed:', error);
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        displayName,
        idToken,
        loading,
        signInWithGoogle,
        loginWithEmail,
        registerWithEmail,
        updateUserDisplayName,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
