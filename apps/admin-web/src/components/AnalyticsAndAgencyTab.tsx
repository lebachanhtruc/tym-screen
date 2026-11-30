'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Download,
  Globe,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type { ProofOfPlayReport, StudioUser, Venue } from '@/lib/types';

interface Props {
  isAdmin: boolean;
  venues: Venue[];
  selectedVenueFilter: string;
  studioUsers: StudioUser[];
  initialCustomDomain: string | null;
  onRefreshState: () => Promise<void>;
  onToast: (msg: string) => void;
}

export function AnalyticsAndAgencyTab({
  isAdmin,
  venues,
  selectedVenueFilter,
  studioUsers,
  initialCustomDomain,
  onRefreshState,
  onToast,
}: Props) {
  const [days, setDays] = useState<number>(30);
  const [report, setReport] = useState<ProofOfPlayReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);

  // Client Portal user form
  const [userName, setUserName] = useState('');
  const [userEmail, setUserEmail] = useState('');
  const [userPassword, setUserPassword] = useState('');
  const [userVenueId, setUserVenueId] = useState(venues[0]?.id ?? '');
  const [creatingUser, setCreatingUser] = useState(false);

  // White-label custom domain
  const [customDomain, setCustomDomain] = useState(initialCustomDomain ?? '');
  const [savingDomain, setSavingDomain] = useState(false);

  const loadReport = useCallback(async () => {
    setLoadingReport(true);
    try {
      const qs = new URLSearchParams({ days: String(days) });
      if (selectedVenueFilter !== 'all') qs.set('venueId', selectedVenueFilter);
      const res = await fetch(`/api/analytics/proof-of-play?${qs.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        setReport((await res.json()) as ProofOfPlayReport);
      }
    } finally {
      setLoadingReport(false);
    }
  }, [days, selectedVenueFilter]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (!userVenueId && venues[0]) setUserVenueId(venues[0].id);
  }, [venues, userVenueId]);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setCreatingUser(true);
    try {
      const res = await fetch('/api/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          displayName: userName.trim(),
          email: userEmail.trim(),
          password: userPassword,
          role: 'venue_owner',
          venueId: userVenueId,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        onToast(`Lỗi: ${data.error || 'Không thể tạo tài khoản'}`);
        return;
      }
      setUserName('');
      setUserEmail('');
      setUserPassword('');
      await onRefreshState();
      onToast('Đã cấp tài khoản Cổng Chủ Quán thành công!');
    } finally {
      setCreatingUser(false);
    }
  }

  async function handleDeleteUser(u: StudioUser) {
    if (!window.confirm(`Thu hồi và xóa tài khoản "${u.email}"?`)) return;
    const res = await fetch(`/api/users?id=${encodeURIComponent(u.id)}`, { method: 'DELETE' });
    if (res.ok) {
      await onRefreshState();
      onToast(`Đã thu hồi tài khoản ${u.email}`);
    }
  }

  async function handleSaveDomain(e: React.FormEvent) {
    e.preventDefault();
    setSavingDomain(true);
    try {
      const res = await fetch('/api/domain', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ customDomain: customDomain.trim() || null }),
      });
      if (res.ok) {
        await onRefreshState();
        onToast('Đã lưu cấu hình tên miền riêng White-Label!');
      }
    } finally {
      setSavingDomain(false);
    }
  }

  const csvUrl = `/api/analytics/proof-of-play?days=${days}&format=csv${
    selectedVenueFilter !== 'all' ? `&venueId=${encodeURIComponent(selectedVenueFilter)}` : ''
  }`;

  return (
    <section className="space-y-6">
      {/* ================= 1. PROOF OF PLAY ANALYTICS ================= */}
      <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">
                Báo Cáo Lượt Phát Thực Tế (Proof of Play)
              </h2>
              <p className="text-xs text-zinc-400">
                Tổng hợp từ tín hiệu heartbeat thực tế của TV mỗi 60 giây · Dùng để đối soát hợp đồng hàng tháng.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[7, 30, 90].map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => setDays(d)}
                className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                  days === d
                    ? 'border-[#D4A853] bg-[#D4A853]/20 text-[#F5DFAC]'
                    : 'border-white/10 bg-[#090B0F] text-zinc-400 hover:text-white'
                }`}
              >
                {d} ngày
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadReport()}
              className="rounded-lg border border-white/12 bg-[#090B0F] p-1.5 text-zinc-400 hover:text-white"
              title="Làm mới báo cáo"
            >
              <RefreshCw className={`h-4 w-4 ${loadingReport ? 'animate-spin' : ''}`} />
            </button>
            <a
              href={csvUrl}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-3.5 py-1.5 text-xs font-bold text-black hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              Xuất Báo Cáo CSV
            </a>
          </div>
        </div>

        {/* Summary KPI Row */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">Tổng Giờ TV Online</p>
            <p className="mt-1 text-2xl font-bold text-white">
              {report?.totalOnlineHours ?? 0}{' '}
              <span className="text-xs font-normal text-zinc-400">giờ</span>
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">Giờ Phát Quảng Cáo</p>
            <p className="mt-1 text-2xl font-bold text-emerald-300">
              {report?.totalPlaybackHours ?? 0}{' '}
              <span className="text-xs font-normal text-zinc-400">giờ thực chiếu</span>
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">Giờ Ngủ Đen Bảo Vệ TV</p>
            <p className="mt-1 text-2xl font-bold text-indigo-300">
              {report?.totalBlackoutHours ?? 0}{' '}
              <span className="text-xs font-normal text-zinc-400">giờ tiết kiệm</span>
            </p>
          </div>
        </div>

        {/* Per-Screen & Per-Clip Tables */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
              Thời Lượng Theo Màn Hình TV
            </h3>
            {!report || report.screens.length === 0 ? (
              <p className="text-xs text-zinc-500">Chưa có dữ liệu màn hình trong giai đoạn này.</p>
            ) : (
              <div className="space-y-2">
                {report.screens.map((s) => (
                  <div
                    key={s.screenId}
                    className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#11151C] px-3 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-white">{s.screenName}</p>
                      <p className="text-[10px] text-zinc-400">{s.venueName}</p>
                    </div>
                    <div className="shrink-0 text-right font-mono">
                      <p className="font-bold text-emerald-300">{s.estimatedPlaybackHours}h chiếu</p>
                      <p className="text-[10px] text-zinc-500">
                        {s.totalHeartbeats} nhịp · {s.estimatedOnlineHours}h online
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
              Phân Bổ Thời Lượng Theo Video / Clip
            </h3>
            {!report || report.clips.length === 0 ? (
              <p className="text-xs text-zinc-500">
                Chưa có nhịp phát video nào được ghi nhận (TV đang ngủ đen hoặc chưa bật phát).
              </p>
            ) : (
              <div className="space-y-2.5">
                {report.clips.map((c) => (
                  <div key={c.title} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="truncate font-medium text-zinc-200">{c.title}</span>
                      <span className="ml-2 shrink-0 font-mono text-[11px] text-[#E8C77B]">
                        {c.activeMinutes} phút ({c.sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 overflow-hidden rounded-full bg-white/8">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#D4A853] to-emerald-400"
                        style={{ width: `${Math.max(4, c.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ================= 2. ADMIN ONLY: CLIENT PORTAL RBAC & CUSTOM DOMAIN ================= */}
      {isAdmin && (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Client Portal Users */}
          <div className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4 lg:col-span-7">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                <Users className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  Cổng Đăng Nhập Chủ Quán (Client Portal RBAC)
                </h3>
                <p className="text-xs text-zinc-400">
                  Mỗi chủ quán đăng nhập ở tab &ldquo;Cổng Chủ Quán&rdquo; chỉ thấy &amp; sửa được đúng TV của quán mình.
                </p>
              </div>
            </div>

            <form
              onSubmit={handleCreateUser}
              className="grid gap-2.5 rounded-xl border border-white/8 bg-[#090B0F] p-3.5 sm:grid-cols-2"
            >
              <input
                type="text"
                value={userName}
                onChange={(e) => setUserName(e.target.value)}
                placeholder="Tên chủ quán (VD: Chị Dung)"
                required
                className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <input
                type="email"
                value={userEmail}
                onChange={(e) => setUserEmail(e.target.value)}
                placeholder="Email đăng nhập (owner@quan.ca)"
                required
                className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <input
                type="password"
                value={userPassword}
                onChange={(e) => setUserPassword(e.target.value)}
                placeholder="Mật khẩu (ít nhất 6 ký tự)"
                minLength={6}
                required
                className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <select
                value={userVenueId}
                onChange={(e) => setUserVenueId(e.target.value)}
                required
                className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
              >
                {venues.map((v) => (
                  <option key={v.id} value={v.id}>
                    Gắn quán: {v.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                disabled={creatingUser}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4A853]/20 py-2 text-xs font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 hover:bg-[#D4A853]/30 disabled:opacity-50 sm:col-span-2"
              >
                <UserPlus className="h-3.5 w-3.5" />
                {creatingUser ? 'Đang tạo tài khoản...' : 'Cấp Tài Khoản Chủ Quán Mới'}
              </button>
            </form>

            {studioUsers.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
                Chưa cấp tài khoản chủ quán nào — hiện chỉ có TYM Admin toàn quyền.
              </p>
            ) : (
              <div className="space-y-2">
                {studioUsers.map((u) => {
                  const v = venues.find((x) => x.id === u.venueId);
                  return (
                    <div
                      key={u.id}
                      className="flex items-center justify-between gap-2 rounded-xl border border-white/8 bg-[#090B0F] px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white">
                          {u.displayName}{' '}
                          <span className="font-normal text-zinc-400">({u.email})</span>
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-[10px] text-emerald-300">
                          <ShieldCheck className="h-3 w-3" />
                          {u.role === 'admin' ? 'TYM Admin' : `Chủ quán · ${v?.name ?? 'Chưa gắn quán'}`}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteUser(u)}
                        title="Thu hồi tài khoản"
                        className="rounded-lg border border-white/10 p-1.5 text-zinc-500 hover:border-red-500/40 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* White-Label Custom Domain Setup */}
          <form
            onSubmit={handleSaveDomain}
            className="rounded-2xl border border-white/10 bg-[#11151C] p-5 space-y-4 lg:col-span-5 h-fit"
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/15 text-sky-300 ring-1 ring-sky-400/30">
                <Globe className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Tên Miền Riêng (White-Label)</h3>
                <p className="text-xs text-zinc-400">
                  Dùng tên miền riêng của TYM Production thay cho <code>.vercel.app</code>.
                </p>
              </div>
            </div>

            <input
              type="text"
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="screen.tymproduction.ca"
              className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
            />

            <ol className="space-y-1.5 rounded-xl border border-white/8 bg-[#090B0F] p-3 text-[11px] text-zinc-300">
              <li>
                <strong className="text-[#E8C77B]">1.</strong> Vào Vercel Project →{' '}
                <strong>Settings → Domains</strong> → thêm{' '}
                <code>{customDomain.trim() || 'screen.tymproduction.ca'}</code>.
              </li>
              <li>
                <strong className="text-[#E8C77B]">2.</strong> Tại DNS nhà cung cấp tên miền, trỏ bản ghi{' '}
                <code>CNAME</code> sang <code>cname.vercel-dns.com</code>.
              </li>
              <li>
                <strong className="text-[#E8C77B]">3.</strong> Sau khi HTTPS kích hoạt (~2 phút), link tải app sẽ gọn thành{' '}
                <code>{customDomain.trim() || 'screen.tymproduction.ca'}/apk</code>.
              </li>
            </ol>

            <button
              type="submit"
              disabled={savingDomain}
              className="w-full rounded-xl bg-[#D4A853] py-2.5 text-xs font-bold text-black hover:bg-[#E8C77B] disabled:opacity-50"
            >
              {savingDomain ? 'Đang lưu...' : 'Lưu Tên Miền White-Label'}
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
