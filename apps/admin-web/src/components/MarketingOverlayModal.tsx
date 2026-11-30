'use client';

import { useState } from 'react';
import { Megaphone, QrCode, Type, X, Zap, Sparkles, Loader2 } from 'lucide-react';
import type { FlashNoticeConfig, OverlayConfig, Screen } from '@/lib/types';
import { MiniTvPreview } from './MiniTvPreview';

interface Props {
  screen: Screen;
  onClose: () => void;
  onSave: (payload: {
    flashNotice: FlashNoticeConfig;
    overlayConfig: OverlayConfig;
  }) => Promise<void>;
}

const QUICK_PRESETS: {
  label: string;
  title: string;
  message: string;
  theme: 'gold' | 'urgent' | 'emerald';
  mode: 'banner' | 'fullscreen';
}[] = [
  {
    label: 'Hết món tạm thời',
    title: 'TẠM HẾT BÁNH MÌ ĐẶC BIỆT',
    message: 'Mẻ mới sẽ ra lò trong ít phút · Xin cảm ơn quý khách!',
    theme: 'urgent',
    mode: 'banner',
  },
  {
    label: 'Flash Sale -20%',
    title: 'FLASH SALE GIẢM 20% BÁNH CUỐI NGÀY',
    message: 'Áp dụng ngay tại quầy đến hết giờ mở cửa hôm nay!',
    theme: 'gold',
    mode: 'banner',
  },
  {
    label: 'Đóng cửa sớm',
    title: 'HÔM NAY QUÁN ĐÓNG CỬA SỚM LÚC 18:00',
    message: 'Cảm ơn quý khách đã ủng hộ · Hẹn gặp lại ngày mai!',
    theme: 'urgent',
    mode: 'fullscreen',
  },
];

export function MarketingOverlayModal({ screen, onClose, onSave }: Props) {
  const fn = screen.flashNotice;
  const ov = screen.overlayConfig;

  const [flashEnabled, setFlashEnabled] = useState(Boolean(fn?.enabled));
  const [flashTitle, setFlashTitle] = useState(fn?.title || '');
  const [flashMessage, setFlashMessage] = useState(fn?.message || '');
  const [flashTheme, setFlashTheme] = useState<'gold' | 'urgent' | 'emerald'>(fn?.theme || 'gold');
  const [flashMode, setFlashMode] = useState<'banner' | 'fullscreen'>(fn?.mode || 'banner');
  const [expireMinutes, setExpireMinutes] = useState<number>(0);

  const [qrEnabled, setQrEnabled] = useState(Boolean(ov?.qrEnabled));
  const [qrUrl, setQrUrl] = useState(ov?.qrUrl || 'https://www.patisseriedzung.ca/#menu');
  const [qrLabel, setQrLabel] = useState(ov?.qrLabel || 'Quét xem Menu & Đặt trước');
  const [qrPosition, setQrPosition] = useState<'bottom-right' | 'bottom-left' | 'top-right'>(
    ov?.qrPosition || 'bottom-right'
  );

  const [tickerEnabled, setTickerEnabled] = useState(Boolean(ov?.tickerEnabled));
  const [tickerText, setTickerText] = useState(
    ov?.tickerText || 'Nhận đặt tiệc & giao tận nơi · Free Wi-Fi tại quầy · TYM Screen'
  );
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
      setAiNote(data.plan.summary || 'AI đã điền sẵn nội dung song ngữ — bạn xem hình TV bên phải rồi bấm Lưu nhé!');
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

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur"
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={handleSubmit}
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-[#D4A853]/35 bg-[#11151C] p-5 shadow-2xl sm:p-6"
      >
        <div className="mb-5 flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <Megaphone className="h-4 w-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-white">
                Thông Báo Tức Thì, QR Code &amp; Chữ Chạy — {screen.name}
              </h3>
              <p className="text-xs text-zinc-400">
                Xem trước trực tiếp trên mô hình TV bên phải trước khi bấm đẩy lên quán.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid gap-5 lg:grid-cols-12">
          {/* Left 7 cols: Controls */}
          <div className="space-y-4 lg:col-span-7">
            {/* UNIFIED AI HELPER BAR */}
            <section className="rounded-2xl border border-[#D4A853]/35 bg-[#D4A853]/8 p-3.5 space-y-2.5">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[#E8C77B]" />
                <h4 className="text-xs font-bold text-[#F5DFAC]">
                  Nhờ AI viết hộ song ngữ Pháp–Việt (nhanh 3 giây)
                </h4>
              </div>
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
                  placeholder="VD: Chiều nay còn nhiều bánh bông lan, giảm 20% tới 20h..."
                  className="min-h-[40px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-400 outline-none focus:border-[#D4A853]"
                />
                <button
                  type="button"
                  disabled={aiLoading || !aiPrompt.trim()}
                  onClick={() => void handleAskAi()}
                  className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D4A853] px-3.5 py-2 text-xs font-bold text-black hover:bg-[#E8C77B] disabled:opacity-50"
                >
                  {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                  {aiLoading ? 'Đang viết...' : 'AI Viết Hộ'}
                </button>
              </div>
              {aiNote && <p className="text-xs text-emerald-300">{aiNote}</p>}
            </section>

            {/* SECTION A: INSTANT FLASH NOTICE / EMERGENCY OVERRIDE */}
            <section className="rounded-2xl border border-white/10 bg-[#090B0F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-200">
                1. Thông Báo Ghi Đè Tức Thì (Flash Notice)
              </h4>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={flashEnabled}
                onChange={(e) => setFlashEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#D4A853]"
              />
              <span className={flashEnabled ? 'text-emerald-300' : 'text-zinc-400'}>
                {flashEnabled ? 'ĐANG BẬT' : 'Đang tắt'}
              </span>
            </label>
          </div>

          <div className="flex flex-wrap gap-1.5">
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
                className="rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1 text-[11px] font-medium text-zinc-300 hover:border-[#D4A853]/50 hover:text-[#F5DFAC]"
              >
                + {p.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={flashTitle}
            onChange={(e) => setFlashTitle(e.target.value)}
            placeholder="Tiêu đề lớn trên TV (VD: FLASH SALE GIẢM 20% BÁNH CUỐI NGÀY)"
            className="w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs font-semibold text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
          />
          <input
            type="text"
            value={flashMessage}
            onChange={(e) => setFlashMessage(e.target.value)}
            placeholder="Nội dung phụ (VD: Áp dụng đến 20:00 hôm nay tại quầy)"
            className="w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
          />

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <select
              value={flashTheme}
              onChange={(e) => setFlashTheme(e.target.value as 'gold' | 'urgent' | 'emerald')}
              className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            >
              <option value="gold">Màu Vàng Gold (Khuyến mãi)</option>
              <option value="urgent">Màu Đỏ (Khẩn cấp / Hết món)</option>
              <option value="emerald">Màu Xanh (Thông báo mới)</option>
            </select>
            <select
              value={flashMode}
              onChange={(e) => setFlashMode(e.target.value as 'banner' | 'fullscreen')}
              className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            >
              <option value="banner">Kiểu Banner nổi phía trên</option>
              <option value="fullscreen">Kiểu Toàn màn hình (che video)</option>
            </select>
            <select
              value={expireMinutes}
              onChange={(e) => setExpireMinutes(Number(e.target.value))}
              className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
            >
              <option value={0}>Tự tắt: Không hẹn giờ</option>
              <option value={30}>Tự tắt sau 30 phút</option>
              <option value={60}>Tự tắt sau 1 tiếng</option>
              <option value={120}>Tự tắt sau 2 tiếng</option>
              <option value={240}>Tự tắt sau 4 tiếng</option>
            </select>
          </div>
        </section>

        {/* SECTION B: DYNAMIC CORNER QR CODE */}
        <section className="rounded-2xl border border-white/10 bg-[#090B0F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <QrCode className="h-4 w-4 text-[#D4A853]" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#F5DFAC]">
                2. Góc QR Code Động (Tạo trực tiếp Offline trên TV)
              </h4>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={qrEnabled}
                onChange={(e) => setQrEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#D4A853]"
              />
              <span className={qrEnabled ? 'text-emerald-300' : 'text-zinc-400'}>
                {qrEnabled ? 'ĐANG HIỆN' : 'Đang ẩn'}
              </span>
            </label>
          </div>

          <div className="space-y-2.5">
              <input
                type="url"
                value={qrUrl}
                onChange={(e) => setQrUrl(e.target.value)}
                placeholder="https://www.patisseriedzung.ca/#menu hoặc link Google Review"
                className="w-full rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  value={qrLabel}
                  onChange={(e) => setQrLabel(e.target.value)}
                  placeholder="Chú thích dưới QR"
                  className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
                <select
                  value={qrPosition}
                  onChange={(e) =>
                    setQrPosition(e.target.value as 'bottom-right' | 'bottom-left' | 'top-right')
                  }
                  className="rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                >
                  <option value="bottom-right">Góc dưới phải</option>
                  <option value="bottom-left">Góc dưới trái</option>
                  <option value="top-right">Góc trên phải</option>
                </select>
              </div>
          </div>
        </section>

        {/* SECTION C: SCROLLING BOTTOM TICKER */}
        <section className="rounded-2xl border border-white/10 bg-[#090B0F] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Type className="h-4 w-4 text-sky-400" />
              <h4 className="text-xs font-bold uppercase tracking-wider text-sky-200">
                3. Dòng Chữ Chạy Chân Màn Hình (Ticker)
              </h4>
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold">
              <input
                type="checkbox"
                checked={tickerEnabled}
                onChange={(e) => setTickerEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#D4A853]"
              />
              <span className={tickerEnabled ? 'text-emerald-300' : 'text-zinc-400'}>
                {tickerEnabled ? 'ĐANG CHẠY' : 'Đang tắt'}
              </span>
            </label>
          </div>
          <input
            type="text"
            value={tickerText}
            onChange={(e) => setTickerText(e.target.value)}
            placeholder="Nhập dòng chữ chạy ngang chân TV (Wi-Fi, số đặt tiệc, khuyến mãi...)"
            className="w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
          />
        </section>
          </div>

          {/* Right 5 cols: Sticky Live Mini-TV Preview */}
          <div className="flex flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#090B0F] p-5 lg:col-span-5">
            <MiniTvPreview
              screenName={screen.name}
              orientationDeg={screen.orientationDeg}
              backdropUrl={screen.lastScreenshotUrl}
              flashNotice={previewFlash}
              overlayConfig={previewOverlay}
            />
            <p className="mt-3 text-center text-xs text-zinc-400">
              TV thật sẽ tự đẩy QR lên cao hơn khi bật Ticker để không bao giờ bị che chữ.
            </p>
          </div>
        </div>

        <div className="mt-5 flex justify-end gap-2 border-t border-white/8 pt-4">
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
            className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-bold text-black shadow-lg shadow-[#D4A853]/15 hover:brightness-110 disabled:opacity-50"
          >
            {saving ? 'Đang đẩy lên TV...' : 'Lưu & Đẩy Lên TV Ngay'}
          </button>
        </div>
      </form>
    </div>
  );
}
