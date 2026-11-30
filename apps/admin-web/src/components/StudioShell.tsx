'use client';

import { useState } from 'react';
import { Lock, ShieldCheck, ArrowRight, Mail, KeyRound, Building2 } from 'lucide-react';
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
  const [loginMode, setLoginMode] = useState<LoginMode>('admin');
  const [passcode, setPasscode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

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
    return <StudioDashboard onLogout={handleLogout} />;
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-[#090B0F] px-4 py-12">
      {/* Subtle gold ambient glow */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-[#D4A853]/12 blur-3xl" />

      <div className="relative w-full max-w-md rounded-2xl border border-white/10 bg-[#11151C]/95 p-8 shadow-2xl backdrop-blur">
        <div className="mb-6 flex items-center gap-3.5">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/tym-logo.png"
            alt="TYM Production"
            className="h-14 w-14 rounded-2xl shadow-lg shadow-[#D4A853]/15 ring-1 ring-[#D4A853]/30"
          />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white">
              TYM Screen <span className="text-[#D4A853]">Studio</span>
            </h1>
            <p className="text-xs text-zinc-400">
              Agency Digital Signage CMS · TYM Production
            </p>
          </div>
        </div>

        {/* Mode Switcher: TYM Admin vs Client Portal */}
        <div className="mb-5 grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
          <button
            type="button"
            onClick={() => {
              setLoginMode('admin');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              loginMode === 'admin'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <KeyRound className="h-3.5 w-3.5" />
            TYM Admin
          </button>
          <button
            type="button"
            onClick={() => {
              setLoginMode('client');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-semibold transition ${
              loginMode === 'client'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Building2 className="h-3.5 w-3.5" />
            Cổng Chủ Quán
          </button>
        </div>

        <form onSubmit={handleLogin} className="space-y-4">
          {loginMode === 'admin' ? (
            <div>
              <label
                htmlFor="passcode"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
              >
                Mã truy cập quản trị (Agency Passcode)
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                <input
                  id="passcode"
                  type="password"
                  value={passcode}
                  onChange={(e) => setPasscode(e.target.value)}
                  placeholder="Nhập mã truy cập..."
                  autoFocus
                  className="w-full rounded-xl border border-white/10 bg-[#090B0F] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="client-email"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
                >
                  Email tài khoản quán
                </label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="client-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="owner@patisseriedzung.ca"
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                  />
                </div>
              </div>
              <div>
                <label
                  htmlFor="client-password"
                  className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-zinc-400"
                >
                  Mật khẩu
                </label>
                <div className="relative">
                  <Lock className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
                  <input
                    id="client-password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Nhập mật khẩu được TYM cấp..."
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#090B0F] py-3 pl-10 pr-4 text-sm text-white placeholder-zinc-500 outline-none transition focus:border-[#D4A853]/70 focus:ring-2 focus:ring-[#D4A853]/20"
                  />
                </div>
              </div>
            </div>
          )}

          {error && (
            <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-300">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={
              loading ||
              (loginMode === 'admin' ? !passcode.trim() : !email.trim() || !password)
            }
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-4 py-3 text-sm font-semibold text-black shadow-lg shadow-[#D4A853]/15 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {loading ? 'Đang xác thực...' : 'Vào TYM Screen Studio'}
            <ArrowRight className="h-4 w-4" />
          </button>
        </form>

        {!isCloudMode && loginMode === 'admin' && (
          <div className="mt-5 rounded-xl border border-[#D4A853]/25 bg-[#D4A853]/8 p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="text-xs text-zinc-300">
                <p className="font-semibold text-[#E8C77B]">Chế độ Local Pilot (Pâtisserie Dzung)</p>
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

        <div className="mt-6 flex items-center justify-between border-t border-white/8 pt-4 text-[11px] text-zinc-500">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
            Offline-First · RBAC · Gemini AI
          </span>
          <span>v1.8.0 Studio</span>
        </div>
      </div>
    </main>
  );
}
