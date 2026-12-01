'use client';

import { useState } from 'react';
import {
  Megaphone,
  QrCode,
  Type,
  X,
  Zap,
  Sparkles,
  Loader2,
  Power,
} from 'lucide-react';
import type { FlashNoticeConfig, OverlayConfig, Screen } from '@/lib/types';
import { MiniTvPreview } from './MiniTvPreview';

interface Props {
  screen: Screen;
  backdropUrl?: string | null;
  backdropMediaType?: 'video' | 'image';
  onClose: () => void;
  onSave: (payload: {
    flashNotice: FlashNoticeConfig;
    overlayConfig: OverlayConfig;
  }) => Promise<void>;
}

type ModalTab = 'flash' | 'qr' | 'ticker';

const QUICK_PRESETS: {
  label: string;
  emoji: string;
  title: string;
  message: string;
  theme: 'gold' | 'urgent' | 'emerald';
  mode: 'banner' | 'fullscreen';
}[] = [
  {
    emoji: '🚫',
    label: 'Hết món tạm thời',
    title: 'TẠM HẾT MÓN ĐẶC BIỆT',
    message: 'Bếp đang làm mẻ mới · Xin cảm ơn quý khách đã thông cảm!',
    theme: 'urgent',
    mode: 'banner',
  },
  {
    emoji: '🔥',
    label: 'Giảm 20% cuối ngày',
    title: 'GIẢM 20% GIỜ VÀNG HÔM NAY',
    message: 'Áp dụng trực tiếp tại quầy cho đến hết giờ mở cửa!',
    theme: 'gold',
    mode: 'banner',
  },
  {
    emoji: '🌙',
    label: 'Đóng cửa sớm',
    title: 'HÔM NAY QUÁN ĐÓNG CỬA SỚM LÚC 18:00',
    message: 'Cảm ơn quý khách đã ủng hộ · Hẹn gặp lại ngày mai!',
    theme: 'urgent',
    mode: 'fullscreen',
  },
];

export function MarketingOverlayModal({
  screen,
  backdropUrl,
  backdropMediaType = 'image',
  onClose,
  onSave,
}: Props) {
  const fn = screen.flashNotice;
  const ov = screen.overlayConfig;

  const [activeTab, setActiveTab] = useState<ModalTab>('flash');

  const [flashEnabled, setFlashEnabled] = useState(Boolean(fn?.enabled));
  const [flashTitle, setFlashTitle] = useState(fn?.title || '');
  const [flashMessage, setFlashMessage] = useState(fn?.message || '');
  const [flashTheme, setFlashTheme] = useState<'gold' | 'urgent' | 'emerald'>(fn?.theme || 'gold');
  const [flashMode, setFlashMode] = useState<'banner' | 'fullscreen'>(fn?.mode || 'banner');
  const [expireMinutes, setExpireMinutes] = useState<number>(0);

  const [qrEnabled, setQrEnabled] = useState(Boolean(ov?.qrEnabled));
  const [qrUrl, setQrUrl] = useState(ov?.qrUrl || '');
  const [qrLabel, setQrLabel] = useState(ov?.qrLabel || 'Quét xem Menu & Đánh giá 5★');
  const [qrPosition, setQrPosition] = useState<'bottom-right' | 'bottom-left' | 'top-right'>(
    ov?.qrPosition || 'bottom-right'
  );

  const [tickerEnabled, setTickerEnabled] = useState(Boolean(ov?.tickerEnabled));
  const [tickerText, setTickerText] = useState(ov?.tickerText || '');
  const [saving, setSaving] = useState(false);

  // Unified AI Copilot helper inside Promotions & QR modal
  const [aiPrompt, setAiPrompt] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiNote, setAiNote] = useState<string | null>(null);

  async function handleAskAi() {
    const clean = aiPrompt.trim();
    if (!clean) return;
    setAiLoading(true);
    setAiNote(null);
    try {
      const res = await fetch('/api/ai/copilot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ screenId: screen.id, prompt: clean }),
      });
      const data = (await res.json()) as {
        plan?: {
          summary?: string;
          flashNotice?: FlashNoticeConfig | null;
          overlayConfig?: OverlayConfig | null;
        };
        error?: string;
      };
      if (!res.ok || !data.plan) {
        setAiNote(data.error || 'Không tạo được gợi ý AI.');
        return;
      }
      if (data.plan.flashNotice) {
        const pfn = data.plan.flashNotice;
        setFlashEnabled(Boolean(pfn.enabled));
        setFlashTitle(pfn.title || '');
        setFlashMessage(pfn.message || '');
        setFlashTheme(pfn.theme || 'gold');
        setFlashMode(pfn.mode || 'banner');
      }
      if (data.plan.overlayConfig) {
        const pov = data.plan.overlayConfig;
        setQrEnabled(Boolean(pov.qrEnabled));
        if (pov.qrUrl) setQrUrl(pov.qrUrl);
        if (pov.qrLabel) setQrLabel(pov.qrLabel);
        if (pov.qrPosition) setQrPosition(pov.qrPosition);
        setTickerEnabled(Boolean(pov.tickerEnabled));
        if (pov.tickerText) setTickerText(pov.tickerText);
      }
      setAiNote(data.plan.summary || 'AI đã viết sẵn song ngữ — bạn xem trên hình TV rồi bấm Lưu nhé!');
    } catch {
      setAiNote('Lỗi kết nối tới trợ lý AI.');
    } finally {
      setAiLoading(false);
    }
  }

  const previewFlash: FlashNoticeConfig = {
    enabled: flashEnabled && Boolean(flashTitle.trim()),
    title: flashTitle.trim(),
    message: flashMessage.trim() || null,
    theme: flashTheme,
    mode: flashMode,
    expiresAt: null,
  };

  const previewOverlay: OverlayConfig = {
    qrEnabled: qrEnabled && Boolean(qrUrl.trim()),
    qrUrl: qrUrl.trim() || null,
    qrLabel: qrLabel.trim() || null,
    qrPosition,
    tickerEnabled: tickerEnabled && Boolean(tickerText.trim()),
    tickerText: tickerText.trim() || null,
  };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const expiresAt =
        flashEnabled && expireMinutes > 0
          ? new Date(Date.now() + expireMinutes * 60 * 1000).toISOString()
          : flashEnabled
            ? fn?.expiresAt ?? null
            : null;

      await onSave({
        flashNotice: {
          enabled: flashEnabled && Boolean(flashTitle.trim()),
          title: flashTitle.trim(),
          message: flashMessage.trim() || null,
          theme: flashTheme,
          mode: flashMode,
          expiresAt,
        },
        overlayConfig: {
          qrEnabled: qrEnabled && Boolean(qrUrl.trim()),
          qrUrl: qrUrl.trim() || null,
          qrLabel: qrLabel.trim() || null,
          qrPosition,
          tickerEnabled: tickerEnabled && Boolean(tickerText.trim()),
          tickerText: tickerText.trim() || null,
        },
      });
      onClose();
    } finally {
      setSaving(false);
    }
  }

  const resolvedBackdrop = screen.lastScreenshotUrl || backdropUrl || null;
  const resolvedMediaType = screen.lastScreenshotUrl ? 'image' : backdropMediaType;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur sm:p-4"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="max-h-[94vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-4 shadow-2xl sm:p-6"
      >
        <div className="mb-4 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <Megaphone className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-extrabold text-white">
                Khuyến Mãi, Hết Món &amp; Mã QR
              </h3>
              <p className="text-xs text-zinc-400">
                {screen.name} · Xem trực tiếp trên hình TV trước khi phát
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* LIVE TV PREVIEW — FIRST on Mobile so owner sees changes immediately! */}
          <div className="order-1 flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#090B0F] p-4 lg:order-2 lg:col-span-5">
            <MiniTvPreview
              screenName={screen.name}
              orientationDeg={screen.orientationDeg}
              backdropUrl={resolvedBackdrop}
              backdropMediaType={resolvedMediaType}
              flashNotice={previewFlash}
              overlayConfig={previewOverlay}
            />
            <p className="mt-2.5 text-center text-[11px] text-zinc-400">
              TV ngoài quán sẽ hiện y hệt hình mô phỏng này sau khi bấm Lưu.
            </p>
          </div>

          {/* 3-TAB FOCUSED CONTROLS (Zero overwhelm for non-tech owners!) */}
          <div className="order-2 space-y-4 lg:order-1 lg:col-span-7">
            {/* 3 Clean Pill Tabs */}
            <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
              <button
                type="button"
                onClick={() => setActiveTab('flash')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
                  activeTab === 'flash'
                    ? 'bg-[#D4A853] text-black shadow-sm'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate sm:hidden">Hết món</span>
                <span className="hidden truncate sm:inline">Hết món &amp; Sale</span>
                {flashEnabled && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      activeTab === 'flash' ? 'bg-black' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('qr')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
                  activeTab === 'qr'
                    ? 'bg-[#D4A853] text-black shadow-sm'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <QrCode className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Mã QR</span>
                {qrEnabled && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      activeTab === 'qr' ? 'bg-black' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('ticker')}
                className={`flex min-h-[42px] items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-bold transition ${
                  activeTab === 'ticker'
                    ? 'bg-[#D4A853] text-black shadow-sm'
                    : 'text-zinc-300 hover:text-white'
                }`}
              >
                <Type className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">Chữ chạy</span>
                {tickerEnabled && (
                  <span
                    className={`h-2 w-2 shrink-0 rounded-full ${
                      activeTab === 'ticker' ? 'bg-black' : 'bg-emerald-400'
                    }`}
                  />
                )}
              </button>
            </div>

            {/* TAB 1: FLASH NOTICE / PROMO + AI WRITER */}
            {activeTab === 'flash' && (
              <div className="space-y-3.5">
                {/* 3 Big 1-Tap Restaurant Presets */}
                <div className="space-y-2">
                  <p className="text-xs font-bold text-zinc-200">
                    Bấm 1 chạm chọn mẫu nhanh:
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {QUICK_PRESETS.map((p) => (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setFlashEnabled(true);
                          setFlashTitle(p.title);
                          setFlashMessage(p.message);
                          setFlashTheme(p.theme);
                          setFlashMode(p.mode);
                        }}
                        className="flex min-h-[44px] items-center gap-2 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-left text-xs font-bold text-zinc-100 transition hover:border-[#D4A853]/60 hover:bg-[#D4A853]/12"
                      >
                        <span className="text-base">{p.emoji}</span>
                        <span>{p.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Unified AI Bilingual Writer */}
                <div className="space-y-2 rounded-2xl border border-[#D4A853]/30 bg-[#D4A853]/8 p-3.5">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-[#F5DFAC]">
                    <Sparkles className="h-3.5 w-3.5 text-[#D4A853]" />
                    Hoặc gõ 1 câu tự nhiên — AI tự viết song ngữ Pháp–Việt:
                  </p>
                  <div className="flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={aiPrompt}
                      onChange={(e) => setAiPrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAskAi();
                        }
                      }}
                      placeholder="VD: Giảm 20% bánh ngọt từ 17h tới 20h..."
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-400 outline-none focus:border-[#D4A853]"
                    />
                    <button
                      type="button"
                      disabled={aiLoading || !aiPrompt.trim()}
                      onClick={() => void handleAskAi()}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-black hover:bg-[#E8C77B] disabled:opacity-50"
                    >
                      {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {aiLoading ? 'Đang viết...' : 'AI Viết Hộ'}
                    </button>
                  </div>
                  {aiNote && <p className="text-xs text-emerald-300">{aiNote}</p>}
                </div>

                {/* Clean Status Switch + Text Inputs */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-[#090B0F] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">
                      Trạng thái bảng thông báo trên TV
                    </span>
                    <button
                      type="button"
                      onClick={() => setFlashEnabled((v) => !v)}
                      className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                        flashEnabled
                          ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                          : 'border-white/15 bg-[#11151C] text-zinc-400'
                      }`}
                    >
                      <Power className="h-3.5 w-3.5" />
                      {flashEnabled ? 'ĐANG HIỆN TRÊN TV' : 'Đang tắt'}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={flashTitle}
                    onChange={(e) => {
                      setFlashTitle(e.target.value);
                      if (e.target.value.trim() && !flashEnabled) setFlashEnabled(true);
                    }}
                    placeholder="Dòng chữ lớn (VD: GIẢM 20% BÁNH CUỐI NGÀY)"
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs font-bold text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={flashMessage}
                    onChange={(e) => setFlashMessage(e.target.value)}
                    placeholder="Dòng giải thích ngắn (không bắt buộc)"
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={flashTheme}
                      onChange={(e) => setFlashTheme(e.target.value as 'gold' | 'urgent' | 'emerald')}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="gold">Màu Vàng (Sale)</option>
                      <option value="urgent">Màu Đỏ (Hết món)</option>
                      <option value="emerald">Màu Xanh (Món mới)</option>
                    </select>
                    <select
                      value={flashMode}
                      onChange={(e) => setFlashMode(e.target.value as 'banner' | 'fullscreen')}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="banner">Dải nhỏ phía trên</option>
                      <option value="fullscreen">Lớn toàn màn hình</option>
                    </select>
                    <select
                      value={expireMinutes}
                      onChange={(e) => setExpireMinutes(Number(e.target.value))}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value={0}>Tự tắt: Không hẹn</option>
                      <option value={30}>Tự tắt: 30 phút</option>
                      <option value={60}>Tự tắt: 1 tiếng</option>
                      <option value={120}>Tự tắt: 2 tiếng</option>
                      <option value={240}>Tự tắt: 4 tiếng</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 2: QR CODE */}
            {activeTab === 'qr' && (
              <div className="space-y-3.5 rounded-2xl border border-white/10 bg-[#090B0F] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">Hiện Mã QR Góc Màn Hình TV</h4>
                    <p className="text-xs text-zinc-400">
                      Khách giơ điện thoại quét để xem Menu, đặt Uber Eats hoặc đánh giá Google 5★ — hệ thống tự đếm lượt quét!
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQrEnabled((v) => !v)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      qrEnabled
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-[#11151C] text-zinc-400'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {qrEnabled ? 'ĐANG HIỆN' : 'Đang ẩn'}
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    Đường link khi khách quét mã QR
                  </label>
                  <input
                    type="url"
                    value={qrUrl}
                    onChange={(e) => {
                      setQrUrl(e.target.value);
                      if (e.target.value.trim() && !qrEnabled) setQrEnabled(true);
                    }}
                    placeholder="https://website-hoac-google-review-cua-quan.ca"
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Chữ mời khách dưới mã QR
                    </label>
                    <input
                      type="text"
                      value={qrLabel}
                      onChange={(e) => setQrLabel(e.target.value)}
                      placeholder="Quét xem Menu / Đánh giá 5★"
                      className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      Vị trí trên màn hình TV
                    </label>
                    <select
                      value={qrPosition}
                      onChange={(e) =>
                        setQrPosition(e.target.value as 'bottom-right' | 'bottom-left' | 'top-right')
                      }
                      className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="bottom-right">Góc dưới bên phải</option>
                      <option value="bottom-left">Góc dưới bên trái</option>
                      <option value="top-right">Góc trên bên phải</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* TAB 3: SCROLLING TICKER */}
            {activeTab === 'ticker' && (
              <div className="space-y-3.5 rounded-2xl border border-white/10 bg-[#090B0F] p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h4 className="text-sm font-bold text-white">Dòng Chữ Chạy Ngang Dưới Đáy TV</h4>
                    <p className="text-xs text-zinc-400">
                      Rất hợp để hiện mật khẩu Wi-Fi miễn phí, số điện thoại đặt tiệc hoặc lời chào khách.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setTickerEnabled((v) => !v)}
                    className={`inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition ${
                      tickerEnabled
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 bg-[#11151C] text-zinc-400'
                    }`}
                  >
                    <Power className="h-3.5 w-3.5" />
                    {tickerEnabled ? 'ĐANG CHẠY' : 'Đang tắt'}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={tickerText}
                  onChange={(e) => {
                    setTickerText(e.target.value);
                    if (e.target.value.trim() && !tickerEnabled) setTickerEnabled(true);
                  }}
                  placeholder="VD: Chào mừng quý khách · Free Wi-Fi tại quầy · Nhận đặt tiệc gia đình & công ty!"
                  className="w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2.5 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
              </div>
            )}
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-4">
          {flashEnabled ? (
            <button
              type="button"
              onClick={() => setFlashEnabled(false)}
              className="min-h-[42px] rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs font-bold text-red-200 hover:bg-red-500/20"
            >
              Tắt nhanh thông báo
            </button>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[42px] rounded-xl border border-white/12 px-4 py-2 text-xs font-semibold text-zinc-300 hover:bg-white/5"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-extrabold text-black shadow-lg shadow-[#D4A853]/15 hover:brightness-110 disabled:opacity-50"
            >
              {saving ? 'Đang đẩy lên TV...' : 'Lưu & Phát Lên TV Ngay'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
