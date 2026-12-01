'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Globe,
  Inbox,
  Printer,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import type {
  AuditLogEntry,
  CommercialLead,
  ProofOfPlayReport,
  StudioUser,
  Venue,
} from '@/lib/types';
import type { StudioLocale } from '@/lib/i18n';
import { STUDIO_TIPS } from '@/lib/tooltips';
import { ConfirmModal, type ConfirmDialogState } from './ConfirmModal';

interface Props {
  isAdmin: boolean;
  locale?: StudioLocale;
  venues: Venue[];
  selectedVenueFilter: string;
  studioUsers: StudioUser[];
  initialCustomDomain: string | null;
  onRefreshState: () => Promise<void>;
  onToast: (msg: string) => void;
}

const REPORT_COPY = {
  vi: {
    title: 'Báo Cáo Lượt Phát & Hiệu Quả QR (Proof of Play + ROI)',
    subtitle: 'Tổng hợp giờ phát thực tế mỗi 60 giây & số lượt khách hàng quét mã QR trên TV.',
    daysUnit: 'ngày',
    exportCsv: 'Xuất CSV',
    printPdf: 'In / Lưu PDF',
    kpiOnline: 'Tổng Giờ TV Online',
    kpiPlayback: 'Giờ Phát Quảng Cáo',
    kpiSleep: 'Giờ Ngủ Tiết Kiệm',
    kpiQr: 'Lượt Khách Quét QR',
    hours: 'giờ',
    scans: 'lượt quét',
    perScreen: 'Thời Lượng & Lượt Quét Theo Màn Hình',
    perClip: 'Phân Bổ Thời Lượng Theo Video / Clip',
    auditTitle: 'Nhật Ký Hoạt Động (Audit Log)',
    auditSub: 'Ghi nhận ai vừa đổi video, bật khuyến mãi, đổi mật khẩu hay cập nhật gói cước.',
    auditEmpty: 'Chưa có thao tác nào được ghi nhận gần đây.',
    leadsTitle: 'Khách Đăng Ký Demo Từ Trang Chủ',
    leadsSub: 'Yêu cầu tư vấn lắp TV gửi trực tiếp từ Landing Page.',
    leadsEmpty: 'Chưa có khách đăng ký demo mới.',
  },
  fr: {
    title: 'Rapports de Diffusion & Scans QR (Proof of Play + ROI)',
    subtitle: 'Heures de diffusion réelles (heartbeat 60 s) et scans QR mesurés en salle.',
    daysUnit: 'jours',
    exportCsv: 'Exporter CSV',
    printPdf: 'Imprimer / PDF',
    kpiOnline: 'Heures TV En ligne',
    kpiPlayback: 'Heures de Diffusion',
    kpiSleep: 'Heures Veille Éco',
    kpiQr: 'Scans QR Clients',
    hours: 'h',
    scans: 'scans',
    perScreen: 'Performance & Scans QR par Écran',
    perClip: 'Temps de Diffusion par Vidéo / Clip',
    auditTitle: 'Journal d’Activité (Audit Log)',
    auditSub: 'Traçabilité des changements de playlists, promotions, mots de passe et forfaits.',
    auditEmpty: 'Aucune activité enregistrée récemment.',
    leadsTitle: 'Demandes de Démo (Page d’accueil)',
    leadsSub: 'Prospects ayant soumis le formulaire commercial.',
    leadsEmpty: 'Aucune demande de démo reçue pour le moment.',
  },
  en: {
    title: 'Proof of Play & QR ROI Analytics',
    subtitle: 'Verified 60-second playback telemetry and real customer QR scan counts.',
    daysUnit: 'days',
    exportCsv: 'Export CSV',
    printPdf: 'Print / PDF',
    kpiOnline: 'Total TV Online',
    kpiPlayback: 'Active Playback',
    kpiSleep: 'Power-Save Sleep',
    kpiQr: 'Customer QR Scans',
    hours: 'hrs',
    scans: 'scans',
    perScreen: 'Performance & QR Scans by Screen',
    perClip: 'Playback Share by Video / Clip',
    auditTitle: 'Activity Audit Log',
    auditSub: 'Tracks who changed playlists, promos, passwords, or billing status.',
    auditEmpty: 'No recent activity recorded yet.',
    leadsTitle: 'Incoming Commercial Demo Leads',
    leadsSub: 'Restaurant leads submitted from the public Landing Page.',
    leadsEmpty: 'No demo leads yet.',
  },
} as const;

export function AnalyticsAndAgencyTab({
  isAdmin,
  locale = 'vi',
  venues,
  selectedVenueFilter,
  studioUsers,
  initialCustomDomain,
  onRefreshState,
  onToast,
}: Props) {
  const copy = REPORT_COPY[locale];
  const tips = STUDIO_TIPS[locale];
  const [days, setDays] = useState<number>(30);
  const [report, setReport] = useState<ProofOfPlayReport | null>(null);
  const [loadingReport, setLoadingReport] = useState(true);
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>([]);
  const [leads, setLeads] = useState<CommercialLead[]>([]);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const [confirmBusy, setConfirmBusy] = useState(false);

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
      const auditQs = new URLSearchParams({ limit: '25' });
      if (selectedVenueFilter !== 'all') auditQs.set('venueId', selectedVenueFilter);

      const reqs: Promise<Response>[] = [
        fetch(`/api/analytics/proof-of-play?${qs.toString()}`, { cache: 'no-store' }),
        fetch(`/api/audit-logs?${auditQs.toString()}`, { cache: 'no-store' }),
      ];
      if (isAdmin) {
        reqs.push(fetch('/api/leads', { cache: 'no-store' }));
      }

      const [popRes, auditRes, leadsRes] = await Promise.all(reqs);
      if (popRes.ok) {
        setReport((await popRes.json()) as ProofOfPlayReport);
      }
      if (auditRes.ok) {
        const d = (await auditRes.json()) as { logs?: AuditLogEntry[] };
        setAuditLogs(d.logs ?? []);
      }
      if (leadsRes?.ok) {
        const d = (await leadsRes.json()) as { leads?: CommercialLead[] };
        setLeads(d.leads ?? []);
      }
    } finally {
      setLoadingReport(false);
    }
  }, [days, selectedVenueFilter, isAdmin]);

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
      await loadReport();
      onToast('Đã cấp tài khoản Cổng Khách Hàng (/studio) thành công!');
    } finally {
      setCreatingUser(false);
    }
  }

  function requestDeleteUser(u: StudioUser) {
    setConfirmDialog({
      title: `Thu hồi tài khoản "${u.displayName}"?`,
      message: `Tài khoản ${u.email} sẽ không thể đăng nhập vào Cổng Khách Hàng (/studio) được nữa.`,
      confirmLabel: 'Thu hồi & Xóa',
      destructive: true,
      onConfirm: async () => {
        const res = await fetch(`/api/users?id=${encodeURIComponent(u.id)}`, { method: 'DELETE' });
        if (res.ok) {
          await onRefreshState();
          await loadReport();
          onToast(`Đã thu hồi tài khoản ${u.email}`);
        }
      },
    });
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

  const qrMap = new Map((report?.qrScansByScreen ?? []).map((q) => [q.screenId, q.scans]));

  return (
    <section className="space-y-6">
      {/* ================= 1. PROOF OF PLAY + QR ROI ANALYTICS ================= */}
      <div className="space-y-5 rounded-2xl border border-white/10 bg-[#11151C] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <BarChart3 className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold text-white">{copy.title}</h2>
              <p className="text-xs text-zinc-400">{copy.subtitle}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 print:hidden">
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
                {d} {copy.daysUnit}
              </button>
            ))}
            <button
              type="button"
              onClick={() => void loadReport()}
              data-tip={tips.refreshBtn}
              aria-label={tips.refreshBtn}
              className="rounded-lg border border-white/12 bg-[#090B0F] p-1.5 text-zinc-400 hover:text-white"
            >
              <RefreshCw className={`h-4 w-4 ${loadingReport ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              data-tip={tips.analyticsPrint}
              className="inline-flex items-center gap-1.5 rounded-xl border border-white/15 bg-[#090B0F] px-3 py-1.5 text-xs font-semibold text-zinc-200 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
            >
              <Printer className="h-3.5 w-3.5" />
              {copy.printPdf}
            </button>
            <a
              href={csvUrl}
              data-tip={tips.analyticsCsv}
              className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-3.5 py-1.5 text-xs font-bold text-black hover:brightness-110"
            >
              <Download className="h-3.5 w-3.5" />
              {copy.exportCsv}
            </a>
          </div>
        </div>

        {/* 4-Card Summary KPI Row (including Live QR ROI Scans!) */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">{copy.kpiOnline}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-white">
              {report?.totalOnlineHours ?? 0}{' '}
              <span className="font-sans text-xs font-normal text-zinc-400">{copy.hours}</span>
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">{copy.kpiPlayback}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-emerald-300">
              {report?.totalPlaybackHours ?? 0}{' '}
              <span className="font-sans text-xs font-normal text-zinc-400">{copy.hours}</span>
            </p>
          </div>
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">{copy.kpiSleep}</p>
            <p className="mt-1 font-mono text-2xl font-bold text-indigo-300">
              {report?.totalBlackoutHours ?? 0}{' '}
              <span className="font-sans text-xs font-normal text-zinc-400">{copy.hours}</span>
            </p>
          </div>
          <div className="rounded-xl border border-[#D4A853]/30 bg-gradient-to-br from-[#D4A853]/12 to-[#090B0F] p-4">
            <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#F5DFAC]">
              <QrCode className="h-3.5 w-3.5 text-[#D4A853]" />
              {copy.kpiQr}
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-[#F5DFAC]">
              {report?.totalQrScans ?? 0}{' '}
              <span className="font-sans text-xs font-normal text-zinc-300">{copy.scans}</span>
            </p>
          </div>
        </div>

        {/* Per-Screen & Per-Clip Tables */}
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
              {copy.perScreen}
            </h3>
            {!report || report.screens.length === 0 ? (
              <p className="text-xs text-zinc-500">Chưa có dữ liệu màn hình trong giai đoạn này.</p>
            ) : (
              <div className="space-y-2">
                {report.screens.map((s) => {
                  const scans = qrMap.get(s.screenId) ?? 0;
                  return (
                    <div
                      key={s.screenId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#11151C] px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="truncate font-semibold text-white">{s.screenName}</p>
                        <p className="text-[10px] text-zinc-400">{s.venueName}</p>
                      </div>
                      <div className="shrink-0 text-right font-mono">
                        <p className="font-bold text-emerald-300">
                          {s.estimatedPlaybackHours}h ·{' '}
                          <span className="text-[#F5DFAC]">{scans} QR</span>
                        </p>
                        <p className="text-[10px] text-zinc-500">
                          {s.totalHeartbeats} ping · {s.estimatedOnlineHours}h online
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-white/8 bg-[#090B0F] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-zinc-400">
              {copy.perClip}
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
                        {c.activeMinutes}m ({c.sharePct}%)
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

      {/* ================= 2. ACTIVITY AUDIT LOG (ALL ROLES, SCOPED BY TENANT) ================= */}
      <div className="space-y-4 rounded-2xl border border-white/10 bg-[#11151C] p-5 print:hidden">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-500/15 text-indigo-300 ring-1 ring-indigo-400/30">
            <Activity className="h-4 w-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-white">{copy.auditTitle}</h3>
            <p className="text-xs text-zinc-400">{copy.auditSub}</p>
          </div>
        </div>

        {auditLogs.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
            {copy.auditEmpty}
          </p>
        ) : (
          <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
            {auditLogs.map((log) => (
              <div
                key={log.id}
                className="flex flex-col justify-between gap-1 rounded-xl border border-white/8 bg-[#090B0F] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center"
              >
                <div className="min-w-0">
                  <p className="font-semibold text-zinc-100">{log.summary}</p>
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    <span className="font-mono text-[#E8C77B]">{log.actorEmail}</span> ·{' '}
                    <span className="uppercase">{log.action}</span>
                  </p>
                </div>
                <span className="shrink-0 font-mono text-[10px] text-zinc-500">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================= 3. ADMIN ONLY: DEMO LEADS, CLIENT PORTAL & CUSTOM DOMAIN ================= */}
      {isAdmin && (
        <div className="space-y-6 print:hidden">
          {/* Commercial Demo Leads from Landing Page */}
          <div className="space-y-4 rounded-2xl border border-[#D4A853]/25 bg-[#11151C] p-5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
                  <Inbox className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{copy.leadsTitle}</h3>
                  <p className="text-xs text-zinc-400">{copy.leadsSub}</p>
                </div>
              </div>
              <span className="rounded-full bg-[#D4A853]/15 px-2.5 py-1 font-mono text-xs font-bold text-[#F5DFAC]">
                {leads.length}
              </span>
            </div>

            {leads.length === 0 ? (
              <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
                {copy.leadsEmpty}
              </p>
            ) : (
              <div className="grid gap-2.5 sm:grid-cols-2">
                {leads.map((lead) => (
                  <div
                    key={lead.id}
                    className="rounded-xl border border-white/8 bg-[#090B0F] p-3.5 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-white">{lead.businessName}</p>
                      <span className="rounded-md bg-[#D4A853]/20 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-[#F5DFAC]">
                        {lead.planInterest} · {lead.screenCount} TV
                      </span>
                    </div>
                    <p className="mt-1 text-zinc-300">
                      {lead.contactName} · <strong className="text-emerald-300">{lead.phoneOrEmail}</strong>
                    </p>
                    {lead.notes && <p className="mt-1 text-[11px] text-zinc-400">{lead.notes}</p>}
                    <p className="mt-1.5 font-mono text-[10px] text-zinc-500">
                      {new Date(lead.createdAt).toLocaleString()}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="grid gap-6 lg:grid-cols-12">
            {/* Client Portal Users */}
            <div className="space-y-4 rounded-2xl border border-white/10 bg-[#11151C] p-5 lg:col-span-7">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-300 ring-1 ring-emerald-500/30">
                  <Users className="h-4 w-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Cổng Đăng Nhập Khách Hàng (Client Portal RBAC)
                  </h3>
                  <p className="text-xs text-zinc-400">
                    Khách hàng đăng nhập tại <code>/studio</code> — tách biệt hoàn toàn với trang Admin <code>/admin</code>, chỉ thấy &amp; sửa đúng TV của cửa hàng mình.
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
                  placeholder="Tên chủ cửa hàng (VD: Chị Dung / Spa Kelly)"
                  required
                  className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <input
                  type="email"
                  value={userEmail}
                  onChange={(e) => setUserEmail(e.target.value)}
                  placeholder="Email đăng nhập (owner@store.ca)"
                  required
                  className="rounded-lg border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <input
                  type="password"
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  placeholder="Mật khẩu (ít nhất 8 ký tự)"
                  minLength={8}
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
                      Gắn cửa hàng: {v.name}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={creatingUser}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4A853]/20 py-2 text-xs font-bold text-[#F5DFAC] ring-1 ring-[#D4A853]/40 hover:bg-[#D4A853]/30 disabled:opacity-50 sm:col-span-2"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  {creatingUser ? 'Đang tạo tài khoản...' : 'Cấp Tài Khoản Khách Hàng Mới'}
                </button>
              </form>

              {studioUsers.length === 0 ? (
                <p className="rounded-xl border border-dashed border-white/10 py-6 text-center text-xs text-zinc-500">
                  Chưa cấp tài khoản khách hàng nào — hiện chỉ có TYM Admin toàn quyền.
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
                            {u.role === 'admin' ? 'TYM Admin' : `Khách hàng · ${v?.name ?? 'Chưa gắn cửa hàng'}`}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => requestDeleteUser(u)}
                          data-tip={tips.analyticsRevokeUser}
                          aria-label={tips.analyticsRevokeUser}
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
              className="h-fit space-y-4 rounded-2xl border border-white/10 bg-[#11151C] p-5 lg:col-span-5"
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
                  <strong className="text-[#E8C77B]">3.</strong> Sau khi HTTPS kích hoạt (~2 phút), trang bán hàng nằm ở{' '}
                  <code>{customDomain.trim() || 'screen.tymproduction.ca'}</code> và app ở <code>/studio</code>.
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
        </div>
      )}

      {confirmDialog && (
        <ConfirmModal
          dialog={confirmDialog}
          busy={confirmBusy}
          onCancel={() => setConfirmDialog(null)}
          onConfirm={async () => {
            setConfirmBusy(true);
            try {
              await confirmDialog.onConfirm();
              setConfirmDialog(null);
            } finally {
              setConfirmBusy(false);
            }
          }}
        />
      )}
    </section>
  );
}
