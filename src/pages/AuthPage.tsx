import React, { useEffect, useState } from 'react';
import { ArrowLeft, Lock, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';

type AuthMode = 'login' | 'register' | 'claim_admin';

export function AuthPage({
  onNavigate,
  redirectAfterAuth = '/dashboard',
}: {
  onNavigate: (path: string) => void;
  redirectAfterAuth?: string;
}) {
  const {
    user,
    loading,
    loginWithPostgres,
    registerWithPostgres,
    claimInitialAdmin,
    loginWithGoogle,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [hasAdmin, setHasAdmin] = useState<boolean>(true);
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      onNavigate(redirectAfterAuth);
    }
  }, [user, onNavigate, redirectAfterAuth]);

  useEffect(() => {
    fetch('/api/auth/bootstrap-status')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { hasAdmin?: boolean } | null) => {
        if (data && typeof data.hasAdmin === 'boolean') {
          setHasAdmin(data.hasAdmin);
        }
      })
      .catch(() => undefined);
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      if (mode === 'login') {
        await loginWithPostgres(email, password);
      } else if (mode === 'register') {
        await registerWithPostgres(email, displayName, password);
      } else {
        await claimInitialAdmin(email, displayName, password);
      }
      onNavigate(redirectAfterAuth);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Authentication request failed.'
      );
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    try {
      await loginWithGoogle();
      onNavigate(redirectAfterAuth);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled.'
      );
    }
  };

  return (
    <div className="flex min-h-screen flex-col justify-between bg-[#F8FAFC] px-6 py-8">
      <div className="mx-auto w-full max-w-md">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back to Kithline Home</span>
        </button>
      </div>

      <div className="kith-surface mx-auto my-8 w-full max-w-md rounded-2xl border border-slate-200 bg-white p-8">
        <div className="space-y-2">
          <h1 className="font-display text-2xl font-bold text-slate-900">
            {mode === 'login'
              ? 'Sign in to Kithline'
              : mode === 'register'
                ? 'Create your member account'
                : 'Claim initial administrator'}
          </h1>
          <p className="kith-muted text-sm text-slate-600">
            Credentials are verified directly against PostgreSQL with scrypt
            hashing and in-memory session tokens—zero third-party tracking.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="mt-6 flex flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
            }}
            className={`min-h-[40px] flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'login'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`min-h-[40px] flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
              mode === 'register'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Register
          </button>
          {!hasAdmin && (
            <button
              type="button"
              onClick={() => {
                setMode('claim_admin');
                setError(null);
              }}
              className={`min-h-[40px] flex-1 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                mode === 'claim_admin'
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'text-teal-800 hover:bg-teal-50'
              }`}
            >
              Setup Admin
            </button>
          )}
        </div>

        {mode === 'claim_admin' && !hasAdmin && (
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-teal-200 bg-teal-50 p-3 text-xs text-teal-950">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-teal-700" />
            <span>
              First-run setup: Create the primary Administrator account in
              PostgreSQL. This option automatically locks once claimed.
            </span>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {(mode === 'register' || mode === 'claim_admin') && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-sm font-medium text-slate-800"
              >
                Full Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                minLength={2}
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="e.g., Jordan Taylor"
                className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-700"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-sm font-medium text-slate-800"
            >
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-700"
            />
          </div>

          <div>
            <label
              htmlFor="auth-password"
              className="block text-sm font-medium text-slate-800"
            >
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'claim_admin' ? 10 : 8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={
                mode === 'claim_admin'
                  ? 'Minimum 10 characters'
                  : 'Minimum 8 characters'
              }
              className="mt-1.5 min-h-[44px] w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-700"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[48px] w-full rounded-lg bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 disabled:opacity-60"
          >
            {loading
              ? 'Verifying...'
              : mode === 'login'
                ? 'Sign In'
                : mode === 'register'
                  ? 'Create Account'
                  : 'Create Administrator'}
          </button>
        </form>

        <div className="my-6 flex items-center gap-3">
          <div className="h-px flex-1 bg-slate-200" />
          <span className="text-xs font-medium text-slate-500">or</span>
          <div className="h-px flex-1 bg-slate-200" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="min-h-[48px] w-full rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 disabled:opacity-60"
        >
          Continue with Google
        </button>

        <p className="kith-muted mt-5 flex items-center justify-center gap-1.5 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5 text-teal-700" />
          <span>Protected by sliding-window rate limiting & scrypt</span>
        </p>
      </div>

      <div className="text-center text-xs text-slate-500">
        Kithline Companion Service
      </div>
    </div>
  );
}
