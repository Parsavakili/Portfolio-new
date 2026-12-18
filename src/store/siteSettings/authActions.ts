import { isTransientNetworkError } from '../../utils/networkErrors';
import { authHeaders, parseJsonSafe, writeSessionToken } from './storage';
import type {
  AuthStatusResponse,
  SiteSettingsGet,
  SiteSettingsSet,
  SiteSettingsState,
} from './types';

export type AuthActionsSlice = Pick<
  SiteSettingsState,
  | 'fetchAuthStatus'
  | 'setupManualAdmin'
  | 'signInManual'
  | 'signInWithGoogle'
  | 'updateManualCredentials'
  | 'signOutAdmin'
>;

export function createAuthActions(
  set: SiteSettingsSet,
  get: SiteSettingsGet
): AuthActionsSlice {
  return {
    fetchAuthStatus: async () => {
      if (!get().isAdmin) {
        set({ authChecking: true });
      }
      try {
        const token = get().sessionToken;
        const res = await fetch('/api/auth/status', {
          credentials: 'include',
          cache: 'no-store',
          headers: token ? { Authorization: `Bearer ${token}` } : {},
        });
        const data = await parseJsonSafe<AuthStatusResponse>(res);
        if (!res.ok || !data) {
          set({ authReady: true, authChecking: false, apiUnavailable: true });
          return;
        }
        const wasAdmin = get().isAdmin;
        const nextToken = data.authenticated
          ? (typeof data.token === 'string' && data.token ? data.token : token)
          : null;
        set({
          authReady: true,
          authChecking: false,
          apiUnavailable: false,
          needsSetup: Boolean(data.needsSetup),
          envOverrideActive: Boolean(data.envOverrideActive),
          storageEphemeral: Boolean(data.storageEphemeral),
          storageBackend:
            data.storageBackend === 'firestore' ||
            data.storageBackend === 'sqlite' ||
            data.storageBackend === 'json-file' ||
            data.storageBackend === 'json-tmp'
              ? data.storageBackend
              : 'json-tmp',
          storageIssue:
            data.storageIssue === 'no-credentials' ||
            data.storageIssue === 'sdk-missing' ||
            data.storageIssue === 'unreachable' ||
            data.storageIssue === 'invalid-key'
              ? data.storageIssue
              : null,
          isAdmin: Boolean(data.authenticated),
          authMethod: data.authenticated ? data.method : null,
          adminIdentity: data.authenticated ? data.identity : null,
          adminUsername: data.authenticated ? data.username : null,
          sessionToken: nextToken,
        });
        if (data.authenticated && !wasAdmin) {
          void get().loadCmsItems(true);
        }
      } catch {
        set({ authReady: true, authChecking: false });
      }
    },

    setupManualAdmin: async (username, password, isFa = false) => {
      set({ authBusy: true, errorMessage: null, authNotice: null });
      try {
        const res = await fetch('/api/auth/setup', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: username.trim(), password, rememberMe: true }),
        });
        const data = await parseJsonSafe<{
          token?: string;
          identity?: string;
          error?: string;
          status?: AuthStatusResponse;
        }>(res);

        if (!res.ok || !data?.token) {
          set({
            errorMessage:
              data?.error ??
              (isFa
                ? 'خطا در ایجاد حساب ادمین.'
                : 'Could not initialize admin account.'),
          });
          if (res.status === 409) {
            void get().fetchAuthStatus();
          }
          return false;
        }

        writeSessionToken(data.token);
        set({
          sessionToken: data.token,
          isAdmin: true,
          authMethod: 'manual',
          adminIdentity: data.identity ?? username.trim(),
          adminUsername: data.status?.username ?? data.identity ?? username.trim(),
          needsSetup: false,
          envOverrideActive: Boolean(data.status?.envOverrideActive),
          authReady: true,
          lockoutUntilMs: null,
          authNotice: isFa
            ? 'حساب مدیر با موفقیت ایجاد و فعال شد.'
            : 'Admin account created and secured.',
        });
        void get().loadCmsItems(true);
        return true;
      } catch {
        set({
          errorMessage: isFa
            ? 'اتصال به سرور برقرار نشد.'
            : 'Could not reach the backend server.',
        });
        return false;
      } finally {
        set({ authBusy: false });
      }
    },

    signInManual: async (username, password, isFa = false, rememberMe = true) => {
      const cleanUser = username.trim();
      if (!cleanUser || !password) {
        set({
          errorMessage: isFa
            ? 'لطفاً نام کاربری و رمز عبور را وارد کنید.'
            : 'Please enter both username and password.',
        });
        return false;
      }
      set({ authBusy: true, errorMessage: null, authNotice: null });
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: cleanUser, password, rememberMe }),
        });
        const data = await parseJsonSafe<{
          token?: string;
          identity?: string;
          error?: string;
          hint?: string;
          locked?: boolean;
          retryAfterSeconds?: number;
          status?: AuthStatusResponse;
        }>(res);

        if (!res.ok || !data?.token) {
          // A 500 with a JSON body is the function running and throwing: report
          // the server's own hint instead of blaming deployment. A non-JSON body
          // (or 404/405) really is a routing/deployment problem.
          if (res.status >= 500 && data) {
            const hint = typeof data.hint === 'string' ? data.hint : '';
            set({
              apiUnavailable: true,
              errorMessage: isFa
                ? `خطای سرور در ورود (HTTP ${res.status}).${
                    hint ? ` جزئیات: ${hint}` : ''
                  }`
                : `The server failed during sign-in (HTTP ${res.status}).${
                    hint ? ` Detail: ${hint}` : ''
                  }`,
            });
            return false;
          }
          if (res.status === 404 || res.status === 405 || !data) {
            // A 404/405 here almost always means the API function is not deployed
            // (or wrongly routed), not a temporary outage — say so, and name the
            // actual endpoint that answered, so it is diagnosable.
            set({
              apiUnavailable: true,
              errorMessage: isFa
                ? `سرویس احراز هویت در دسترس نیست (پاسخ ${res.status} از /api/auth/login). این نشانه‌ی استقرار ناقص یا مسیریابی اشتباه API است، نه یک قطعی موقت.`
                : `Authentication API unavailable (HTTP ${res.status} from /api/auth/login). This usually means the API function is not deployed or is misrouted — not a temporary outage.`,
            });
            return false;
          }
          const retrySec = Number(data?.retryAfterSeconds ?? 0);
          const locked = Boolean(data?.locked && retrySec > 0);
          if (res.status === 412) {
            set({ needsSetup: true });
          }
          set({
            apiUnavailable: false,
            lockoutUntilMs: locked ? Date.now() + retrySec * 1000 : null,
            errorMessage: locked
              ? isFa
                ? 'به دلیل تلاش‌های ناموفق متوالی، ورود موقتاً مسدود شده است.'
                : 'Too many failed attempts. Sign-in is temporarily locked.'
              : isFa
                ? 'نام کاربری یا رمز عبور نادرست است.'
                : 'Invalid username or password.',
          });
          return false;
        }

        writeSessionToken(data.token);
        set({
          sessionToken: data.token,
          isAdmin: true,
          authMethod: 'manual',
          adminIdentity: data.identity ?? cleanUser,
          adminUsername: data.status?.username ?? data.identity ?? cleanUser,
          needsSetup: false,
          envOverrideActive: Boolean(data.status?.envOverrideActive),
          authReady: true,
          lockoutUntilMs: null,
        });
        void get().loadCmsItems(true);
        return true;
      } catch {
        set({
          errorMessage: isFa
            ? 'اتصال به سرور برقرار نشد.'
            : 'Could not reach the backend server.',
        });
        return false;
      } finally {
        set({ authBusy: false });
      }
    },

    signInWithGoogle: async (isFa = false) => {
      set({ authBusy: true, errorMessage: null, authNotice: null });
      try {
        const {
          signInWithGooglePopupForIdToken,
          signOutGoogleIfInitialized,
        } = await import('../../firebase');
        const { idToken } = await signInWithGooglePopupForIdToken();
        const res = await fetch('/api/auth/google', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ idToken, rememberMe: true }),
        });
        const data = await parseJsonSafe<{
          token?: string;
          identity?: string;
          error?: string;
          status?: AuthStatusResponse;
        }>(res);

        if (!res.ok || !data?.token) {
          await signOutGoogleIfInitialized();
          set({
            errorMessage:
              data?.error ??
              (isFa
                ? 'حساب گوگل شما مجوز ادمین ندارد.'
                : 'Your Google account is not authorized for admin access.'),
          });
          return false;
        }

        writeSessionToken(data.token);
        set({
          sessionToken: data.token,
          isAdmin: true,
          authMethod: 'google',
          adminIdentity: data.identity ?? 'Google Admin',
          adminUsername: data.status?.username ?? null,
          needsSetup: Boolean(data.status?.needsSetup),
          envOverrideActive: Boolean(data.status?.envOverrideActive),
          authReady: true,
          lockoutUntilMs: null,
        });
        void get().loadCmsItems(true);
        return true;
      } catch (error) {
        const message =
          error instanceof Error ? error.message : 'Google sign-in failed.';
        if (!message.includes('popup-closed-by-user')) {
          if (isTransientNetworkError(error)) {
            set({
              errorMessage: isFa
                ? 'ورود با گوگل در حال حاضر در دسترس نیست. می‌توانید با نام کاربری و رمز عبور وارد شوید.'
                : 'Google sign-in is unreachable right now. Please sign in with your username and password instead.',
            });
          } else {
            set({
              errorMessage: isFa
                ? 'ورود با گوگل ناموفق بود. دوباره تلاش کنید.'
                : 'Google sign-in could not be completed. Please try again.',
            });
          }
        }
        return false;
      } finally {
        set({ authBusy: false });
      }
    },

    updateManualCredentials: async (
      currentPassword,
      newUsername,
      newPassword,
      isFa = false
    ) => {
      const token = get().sessionToken;
      if (!token || !get().isAdmin) {
        set({
          errorMessage: isFa
            ? 'برای تغییر مشخصات امنیتی باید وارد حساب ادمین باشید.'
            : 'Admin sign-in is required to update credentials.',
        });
        return false;
      }
      set({ authBusy: true, errorMessage: null, authNotice: null });
      try {
        const res = await fetch('/api/auth/credentials', {
          method: 'PUT',
          credentials: 'include',
          cache: 'no-store',
          headers: authHeaders(token),
          body: JSON.stringify({
            currentPassword,
            newUsername: newUsername.trim(),
            newPassword,
            rememberMe: true,
          }),
        });
        const data = await parseJsonSafe<{
          token?: string;
          username?: string;
          error?: string;
          status?: AuthStatusResponse;
        }>(res);

        if (!res.ok || !data?.token) {
          set({
            errorMessage:
              data?.error ??
              (isFa
                ? 'به‌روزرسانی نام کاربری یا رمز عبور ناموفق بود.'
                : 'Could not update credentials.'),
          });
          return false;
        }

        const nextUser = data.username ?? newUsername.trim();
        if (data.token) writeSessionToken(data.token);
        set((state) => ({
          sessionToken: data.token!,
          adminUsername: nextUser,
          adminIdentity:
            state.authMethod === 'manual' ? nextUser : state.adminIdentity,
          authNotice: isFa
            ? 'نام کاربری / رمز عبور با موفقیت تغییر یافت و نشست‌های قبلی منقضی شدند.'
            : 'Credentials updated and prior sessions invalidated.',
        }));
        return true;
      } catch {
        set({
          errorMessage: isFa
            ? 'اتصال به سرور برقرار نشد.'
            : 'Could not reach the backend server.',
        });
        return false;
      } finally {
        set({ authBusy: false });
      }
    },

    signOutAdmin: async () => {
      const token = get().sessionToken;
      set({ authBusy: true, errorMessage: null, authNotice: null });
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          credentials: 'include',
          cache: 'no-store',
          headers: authHeaders(token),
        }).catch(() => undefined);
        if (get().authMethod === 'google') {
          const { signOutGoogleIfInitialized } = await import('../../firebase');
          await signOutGoogleIfInitialized();
        }
        writeSessionToken(null);
        set({
          sessionToken: null,
          isAdmin: false,
          authMethod: null,
          adminIdentity: null,
          adminUsername: null,
          authReady: true,
          authChecking: false,
        });
        void get().loadCmsItems(false);
      } finally {
        set({ authBusy: false });
      }
    },
  };
}
