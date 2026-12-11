import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, firebaseEnabled, googleProvider } from '../firebase';

export type CloudAuthStatus = 'off' | 'loading' | 'signed_out' | 'checking' | 'denied' | 'ready';

/**
 * Google sign-in for hosts. Access to the shared library is granted by adding a document
 * `allowedUsers/{lowercased email}` in Firestore (enforced by firestore.rules).
 */
export function useCloudAuth(active: boolean) {
  const [status, setStatus] = useState<CloudAuthStatus>(firebaseEnabled && active ? 'loading' : 'off');
  const [user, setUser] = useState<User | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!firebaseEnabled || !active || !auth || !db) {
      setStatus('off');
      return;
    }
    const firestore = db;
    let cancelled = false;
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      setError('');
      if (!u) {
        setStatus('signed_out');
        return;
      }
      const email = (u.email || '').toLowerCase();
      if (!email) {
        setStatus('denied');
        return;
      }
      setStatus('checking');
      try {
        const snap = await getDoc(doc(firestore, 'allowedUsers', email));
        if (!cancelled) setStatus(snap.exists() ? 'ready' : 'denied');
      } catch (err: any) {
        if (cancelled) return;
        if (err?.code !== 'permission-denied') setError(err?.message || String(err));
        setStatus('denied');
      }
    });
    return () => {
      cancelled = true;
      unsub();
    };
  }, [active]);

  const signIn = useCallback(async () => {
    if (!auth) return;
    setError('');
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err: any) {
      if (err?.code === 'auth/popup-closed-by-user' || err?.code === 'auth/cancelled-popup-request') return;
      setError(
        err?.code === 'auth/unauthorized-domain'
          ? `This domain (${window.location.hostname}) is not authorized in Firebase Authentication settings.`
          : err?.message || String(err)
      );
    }
  }, []);

  const logOut = useCallback(async () => {
    if (auth) await signOut(auth);
  }, []);

  return { status, user, error, signIn, logOut };
}
