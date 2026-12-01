'use client';

import { useEffect, useState } from 'react';
import {
  Lock,
  ShieldCheck,
  ArrowRight,
  Mail,
  KeyRound,
  Building2,
  Eye,
  EyeOff,
} from 'lucide-react';
import {
  STUDIO_COPY,
  readStoredLocale,
  saveStoredLocale,
  type StudioLocale,
} from '@/lib/i18n';
import { StudioDashboard } from './StudioDashboard';

type LoginMode = 'admin' | 'client';

export function StudioShell({
  initialAuthenticated,
  isCloudMode,
}: {
  initialAuthenticated: boolean;
  isCloudMode: boolean;
}) {
  const [authenticated, setAuthenticated] = useState(initialAuthenticated);
  const [loginMode, setLoginMode] = useState<LoginMode>('client');
  const [locale, setLocale] = useState<StudioLocale>('vi');
  const [passcode, setPasscode] = useState('');
  const [showPasscode, setShowPasscode] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setLocale(readStoredLocale());
    if (typeof window !== 'undefined') {
      const qs = new URLSearchParams(window.location.search).get('mode');
      const saved = window.localStorage.getItem('tym_login_mode');
      if (qs === 'admin' || saved === 'admin') {
        setLoginMode('admin');
      } else {
        setLoginMode('client');
      }
    }
  }, []);

  function switchLoginMode(mode: LoginMode) {
    setLoginMode(mode);
    setError(null);
    if (typeof window !== 'undefined') {
      window.localStorage.setItem('tym_login_mode', mode);
    }
  }

  function changeLocale(next: StudioLocale) {
    setLocale(next);
    saveStoredLocale(next);
  }

  const t = STUDIO_COPY[locale];

  async function handleLogin(e: React.FormEvent, overrideCode?: string) {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const payload =
        loginMode === 'client' && !overrideCode
          ? { email: email.trim(), password }
          : { passcode: overrideCode ?? passcode };

      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Đăng nhập thất bại');
        return;
      }
      setAuthenticated(true);
    } catch {
      setError('Không thể kết nối máy chủ.');
    } finally {
      setLoading(false);
    }
  }

  async function handleLogout() {
    await fetch('/api/auth', { method: 'DELETE' });
    setAuthenticated(false);
    setPasscode('');
    setPassword('');
  }

  if (authenticated) {
    return (
      <StudioDashboard
        onLogout={handleLogout}
        locale={locale}
        onChangeLocale={changeLocale}
      />
    );
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#090B0F] px-4 py-12">
      {/* Subtle gold ambient glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#D4A853]/14 blur-3xl" />

      <div className="relative w-full max-w-md rounded-2xl border border-white/12 bg-[#11151C]/95 p-7 shadow-2xl backdrop-blur sm:p-8">
        {/* Top brand + Locale Switcher */}
        <div className="mb-6 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tym-logo.png"
              alt="TYM Production"
              className="h-14 w-14 rounded-2xl shadow-lg shadow-[#D4A853]/20 ring-1 ring-[#D4A853]/40"
            />
            <div>
              <h1 className="text-xl font-extrabold tracking-tight text-white">
                TYM Screen <span className="text-[#D4A853]">Studio</span>
              </h1>
              <p className="text-xs text-zinc-400">{t.loginSubtitle}</p>
            </div>
          </div>

          <div
            className="inline-flex shrink-0 rounded-lg border border-white/10 bg-[#090B0F] p-0.5 text-[11px] font-bold"
            role="group"
            aria-label="Language"
          >
            {(['vi', 'fr', 'en'] as StudioLocale[]).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => changeLocale(code)}
                className={`rounded-md px-2 py-1 uppercase transition ${
                  locale === code
                    ? 'bg-[#D4A853]/20 text-[#F5DFAC]'
                    : 'text-zinc-400 hover:text-white'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        {/* Mode Switcher: Client Portal first (95% of users are restaurant owners!) */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
          <button
            type="button"
            onClick={() => switchLoginMode('client')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              loginMode === 'client'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            {t.clientTab}
          </button>
          <button
            type="button"
            onClick={() => switchLoginMode('admin')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition ${
              loginMode === 'admin'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            {t.adminTab}
          </button>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          {loginMode === 'admin' ? (
            <div>
              <label
                htmlFor="passcode"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-zinc-300"
              >
                {t.passcodeLabel}
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  id="passcode"
                  type={showPasscode ? 'text' : 'password'}
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder={t.passcodePlaceholder}
                  autoFocus
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] py-3 pl-10 pr-12 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPasscode((v) => !v)}
                  aria-label={showPasscode ? t.hidePassword : t.showPassword}
                  title={showPasscode ? t.hidePassword : t.showPassword}
                  className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
                >
                  {showPasscode ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="client-email"
                  className="mb-1.5 block text-xs font-semibold tracking-wide text-zinc-300"
                >
                  {t.emailLabel}
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="client-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@restaurant.ca"
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="client-password"
                  className="mb-1.5 block text-xs font-semibold tracking-wide text-zinc-300"
                >
                  {t.passwordLabel}
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                  <input
                    id="client-password"
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t.passwordPlaceholder}
                    required
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] py-3 pl-10 pr-12 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t.hidePassword : t.showPassword}
                    title={showPassword ? t.hidePassword : t.showPassword}
                    className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white/10 hover:text-white"
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={
              loading ||
              (loginMode === 'admin' ? !passcode.trim() : !email.trim() || !password)
            }
            className="flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-4 py-3 text-sm font-bold text-black shadow-lg shadow-[#D4A853]/20 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? t.loggingIn : t.loginBtn}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {!isCloudMode && loginMode === 'admin' && (
          <div className="mt-5 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs text-zinc-300">
                <p className="font-semibold text-[#E8C77B]">Chế độ Local Pilot</p>
                <p className="mt-0.5 text-zinc-400">
                  Mật khẩu mặc định: <code className="rounded bg-black/50 px-1.5 py-0.5 text-[#E8C77B]">tym2026</code>
                </p>
              </div>
              <button
                type="button"
                onClick={(e) => handleLogin(e, 'tym2026')}
                className="shrink-0 rounded-lg border border-[#D4A853]/40 bg-[#D4A853]/15 px-3 py-1.5 text-xs font-semibold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
              >
                Vào nhanh
              </button>
            </div>
          </div>
        )}

        <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-xs text-zinc-400">
          <a href="/" className="inline-flex items-center gap-1.5 text-zinc-400 hover:text-[#F5DFAC]">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            {t.backToHome}
          </a>
          <div className="flex items-center gap-3">
            <a href="/privacy" className="hover:text-[#F5DFAC]">
              Loi 25
            </a>
            <span className="font-mono text-[#E8C77B]">v2.0 Studio</span>
          </div>
        </div>
      </div>
    </main>
  );
}
