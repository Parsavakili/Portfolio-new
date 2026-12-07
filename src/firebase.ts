import { getApps, initializeApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  signOut,
  type Auth,
} from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

let cachedAuth: Auth | null = null;
let cachedProvider: GoogleAuthProvider | null = null;

function ensureGoogleAuth(): { auth: Auth; provider: GoogleAuthProvider } {
  if (!cachedAuth) {
    const app =
      getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
    cachedAuth = getAuth(app);
  }
  if (!cachedProvider) {
    cachedProvider = new GoogleAuthProvider();
    cachedProvider.setCustomParameters({ prompt: 'select_account' });
  }
  return { auth: cachedAuth, provider: cachedProvider };
}

export async function signInWithGooglePopupForIdToken(): Promise<{
  idToken: string;
  email: string;
}> {
  const { auth, provider } = ensureGoogleAuth();
  const credential = await signInWithPopup(auth, provider);
  const idToken = await credential.user.getIdToken(true);
  return {
    idToken,
    email: credential.user.email ?? '',
  };
}

export async function signOutGoogleIfInitialized(): Promise<void> {
  if (!cachedAuth) return;
  try {
    await signOut(cachedAuth);
  } catch {
    // Ignore sign-out errors if offline or Google endpoints are unreachable
  }
}

export function isTransientNetworkError(error: unknown): boolean {
  if (!error) return false;
  const code =
    typeof error === 'object' && 'code' in error
      ? String((error as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error).toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'auth/network-request-failed' ||
    msg.includes('network-request-failed') ||
    msg.includes('failed to fetch') ||
    msg.includes('networkerror')
  );
}
