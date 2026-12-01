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
import type { StudioLocale } from '@/lib/i18n';
import { MiniTvPreview } from './MiniTvPreview';

interface Props {
  screen: Screen;
  locale?: StudioLocale;
  venueName?: string | null;
  venueLogoUrl?: string | null;
  backdropUrl?: string | null;
  backdropMediaType?: 'video' | 'image';
  onClose: () => void;
  onSave: (payload: {
    flashNotice: FlashNoticeConfig;
    overlayConfig: OverlayConfig;
  }) => Promise<void>;
}

type ModalTab = 'flash' | 'qr' | 'ticker';

interface QuickPreset {
  label: string;
  emoji: string;
  title: string;
  message: string;
  theme: 'gold' | 'urgent' | 'emerald';
  mode: 'banner' | 'fullscreen';
}

const MARKETING_COPY = {
  vi: {
    title: 'Khuyến Mãi, Thông Báo & Mã QR',
    subtitleSuffix: 'Xem trực tiếp trên hình TV trước khi phát',
    closeAria: 'Đóng',
    previewHint: 'TV tại cửa hàng sẽ hiện y hệt hình mô phỏng này sau khi bấm Lưu.',
    tabFlashShort: 'Thông báo',
    tabFlashFull: 'Khuyến mãi',
    tabQr: 'Mã QR',
    tabTicker: 'Chữ chạy',
    presetsTitle: 'Bấm 1 chạm chọn mẫu nhanh:',
    presets: [
      {
        emoji: '🔥',
        label: 'Giảm 20% hôm nay',
        title: 'GIẢM 20% ƯU ĐÃI HÔM NAY',
        message: 'Áp dụng trực tiếp tại quầy cho đến hết giờ mở cửa!',
        theme: 'gold',
        mode: 'banner',
      },
      {
        emoji: '🚫',
        label: 'Tạm hết suất / món',
        title: 'TẠM HẾT SUẤT / MÓN ĐẶC BIỆT HÔM NAY',
        message: 'Xin cảm ơn quý khách đã thông cảm · Vui lòng hỏi nhân viên tại quầy!',
        theme: 'urgent',
        mode: 'banner',
      },
      {
        emoji: '🌙',
        label: 'Đóng cửa sớm',
        title: 'HÔM NAY CỬA HÀNG ĐÓNG CỬA SỚM LÚC 18:00',
        message: 'Cảm ơn quý khách đã ủng hộ · Hẹn gặp lại ngày mai!',
        theme: 'urgent',
        mode: 'fullscreen',
      },
    ] as QuickPreset[],
    aiTitle: 'Hoặc gõ 1 câu tự nhiên — AI tự viết song ngữ Pháp–Việt:',
    aiPlaceholder: 'VD: Giảm 20% dịch vụ / sản phẩm từ 14h tới 19h...',
    aiWriting: 'Đang viết...',
    aiBtn: 'AI Viết Hộ',
    aiError: 'Không tạo được gợi ý AI.',
    aiConnError: 'Lỗi kết nối tới trợ lý AI.',
    aiSuccess: 'AI đã viết sẵn song ngữ — bạn xem trên hình TV rồi bấm Lưu nhé!',
    flashStatusLabel: 'Trạng thái bảng thông báo trên TV',
    flashOn: 'ĐANG HIỆN TRÊN TV',
    flashOff: 'Đang tắt',
    flashTitlePh: 'Dòng chữ lớn (VD: GIẢM 20% ƯU ĐÃI HÔM NAY)',
    flashMsgPh: 'Dòng giải thích ngắn (không bắt buộc)',
    themeGold: 'Màu Vàng (Sale)',
    themeUrgent: 'Màu Đỏ (Thông báo)',
    themeEmerald: 'Màu Xanh (Mới)',
    modeBanner: 'Dải nhỏ phía trên',
    modeFull: 'Lớn toàn màn hình',
    expNone: 'Tự tắt: Không hẹn',
    exp30: 'Tự tắt: 30 phút',
    exp60: 'Tự tắt: 1 tiếng',
    exp120: 'Tự tắt: 2 tiếng',
    exp240: 'Tự tắt: 4 tiếng',
    qrTitle: 'Hiện Mã QR Góc Màn Hình TV',
    qrDesc:
      'Khách giơ điện thoại quét để xem bảng giá, đặt lịch hẹn hoặc đánh giá Google 5★ — hệ thống tự đếm lượt quét!',
    qrOn: 'ĐANG HIỆN',
    qrOff: 'Đang ẩn',
    qrUrlLabel: 'Đường link khi khách quét mã QR',
    qrUrlPh: 'https://website-hoac-google-review-cua-tiem.ca',
    qrCtaLabel: 'Chữ mời khách dưới mã QR',
    qrCtaDefault: 'Quét xem ưu đãi & 5★',
    qrCtaPh: 'Bảng giá / Đặt lịch / Đánh giá 5★',
    qrPosLabel: 'Vị trí trên màn hình TV',
    qrPosBR: 'Góc dưới bên phải',
    qrPosBL: 'Góc dưới bên trái',
    qrPosTR: 'Góc trên bên phải',
    tickerTitle: 'Dòng Chữ Chạy Ngang Dưới Đáy TV',
    tickerDesc:
      'Rất hợp để hiện mật khẩu Wi-Fi miễn phí, số điện thoại đặt lịch hoặc lời chào khách.',
    tickerOn: 'ĐANG CHẠY',
    tickerOff: 'Đang tắt',
    tickerPh: 'VD: Chào mừng quý khách · Free Wi-Fi tại quầy · Nhận đặt lịch & thẻ quà tặng!',
    clearFlashBtn: 'Tắt nhanh thông báo',
    cancel: 'Hủy',
    saving: 'Đang đẩy lên TV...',
    saveBtn: 'Lưu & Phát Lên TV Ngay',
  },
  fr: {
    title: 'Promotions, Annonces & Code QR',
    subtitleSuffix: 'Aperçu en direct sur l’écran TV avant diffusion',
    closeAria: 'Fermer',
    previewHint: 'Votre TV sur place affichera exactement cet aperçu après enregistrement.',
    tabFlashShort: 'Promos',
    tabFlashFull: 'Promos / Flash',
    tabQr: 'Code QR',
    tabTicker: 'Bandeau',
    presetsTitle: 'Modèles rapides en 1 clic :',
    presets: [
      {
        emoji: '🔥',
        label: '-20 % aujourd’hui',
        title: 'RABAIS -20 % OFFRE DU JOUR',
        message: 'Valide directement au comptoir jusqu’à la fermeture !',
        theme: 'gold',
        mode: 'banner',
      },
      {
        emoji: '🚫',
        label: 'Complet / Épuisé',
        title: 'TEMPORAIREMENT COMPLET / ÉPUISÉ',
        message: 'Merci de votre patience · Informez-vous au comptoir !',
        theme: 'urgent',
        mode: 'banner',
      },
      {
        emoji: '🌙',
        label: 'Fermeture tôt',
        title: 'FERMETURE EXCEPTIONNELLE À 18 H',
        message: 'Merci pour votre visite · À demain dès l’ouverture !',
        theme: 'urgent',
        mode: 'fullscreen',
      },
    ] as QuickPreset[],
    aiTitle: 'Ou écrivez 1 phrase simple — l’IA rédige en FR/EN/VI :',
    aiPlaceholder: 'Ex. : Rabais 20 % sur nos soins / produits jusqu’à 19 h...',
    aiWriting: 'Rédaction...',
    aiBtn: 'Rédiger par IA',
    aiError: 'Impossible de générer le texte IA.',
    aiConnError: 'Erreur de connexion avec l’assistant IA.',
    aiSuccess: 'Texte prêt ! Vérifiez l’aperçu TV puis cliquez sur Enregistrer.',
    flashStatusLabel: 'Affichage du bandeau sur la TV',
    flashOn: 'ACTIF SUR LA TV',
    flashOff: 'Désactivé',
    flashTitlePh: 'Titre principal (ex. : RABAIS -20 % AUJOURD’HUI)',
    flashMsgPh: 'Sous-titre court (optionnel)',
    themeGold: 'Or (Promotion)',
    themeUrgent: 'Rouge (Avis)',
    themeEmerald: 'Vert (Nouveauté)',
    modeBanner: 'Bandeau en haut',
    modeFull: 'Plein écran',
    expNone: 'Fin auto : Aucune',
    exp30: 'Fin auto : 30 min',
    exp60: 'Fin auto : 1 heure',
    exp120: 'Fin auto : 2 heures',
    exp240: 'Fin auto : 4 heures',
    qrTitle: 'Code QR dans un coin de la TV',
    qrDesc:
      'Vos clients scannent pour voir vos tarifs, réserver ou laisser un avis Google 5★ — les scans sont comptés automatiquement !',
    qrOn: 'VISIBLE',
    qrOff: 'Masqué',
    qrUrlLabel: 'Lien ouvert lors du scan QR',
    qrUrlPh: 'https://votre-site-ou-avis-google.ca',
    qrCtaLabel: 'Texte sous le code QR',
    qrCtaDefault: 'Scanner Offres & 5★',
    qrCtaPh: 'Tarifs / Rendez-vous / Avis 5★',
    qrPosLabel: 'Position sur la TV',
    qrPosBR: 'Bas à droite',
    qrPosBL: 'Bas à gauche',
    qrPosTR: 'Haut à droite',
    tickerTitle: 'Texte défilant au bas de la TV',
    tickerDesc:
      'Idéal pour partager le Wi-Fi gratuit, le numéro de réservation ou un mot de bienvenue.',
    tickerOn: 'ACTIF',
    tickerOff: 'Désactivé',
    tickerPh: 'Ex. : Bienvenue · Wi-Fi gratuit au comptoir · Cartes-cadeaux disponibles !',
    clearFlashBtn: 'Retirer l’annonce',
    cancel: 'Annuler',
    saving: 'Envoi vers la TV...',
    saveBtn: 'Enregistrer & Diffuser',
  },
  en: {
    title: 'Promos, Alerts & QR Code',
    subtitleSuffix: 'Preview directly on your TV screen before pushing live',
    closeAria: 'Close',
    previewHint: 'Your in-store TV will display this exact layout once saved.',
    tabFlashShort: 'Promos',
    tabFlashFull: 'Promos & Alerts',
    tabQr: 'QR Code',
    tabTicker: 'Ticker',
    presetsTitle: '1-tap quick templates:',
    presets: [
      {
        emoji: '🔥',
        label: '20% Off Today',
        title: '20% OFF TODAY’S SPECIAL',
        message: 'Available at the counter until closing time today!',
        theme: 'gold',
        mode: 'banner',
      },
      {
        emoji: '🚫',
        label: 'Fully Booked / Sold Out',
        title: 'TEMPORARILY SOLD OUT / FULLY BOOKED',
        message: 'Thank you for understanding · Please check with our front desk!',
        theme: 'urgent',
        mode: 'banner',
      },
      {
        emoji: '🌙',
        label: 'Closing Early',
        title: 'CLOSING EARLY TODAY AT 6:00 PM',
        message: 'Thank you for visiting · See you tomorrow!',
        theme: 'urgent',
        mode: 'fullscreen',
      },
    ] as QuickPreset[],
    aiTitle: 'Or type 1 casual sentence — AI drafts bilingual copy:',
    aiPlaceholder: 'e.g. 20% off all services or items from 2 PM to 7 PM...',
    aiWriting: 'Drafting...',
    aiBtn: 'AI Draft',
    aiError: 'Could not generate AI suggestion.',
    aiConnError: 'Could not connect to AI assistant.',
    aiSuccess: 'AI draft ready — preview on the TV and tap Save!',
    flashStatusLabel: 'TV Notice Visibility',
    flashOn: 'LIVE ON TV',
    flashOff: 'Off',
    flashTitlePh: 'Main headline (e.g. 20% OFF TODAY’S SPECIAL)',
    flashMsgPh: 'Short subtitle (optional)',
    themeGold: 'Gold (Promo)',
    themeUrgent: 'Red (Alert)',
    themeEmerald: 'Green (New)',
    modeBanner: 'Top floating strip',
    modeFull: 'Full-screen card',
    expNone: 'Auto-hide: Never',
    exp30: 'Auto-hide: 30 min',
    exp60: 'Auto-hide: 1 hour',
    exp120: 'Auto-hide: 2 hours',
    exp240: 'Auto-hide: 4 hours',
    qrTitle: 'Corner Scannable QR Code',
    qrDesc:
      'Let customers scan for price lists, booking links, or 5★ Google Reviews — every scan is tracked automatically!',
    qrOn: 'VISIBLE',
    qrOff: 'Hidden',
    qrUrlLabel: 'Destination link when scanned',
    qrUrlPh: 'https://your-store-or-google-review.ca',
    qrCtaLabel: 'Short label under QR',
    qrCtaDefault: 'Scan Deals & 5★ Review',
    qrCtaPh: 'Book Now / Prices / 5★ Review',
    qrPosLabel: 'Corner position on TV',
    qrPosBR: 'Bottom right',
    qrPosBL: 'Bottom left',
    qrPosTR: 'Top right',
    tickerTitle: 'Bottom Scrolling Ticker Bar',
    tickerDesc:
      'Great for free shop Wi-Fi info, appointment number, gift cards, or a warm welcome.',
    tickerOn: 'RUNNING',
    tickerOff: 'Off',
    tickerPh: 'e.g. Welcome! Free Wi-Fi at front desk · Gift cards & bookings available!',
    clearFlashBtn: 'Clear Notice',
    cancel: 'Cancel',
    saving: 'Pushing to TV...',
    saveBtn: 'Save & Push to TV',
  },
} as const;

export function MarketingOverlayModal({
  screen,
  locale = 'vi',
  venueName,
  venueLogoUrl,
  backdropUrl,
  backdropMediaType = 'image',
  onClose,
  onSave,
}: Props) {
  const copy = MARKETING_COPY[locale];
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
  const [qrLabel, setQrLabel] = useState(ov?.qrLabel || copy.qrCtaDefault);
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
        setAiNote(data.error || copy.aiError);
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
      setAiNote(data.plan.summary || copy.aiSuccess);
    } catch {
      setAiNote(copy.aiConnError);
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
              <h3 className="text-base font-extrabold text-white">{copy.title}</h3>
              <p className="text-xs text-zinc-400">
                {screen.name} · {copy.subtitleSuffix}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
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
              venueName={venueName}
              venueLogoUrl={venueLogoUrl}
              locale={locale}
              backdropUrl={resolvedBackdrop}
              backdropMediaType={resolvedMediaType}
              flashNotice={previewFlash}
              overlayConfig={previewOverlay}
            />
            <p className="mt-2.5 text-center text-[11px] text-zinc-400">{copy.previewHint}</p>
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
                <span className="truncate sm:hidden">{copy.tabFlashShort}</span>
                <span className="hidden truncate sm:inline">{copy.tabFlashFull}</span>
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
                <span className="truncate">{copy.tabQr}</span>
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
                <span className="truncate">{copy.tabTicker}</span>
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
                  <p className="text-xs font-bold text-zinc-200">{copy.presetsTitle}</p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {copy.presets.map((p) => (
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
                    {copy.aiTitle}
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
                      placeholder={copy.aiPlaceholder}
                      className="min-h-[42px] min-w-0 flex-1 rounded-xl border border-white/12 bg-[#090B0F] px-3 py-2 text-xs text-white placeholder-zinc-400 outline-none focus:border-[#D4A853]"
                    />
                    <button
                      type="button"
                      disabled={aiLoading || !aiPrompt.trim()}
                      onClick={() => void handleAskAi()}
                      className="inline-flex min-h-[42px] shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#D4A853] px-4 py-2 text-xs font-bold text-black hover:bg-[#E8C77B] disabled:opacity-50"
                    >
                      {aiLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                      {aiLoading ? copy.aiWriting : copy.aiBtn}
                    </button>
                  </div>
                  {aiNote && <p className="text-xs text-emerald-300">{aiNote}</p>}
                </div>

                {/* Clean Status Switch + Text Inputs */}
                <div className="space-y-3 rounded-2xl border border-white/10 bg-[#090B0F] p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-white">{copy.flashStatusLabel}</span>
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
                      {flashEnabled ? copy.flashOn : copy.flashOff}
                    </button>
                  </div>

                  <input
                    type="text"
                    value={flashTitle}
                    onChange={(e) => {
                      setFlashTitle(e.target.value);
                      if (e.target.value.trim() && !flashEnabled) setFlashEnabled(true);
                    }}
                    placeholder={copy.flashTitlePh}
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs font-bold text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                  <input
                    type="text"
                    value={flashMessage}
                    onChange={(e) => setFlashMessage(e.target.value)}
                    placeholder={copy.flashMsgPh}
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <select
                      value={flashTheme}
                      onChange={(e) => setFlashTheme(e.target.value as 'gold' | 'urgent' | 'emerald')}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="gold">{copy.themeGold}</option>
                      <option value="urgent">{copy.themeUrgent}</option>
                      <option value="emerald">{copy.themeEmerald}</option>
                    </select>
                    <select
                      value={flashMode}
                      onChange={(e) => setFlashMode(e.target.value as 'banner' | 'fullscreen')}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="banner">{copy.modeBanner}</option>
                      <option value="fullscreen">{copy.modeFull}</option>
                    </select>
                    <select
                      value={expireMinutes}
                      onChange={(e) => setExpireMinutes(Number(e.target.value))}
                      className="min-h-[40px] rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value={0}>{copy.expNone}</option>
                      <option value={30}>{copy.exp30}</option>
                      <option value={60}>{copy.exp60}</option>
                      <option value={120}>{copy.exp120}</option>
                      <option value={240}>{copy.exp240}</option>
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
                    <h4 className="text-sm font-bold text-white">{copy.qrTitle}</h4>
                    <p className="text-xs text-zinc-400">{copy.qrDesc}</p>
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
                    {qrEnabled ? copy.qrOn : copy.qrOff}
                  </button>
                </div>

                <div>
                  <label className="mb-1 block text-xs font-semibold text-zinc-300">
                    {copy.qrUrlLabel}
                  </label>
                  <input
                    type="url"
                    value={qrUrl}
                    onChange={(e) => {
                      setQrUrl(e.target.value);
                      if (e.target.value.trim() && !qrEnabled) setQrEnabled(true);
                    }}
                    placeholder={copy.qrUrlPh}
                    className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      {copy.qrCtaLabel}
                    </label>
                    <input
                      type="text"
                      value={qrLabel}
                      onChange={(e) => setQrLabel(e.target.value)}
                      placeholder={copy.qrCtaPh}
                      className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3.5 py-2 text-xs text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-zinc-300">
                      {copy.qrPosLabel}
                    </label>
                    <select
                      value={qrPosition}
                      onChange={(e) =>
                        setQrPosition(e.target.value as 'bottom-right' | 'bottom-left' | 'top-right')
                      }
                      className="min-h-[42px] w-full rounded-xl border border-white/12 bg-[#11151C] px-3 py-2 text-xs text-white outline-none focus:border-[#D4A853]"
                    >
                      <option value="bottom-right">{copy.qrPosBR}</option>
                      <option value="bottom-left">{copy.qrPosBL}</option>
                      <option value="top-right">{copy.qrPosTR}</option>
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
                    <h4 className="text-sm font-bold text-white">{copy.tickerTitle}</h4>
                    <p className="text-xs text-zinc-400">{copy.tickerDesc}</p>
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
                    {tickerEnabled ? copy.tickerOn : copy.tickerOff}
                  </button>
                </div>

                <textarea
                  rows={3}
                  value={tickerText}
                  onChange={(e) => {
                    setTickerText(e.target.value);
                    if (e.target.value.trim() && !tickerEnabled) setTickerEnabled(true);
                  }}
                  placeholder={copy.tickerPh}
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
              {copy.clearFlashBtn}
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
              {copy.cancel}
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-2 text-xs font-extrabold text-black shadow-lg shadow-[#D4A853]/15 hover:brightness-110 disabled:opacity-50"
            >
              {saving ? copy.saving : copy.saveBtn}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
