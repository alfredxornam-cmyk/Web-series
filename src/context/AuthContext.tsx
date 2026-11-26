import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { signInWithPopup, signOut as firebaseSignOut } from 'firebase/auth';
import { auth, googleAuthProvider } from '../lib/firebase.ts';

export type UserRole = 'admin' | 'coordinator' | 'analyst' | 'member';

export interface AccessibilityPreferences {
  fontScale: 'standard' | 'large';
  highContrast: boolean;
  reducedMotion: boolean;
  plainLanguage: boolean;
}

export interface AuthUser {
  id: number;
  uid: string;
  email: string;
  displayName: string;
  role: UserRole;
  status: string;
  authProvider: string;
  accessibilityPrefs: AccessibilityPreferences;
}

const DEFAULT_PREFS: AccessibilityPreferences = {
  fontScale: 'standard',
  highContrast: false,
  reducedMotion: false,
  plainLanguage: false,
};

interface AuthContextValue {
  user: AuthUser | null;
  token: string | null;
  loading: boolean;
  accessibility: AccessibilityPreferences;
  updateAccessibility: (next: Partial<AccessibilityPreferences>) => Promise<void>;
  loginWithPostgres: (email: string, password: string) => Promise<AuthUser>;
  registerWithPostgres: (
    email: string,
    displayName: string,
    password: string
  ) => Promise<AuthUser>;
  claimInitialAdmin: (
    email: string,
    displayName: string,
    password: string
  ) => Promise<AuthUser>;
  loginWithGoogle: () => Promise<AuthUser>;
  logout: () => Promise<void>;
  apiFetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function applyAccessibilityToDom(prefs: AccessibilityPreferences) {
  const root = document.documentElement;
  root.setAttribute('data-font-scale', prefs.fontScale);
  root.setAttribute('data-high-contrast', String(prefs.highContrast));
  root.setAttribute('data-reduced-motion', String(prefs.reducedMotion));
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  // Token stays strictly in React memory — never persisted to localStorage
  const [token, setToken] = useState<string | null>(null);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(false);
  const [accessibility, setAccessibility] =
    useState<AccessibilityPreferences>(DEFAULT_PREFS);

  useEffect(() => {
    applyAccessibilityToDom(accessibility);
  }, [accessibility]);

  const apiFetch = useCallback(
    async (url: string, init: RequestInit = {}) => {
      const headers = new Headers(init.headers);
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/json');
      }
      return fetch(url, { ...init, headers });
    },
    [token]
  );

  const applyAuthenticatedSession = useCallback(
    (nextToken: string, nextUser: AuthUser) => {
      setToken(nextToken);
      setUser(nextUser);
      if (nextUser.accessibilityPrefs) {
        setAccessibility(nextUser.accessibilityPrefs);
      }
    },
    []
  );

  const loginWithPostgres = useCallback(
    async (email: string, password: string) => {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          throw new Error(data.error || 'Unable to sign in.');
        }
        applyAuthenticatedSession(data.token, data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthenticatedSession]
  );

  const registerWithPostgres = useCallback(
    async (email: string, displayName: string, password: string) => {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, displayName, password }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          throw new Error(data.error || 'Unable to create account.');
        }
        applyAuthenticatedSession(data.token, data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthenticatedSession]
  );

  const claimInitialAdmin = useCallback(
    async (email: string, displayName: string, password: string) => {
      setLoading(true);
      try {
        const res = await fetch('/api/auth/claim-admin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, displayName, password }),
        });
        const data = (await res.json()) as {
          token?: string;
          user?: AuthUser;
          error?: string;
        };
        if (!res.ok || !data.token || !data.user) {
          throw new Error(data.error || 'Unable to claim admin account.');
        }
        applyAuthenticatedSession(data.token, data.user);
        return data.user;
      } finally {
        setLoading(false);
      }
    },
    [applyAuthenticatedSession]
  );

  const loginWithGoogle = useCallback(async () => {
    setLoading(true);
    try {
      const credential = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await credential.user.getIdToken();
      const res = await fetch('/api/auth/firebase-sync', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
      });
      const data = (await res.json()) as { user?: AuthUser; error?: string };
      if (!res.ok || !data.user) {
        throw new Error(data.error || 'Unable to complete Google sign-in.');
      }
      applyAuthenticatedSession(idToken, data.user);
      return data.user;
    } finally {
      setLoading(false);
    }
  }, [applyAuthenticatedSession]);

  const logout = useCallback(async () => {
    if (token) {
      await fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined);
    }
    if (user?.authProvider === 'firebase') {
      await firebaseSignOut(auth).catch(() => undefined);
    }
    setToken(null);
    setUser(null);
  }, [token, user?.authProvider]);

  const updateAccessibility = useCallback(
    async (next: Partial<AccessibilityPreferences>) => {
      const merged = { ...accessibility, ...next };
      setAccessibility(merged);
      if (token) {
        await fetch('/api/auth/accessibility', {
          method: 'PUT',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(merged),
        }).catch(() => undefined);
      }
    },
    [accessibility, token]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        loading,
        accessibility,
        updateAccessibility,
        loginWithPostgres,
        registerWithPostgres,
        claimInitialAdmin,
        loginWithGoogle,
        logout,
        apiFetch,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
