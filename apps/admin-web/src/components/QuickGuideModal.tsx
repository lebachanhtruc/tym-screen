'use client';

import { useEffect, useState } from 'react';
import {
  BookOpen,
  X,
  ArrowRight,
  UploadCloud,
  Megaphone,
  Moon,
  Camera,
  Tv,
  Store,
  Bell,
  Building2,
  ShieldCheck,
  Play,
  Pause,
  CheckCircle2,
  Smartphone,
} from 'lucide-react';
import type { StudioLocale } from '@/lib/i18n';

interface Props {
  isAdmin: boolean;
  locale?: StudioLocale;
  onClose: () => void;
  onAction: (action: 'publish' | 'notice' | 'hours' | 'pair' | 'venues' | 'alerts' | 'analytics') => void;
}

const GUIDE_TEXT = {
  vi: {
    title: 'Hướng Dẫn Sử Dụng Nhanh (3 Phút)',
    subtitleClient:
      'Chỉ vài thao tác đơn giản ngay trên điện thoại để tự điều khiển màn hình TV cửa hàng — không cần rành kỹ thuật.',
    subtitleAdmin:
      'Chọn góc nhìn Khách Hàng hoặc Quy trình Admin TYM để đào tạo và triển khai cửa hàng mới.',
    ownerTab: 'Hướng dẫn Khách Hàng',
    adminTab: 'Quy trình Admin TYM',
    doneBtn: 'Đã hiểu, bắt đầu sử dụng',
    closeAria: 'Đóng',
    demoBadge: 'Mô phỏng trực quan 30 giây',
    demoPause: 'Tạm dừng',
    demoPlay: 'Chạy tiếp',
    demoFrames: [
      {
        pill: '1 · Chọn ảnh/video',
        headline: 'Chạm 1: Chọn ảnh hoặc video ngay trên điện thoại',
        sub: 'Không cần dây cáp hay máy tính — chọn thẳng bảng giá, dịch vụ hay sản phẩm từ iPhone/Android.',
        overlayBadge: '📱 Đang đẩy Video_Quang_Cao_4K.mp4 lên TV...',
        flashTitle: null,
        flashSub: null,
        offlineBadge: null,
      },
      {
        pill: '2 · Bật Khuyến mãi',
        headline: 'Chạm 2: Bật bảng Giảm giá hoặc Thông báo trong 10 giây',
        sub: 'Bảng chữ sang trọng hiện nổi ngay trên màn hình TV, tự động tắt theo giờ bạn chọn.',
        overlayBadge: null,
        flashTitle: '🔥 GIẢM 20% ƯU ĐÃI HÔM NAY',
        flashSub: 'Áp dụng trực tiếp tại quầy đến 20:00!',
        offlineBadge: null,
      },
      {
        pill: '3 · TV chạy 24/7',
        headline: 'Chạm 3: TV tự lưu & phát mượt kể cả khi rớt Wi-Fi',
        sub: 'Tự bật sáng giờ mở cửa, tự tối ngủ ban đêm — bạn yên tâm phục vụ khách không phải canh TV.',
        overlayBadge: null,
        flashTitle: null,
        flashSub: null,
        offlineBadge: '✓ Đã lưu trong TV · Phát 100% Offline',
      },
    ],
    ownerSteps: [
      {
        title: '1. Muốn đăng video, bảng giá hoặc poster mới lên TV?',
        desc: 'Bấm nút "Đưa Video lên TV" ngay đầu trang → chọn file từ điện thoại/máy tính → bấm Đưa Lên TV Ngay. TV sẽ tự tải về bộ nhớ trong và chạy mượt ngay cả khi rớt Wi-Fi.',
        cta: 'Thử đưa Video lên TV',
        action: 'publish' as const,
      },
      {
        title: '2. Muốn bật khuyến mãi, thông báo hết suất/món hoặc đóng cửa sớm?',
        desc: 'Bấm "Khuyến mãi & Thông báo" → chọn mẫu 1 chạm hoặc gõ 1 câu tự nhiên, trợ lý AI sẽ tự viết câu song ngữ Pháp–Việt và cho bạn xem trước mặt TV.',
        cta: 'Mở bảng Khuyến mãi & AI',
        action: 'notice' as const,
      },
      {
        title: '3. Hẹn giờ tự tắt màn hình buổi tối & đổi nội dung theo khung giờ',
        desc: 'Bấm "Giờ mở & tắt TV" để TV tự tối màn hình tiết kiệm điện sau giờ đóng cửa, hoặc vào mục "Lịch Giờ" để tự động đổi nội dung sáng – chiều – cuối tuần.',
        cta: 'Chỉnh giờ mở / tắt TV',
        action: 'hours' as const,
      },
      {
        title: '4. Kiểm tra xem TV tại cửa hàng có đang chiếu đúng không',
        desc: 'Ở thẻ TV của bạn, bấm "Chụp ảnh TV" để nhận ảnh chụp thật ngay tại tiệm (mất khoảng 10–60 giây) hoặc bấm "Xem thử TV" để xem trước bộ nội dung.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Bước 1 · Tạo Cửa Hàng mới, gắn Logo & cấp tài khoản Khách Hàng',
        desc: 'Vào mục "Cửa Hàng" để thêm khách hàng (nhà hàng, tiệm nail, spa, shop…), tải logo và chọn gói thuê bao. Sau đó vào "Báo Cáo & Agency" cấp tài khoản đăng nhập tại /studio.',
        cta: 'Mở danh sách Cửa Hàng',
        action: 'venues' as const,
      },
      {
        title: 'Bước 2 · Cài App & Ghép TV tại cửa hàng (30 giây)',
        desc: 'Trên TV TCL / Fire TV, tải app từ link ngắn /apk → mở app lấy mã ghép 6 ký tự trên màn hình → bấm "+ Ghép TV Mới" nhập mã đó vào là xong.',
        cta: 'Ghép TV Mới ngay',
        action: 'pair' as const,
      },
      {
        title: 'Bước 3 · Đưa Video đầu tiên & chỉnh góc xoay TV',
        desc: 'Bấm "Đưa Video lên TV" để tải clip đầu tiên cho khách. Nếu TV treo dọc, mở mục "Cài đặt kỹ thuật" dưới thẻ TV và chọn góc xoay 90° hoặc 270°.',
        cta: 'Đưa Video lên TV',
        action: 'publish' as const,
      },
      {
        title: 'Bước 4 · Bật Cảnh báo Telegram chống TV rớt mạng',
        desc: 'Bấm biểu tượng chuông 🔔 trên thanh công cụ để nhập Telegram Bot. Nếu TV khách hàng mất mạng trong giờ mở cửa, điện thoại bạn sẽ nhận tin nhắn ngay.',
        cta: 'Cấu hình cảnh báo ngay',
        action: 'alerts' as const,
      },
    ],
  },
  fr: {
    title: 'Guide de démarrage rapide (3 min)',
    subtitleClient:
      'Quelques gestes simples depuis votre cellulaire pour piloter vos écrans TV — aucune connaissance technique requise.',
    subtitleAdmin:
      'Basculez entre le Guide Client et le Guide Admin TYM pour former et installer vos nouveaux commerces.',
    ownerTab: 'Guide Client',
    adminTab: 'Guide Admin TYM',
    doneBtn: 'Compris, commencer',
    closeAria: 'Fermer',
    demoBadge: 'Aperçu animé · 3 clics',
    demoPause: 'Pause',
    demoPlay: 'Lecture',
    demoFrames: [
      {
        pill: '1 · Choisir média',
        headline: 'Clic 1 : Choisissez une photo ou vidéo depuis votre cellulaire',
        sub: 'Sans câble ni ordinateur — directement depuis votre iPhone ou Android.',
        overlayBadge: '📱 Envoi de Promo_4K.mp4 vers la TV...',
        flashTitle: null,
        flashSub: null,
        offlineBadge: null,
      },
      {
        pill: '2 · Promo / Annonce',
        headline: 'Clic 2 : Affichez un rabais ou avis rapide en 10 secondes',
        sub: 'Un bandeau élégant s’affiche sur l’écran et s’efface automatiquement.',
        overlayBadge: null,
        flashTitle: '🔥 RABAIS -20 % AUJOURD’HUI',
        flashSub: 'Valide directement au comptoir jusqu’à 20 h !',
        offlineBadge: null,
      },
      {
        pill: '3 · Diffusion 24/7',
        headline: 'Clic 3 : Lecture 100 % hors-ligne même sans Wi-Fi',
        sub: 'Allumage automatique à l’ouverture et veille nocturne automatique.',
        overlayBadge: null,
        flashTitle: null,
        flashSub: null,
        offlineBadge: '✓ Enregistré sur la TV · Lecture 100 % Hors-Ligne',
      },
    ],
    ownerSteps: [
      {
        title: '1. Publier une nouvelle vidéo, grille tarifaire ou affiche sur la TV',
        desc: 'Cliquez sur « Publier sur la TV » en haut → choisissez le fichier depuis votre cellulaire ou ordinateur → cliquez Publier maintenant. La TV diffuse hors-ligne même sans Wi-Fi.',
        cta: 'Publier sur la TV',
        action: 'publish' as const,
      },
      {
        title: '2. Promotion du jour, complet ou fermeture exceptionnelle ?',
        desc: 'Ouvrez « Promos & Annonces » → utilisez un modèle 1 clic ou écrivez 1 phrase : l’IA rédige l’annonce bilingue avec aperçu TV en direct.',
        cta: 'Ouvrir Promos & IA',
        action: 'notice' as const,
      },
      {
        title: '3. Programmer les heures d’ouverture et la veille nocturne',
        desc: 'Configurez vos heures d’ouverture une seule fois pour économiser l’énergie la nuit, ou utilisez « Horaires » pour alterner vos visuels selon le moment.',
        cta: 'Régler les heures',
        action: 'hours' as const,
      },
      {
        title: '4. Vérifier ce que votre TV affiche réellement sur place',
        desc: 'Sur la carte de votre TV, cliquez sur « Capturer TV » pour recevoir une photo en direct (10–60 s) ou « Aperçu TV » pour simuler la boucle.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Étape 1 · Créer un commerce, logo & accès Client (/studio)',
        desc: 'Ajoutez l’établissement dans « Commerces » (salon, boutique, café, resto…) avec son logo et forfait, puis créez son accès dans « Rapports & Agence ».',
        cta: 'Ouvrir Commerces',
        action: 'venues' as const,
      },
      {
        title: 'Étape 2 · Installer l’app et jumeler la TV (30 s)',
        desc: 'Téléchargez l’APK sur /apk depuis la TV TCL/Fire TV → relevez le code 6 caractères → cliquez sur « Jumeler une TV ».',
        cta: 'Jumeler une TV',
        action: 'pair' as const,
      },
      {
        title: 'Étape 3 · Envoyer la 1re vidéo & régler la rotation',
        desc: 'Utilisez « Publier sur la TV » pour diffuser la première vidéo. Pour un écran vertical, choisissez 90° ou 270° dans « Réglages techniques ».',
        cta: 'Publier sur la TV',
        action: 'publish' as const,
      },
      {
        title: 'Étape 4 · Activer les alertes Telegram anti-panne',
        desc: 'Cliquez sur la cloche 🔔 pour lier votre bot Telegram et être alerté si un écran perd le réseau durant les heures d’ouverture.',
        cta: 'Configurer alertes',
        action: 'alerts' as const,
      },
    ],
  },
  en: {
    title: '3-Minute Quick Start Guide',
    subtitleClient:
      'Control your storefront TV right from your phone in just a few taps — zero tech skills required.',
    subtitleAdmin:
      'Switch between the Client Guide and TYM Admin SOP when training or onboarding new locations.',
    ownerTab: 'Client Guide',
    adminTab: 'TYM Admin SOP',
    doneBtn: 'Got it, let’s start',
    closeAria: 'Close',
    demoBadge: '30-sec Interactive Demo',
    demoPause: 'Pause',
    demoPlay: 'Play',
    demoFrames: [
      {
        pill: '1 · Pick File',
        headline: 'Tap 1: Pick a promo photo or video straight from your phone',
        sub: 'No cables or laptop needed — upload directly from iPhone or Android.',
        overlayBadge: '📱 Pushing Store_Promo_4K.mp4 to TV...',
        flashTitle: null,
        flashSub: null,
        offlineBadge: null,
      },
      {
        pill: '2 · Flash Promo',
        headline: 'Tap 2: Flash a 20% Off or Notice banner in 10 seconds',
        sub: 'Floats cleanly over your live display and auto-hides when your promo ends.',
        overlayBadge: null,
        flashTitle: '🔥 20% OFF TODAY’S SPECIAL',
        flashSub: 'Valid at the front desk until 8:00 PM today!',
        offlineBadge: null,
      },
      {
        pill: '3 · Runs 24/7',
        headline: 'Tap 3: Cached locally — plays smoothly even without Wi-Fi',
        sub: 'Auto-wakes at opening and sleeps overnight to protect your storefront TV.',
        overlayBadge: null,
        flashTitle: null,
        flashSub: null,
        offlineBadge: '✓ Cached on TV · 100% Offline Playback',
      },
    ],
    ownerSteps: [
      {
        title: '1. Push a new video, price list, or poster to your TV',
        desc: 'Tap “Push Video to TV” at the top → select a file from your phone or laptop → tap Publish Now. Your TV caches it locally and keeps playing even without Wi-Fi.',
        cta: 'Try Push Video to TV',
        action: 'publish' as const,
      },
      {
        title: '2. Running a flash promo, fully booked, or closing early?',
        desc: 'Tap “Promos & Alerts” → pick a 1-tap preset or type one casual sentence, and AI drafts bilingual copy with a live TV preview.',
        cta: 'Open Promos & AI',
        action: 'notice' as const,
      },
      {
        title: '3. Auto-sleep at closing & schedule time-based loops',
        desc: 'Set Opening & Sleep Hours once so your TV rests overnight, or use “Hours” to swap visuals by time of day or weekend.',
        cta: 'Edit Opening Hours',
        action: 'hours' as const,
      },
      {
        title: '4. Verify what’s live on your in-store TV',
        desc: 'Tap “Snap TV” on your screen card to get a live capture (10–60s) or “Preview TV” to inspect the active loop.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Step 1 · Create Location, Logo & Client Login (/studio)',
        desc: 'Add the store (salon, spa, boutique, restaurant…), upload its logo and monthly plan in “Locations”, then issue a Client Portal login inside “Reports & Agency”.',
        cta: 'Open Locations',
        action: 'venues' as const,
      },
      {
        title: 'Step 2 · Install App & Pair Storefront TV (30s)',
        desc: 'Download the APK from /apk on the TCL / Fire TV → read the 6-character pairing code → tap “Pair New TV”.',
        cta: 'Pair New TV',
        action: 'pair' as const,
      },
      {
        title: 'Step 3 · Push First Video & Set Orientation',
        desc: 'Use “Push Video to TV” for the first reel. For vertical storefront screens, open “Technical Settings” and pick 90° or 270°.',
        cta: 'Push Video to TV',
        action: 'publish' as const,
      },
      {
        title: 'Step 4 · Enable Telegram Offline Alerts',
        desc: 'Click the bell icon 🔔 to configure your Telegram Bot so you get alerted immediately if a shop TV disconnects during open hours.',
        cta: 'Configure Alerts',
        action: 'alerts' as const,
      },
    ],
  },
} as const;

const OWNER_ICONS = [
  <UploadCloud key="u" className="h-5 w-5 text-[#D4A853]" />,
  <Megaphone key="m" className="h-5 w-5 text-amber-300" />,
  <Moon key="n" className="h-5 w-5 text-indigo-300" />,
  <Camera key="c" className="h-5 w-5 text-emerald-300" />,
];

const ADMIN_ICONS = [
  <Store key="s" className="h-5 w-5 text-[#D4A853]" />,
  <Tv key="t" className="h-5 w-5 text-emerald-300" />,
  <UploadCloud key="u" className="h-5 w-5 text-sky-300" />,
  <Bell key="b" className="h-5 w-5 text-amber-300" />,
];

export function QuickGuideModal({ isAdmin, locale = 'vi', onClose, onAction }: Props) {
  const [roleView, setRoleView] = useState<'owner' | 'admin'>(isAdmin ? 'admin' : 'owner');
  const [demoStep, setDemoStep] = useState(0);
  const [demoPlaying, setDemoPlaying] = useState(true);

  // Strict security & UX isolation: non-admin clients can NEVER view Admin SOPs
  const activeView: 'owner' | 'admin' = isAdmin ? roleView : 'owner';

  const text = GUIDE_TEXT[locale];
  const steps = activeView === 'owner' ? text.ownerSteps : text.adminSteps;
  const icons = activeView === 'owner' ? OWNER_ICONS : ADMIN_ICONS;
  const activeFrame = text.demoFrames[demoStep];

  useEffect(() => {
    if (!demoPlaying || activeView !== 'owner') return;
    const id = window.setInterval(() => {
      setDemoStep((prev) => (prev + 1) % 3);
    }, 3600);
    return () => window.clearInterval(id);
  }, [demoPlaying, activeView]);

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 backdrop-blur-sm sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl space-y-5 overflow-y-auto rounded-2xl border border-[#D4A853]/40 bg-[#11151C] p-4 shadow-2xl sm:p-6"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">{text.title}</h2>
              <p className="text-xs text-zinc-400">
                {isAdmin ? text.subtitleAdmin : text.subtitleClient}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={text.closeAria}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Role Switcher — Strictly visible ONLY to TYM Admin */}
        {isAdmin && (
          <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
            <button
              type="button"
              onClick={() => setRoleView('owner')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-2 text-xs font-bold transition ${
                activeView === 'owner'
                  ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Building2 className="h-4 w-4 shrink-0" />
              <span className="truncate">{text.ownerTab}</span>
            </button>
            <button
              type="button"
              onClick={() => setRoleView('admin')}
              className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg px-2 text-xs font-bold transition ${
                activeView === 'admin'
                  ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                  : 'text-zinc-400 hover:text-white'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0" />
              <span className="truncate">{text.adminTab}</span>
            </button>
          </div>
        )}

        {/* Interactive Animated 30-Second Visual Walkthrough (Client View) */}
        {activeView === 'owner' && (
          <div className="space-y-3 rounded-2xl border border-[#D4A853]/30 bg-[#090B0F] p-3.5 sm:p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#F5DFAC]">
                <Smartphone className="h-3.5 w-3.5 text-[#D4A853]" />
                {text.demoBadge}
              </span>
              <button
                type="button"
                onClick={() => setDemoPlaying((v) => !v)}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-[#11151C] px-2.5 py-1 text-[11px] font-semibold text-zinc-300 hover:border-[#D4A853]/40 hover:text-white"
              >
                {demoPlaying ? <Pause className="h-3 w-3" /> : <Play className="h-3 w-3" />}
                {demoPlaying ? text.demoPause : text.demoPlay}
              </button>
            </div>

            <div className="grid items-center gap-3.5 sm:grid-cols-12">
              {/* Glowing Simulated TV showing real Display + live step transitions */}
              <div className="tym-tv-stage relative aspect-video overflow-hidden rounded-xl border-[4px] border-zinc-800 bg-black shadow-xl ring-1 ring-white/15 sm:col-span-6">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/showcase-menu-16x9.jpg"
                  alt="TV Display Walkthrough"
                  className="h-full w-full object-cover opacity-90"
                />

                {activeFrame.overlayBadge && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/55 p-3 backdrop-blur-[1px]">
                    <span className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4A853]/70 bg-[#14110B]/95 px-3 py-2 text-[11px] font-extrabold text-[#F5DFAC] shadow-xl">
                      <UploadCloud className="h-3.5 w-3.5 shrink-0 animate-bounce text-[#D4A853]" />
                      {activeFrame.overlayBadge}
                    </span>
                  </div>
                )}

                {activeFrame.flashTitle && (
                  <div className="absolute inset-x-2.5 top-2.5 rounded-xl border border-[#D4A853]/85 bg-[#14110B]/95 px-2.5 py-2 text-center shadow-2xl">
                    <p className="text-[10px] font-extrabold uppercase tracking-wide text-[#F5DFAC]">
                      {activeFrame.flashTitle}
                    </p>
                    {activeFrame.flashSub && (
                      <p className="mt-0.5 text-[9px] text-white">{activeFrame.flashSub}</p>
                    )}
                  </div>
                )}

                {activeFrame.offlineBadge && (
                  <div className="absolute inset-x-2.5 bottom-2.5 flex justify-center">
                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-400/60 bg-emerald-950/95 px-3 py-1 text-[10px] font-extrabold text-white shadow-xl">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      {activeFrame.offlineBadge}
                    </span>
                  </div>
                )}
              </div>

              {/* Step Description & Interactive Step Pills */}
              <div className="space-y-2.5 sm:col-span-6">
                <div className="flex flex-wrap gap-1.5">
                  {text.demoFrames.map((f, i) => (
                    <button
                      key={f.pill}
                      type="button"
                      onClick={() => {
                        setDemoStep(i);
                        setDemoPlaying(false);
                      }}
                      className={`rounded-lg px-2 py-1 text-[11px] font-bold transition ${
                        demoStep === i
                          ? 'bg-[#D4A853] text-black shadow-sm'
                          : 'border border-white/10 bg-[#11151C] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {f.pill}
                    </button>
                  ))}
                </div>
                <p className="text-xs font-extrabold leading-snug text-white sm:text-sm">
                  {activeFrame.headline}
                </p>
                <p className="text-xs leading-relaxed text-zinc-400">{activeFrame.sub}</p>
              </div>
            </div>
          </div>
        )}

        {/* Steps */}
        <div className="space-y-3">
          {steps.map((item, idx) => (
            <div
              key={idx}
              className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#090B0F] p-4 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/5">
                  {icons[idx]}
                </div>
                <div>
                  <h3 className="text-sm font-bold text-white">{item.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
                </div>
              </div>
              {item.cta && item.action && (
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onAction(item.action);
                  }}
                  className="inline-flex min-h-[38px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-[#D4A853]/40 bg-[#D4A853]/15 px-3.5 py-2 text-xs font-bold text-[#F5DFAC] transition hover:bg-[#D4A853]/25"
                >
                  {item.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3">
          <a
            href="/#demo"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-emerald-400/35 bg-emerald-500/12 px-3.5 py-2 text-xs font-bold text-emerald-200 transition hover:bg-emerald-500/20"
          >
            {locale === 'fr'
              ? 'Besoin d’aide ? Contacter TYM →'
              : locale === 'en'
                ? 'Need help? Message TYM Support →'
                : 'Cần hỗ trợ trực tiếp? Nhắn TYM ngay →'}
          </a>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] rounded-xl bg-[#D4A853] px-5 py-2 text-xs font-bold text-black hover:bg-[#E8C77B]"
          >
            {text.doneBtn}
          </button>
        </div>
      </div>
    </div>
  );
}
