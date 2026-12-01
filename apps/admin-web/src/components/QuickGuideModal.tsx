'use client';

import { useState } from 'react';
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
    subtitle: 'Chọn đúng vai trò của bạn để xem các bước làm dễ hiểu nhất — không cần biết kỹ thuật.',
    ownerTab: 'Tôi là Chủ Tiệm Ăn',
    adminTab: 'Tôi là Admin TYM',
    doneBtn: 'Đã hiểu, bắt đầu sử dụng',
    ownerSteps: [
      {
        title: '1. Muốn đăng video hoặc ảnh mới lên TV?',
        desc: 'Bấm nút "Đưa Video lên TV" ngay đầu trang → chọn file từ điện thoại/máy tính → bấm Đưa Lên TV Ngay. TV sẽ tự tải về bộ nhớ trong và chạy mượt ngay cả khi rớt Wi-Fi.',
        cta: 'Thử đưa Video lên TV',
        action: 'publish' as const,
      },
      {
        title: '2. Quán đột xuất hết món hoặc muốn giảm giá hôm nay?',
        desc: 'Bấm "Khuyến mãi & Hết món" → gõ 1 câu tự nhiên (vd: "Giảm 20% bánh tới 20h"), trợ lý AI sẽ tự viết câu song ngữ Pháp–Việt và cho bạn xem trước mặt TV trước khi phát.',
        cta: 'Mở bảng Khuyến mãi & AI',
        action: 'notice' as const,
      },
      {
        title: '3. Hẹn giờ tự tắt màn hình buổi tối & đổi Menu Sáng–Tối',
        desc: 'Bấm "Giờ ngủ đen" để TV tự tắt sáng tiết kiệm điện sau giờ đóng cửa, hoặc vào mục "Lịch Giờ" để đặt buổi sáng chiếu Menu sáng, buổi chiều chiếu Menu chiều.',
        cta: 'Chỉnh giờ mở / tắt TV',
        action: 'hours' as const,
      },
      {
        title: '4. Kiểm tra xem TV ngoài quán có đang chiếu đúng không',
        desc: 'Ở thẻ TV của quán, bấm "Chụp ảnh TV" để nhận ảnh chụp thật ngay tại quán (mất khoảng 10–60 giây) hoặc bấm "Xem thử TV" để xem trước vòng lặp video.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Bước 1 · Tạo Quán mới, chọn gói cước & cấp tài khoản Chủ quán',
        desc: 'Vào mục "Quán" để thêm nhà hàng, gói thuê bao (Starter/Pro/Agency) và hạn mức TV. Sau đó vào "Báo Cáo & Agency" → "Cổng Khách Hàng" để tạo email/mật khẩu riêng cho chủ quán.',
        cta: 'Mở danh sách Quán',
        action: 'venues' as const,
      },
      {
        title: 'Bước 2 · Cài App & Ghép TV ngoài quán (30 giây)',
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
        desc: 'Bấm biểu tượng chuông 🔔 trên thanh công cụ để nhập Telegram Bot. Nếu TV ngoài quán mất mạng trong giờ mở cửa, điện thoại bạn sẽ nhận tin nhắn ngay.',
        cta: 'Cấu hình cảnh báo ngay',
        action: 'alerts' as const,
      },
    ],
  },
  fr: {
    title: 'Guide de démarrage rapide (3 min)',
    subtitle: 'Choisissez votre rôle pour voir les étapes simples — aucune connaissance technique requise.',
    ownerTab: 'Je suis Restaurateur',
    adminTab: 'Je suis Admin TYM',
    doneBtn: 'Compris, commencer',
    ownerSteps: [
      {
        title: '1. Publier une nouvelle vidéo ou affiche sur la TV',
        desc: 'Cliquez sur « Publier sur la TV » en haut → choisissez le fichier depuis votre cellulaire ou ordinateur → cliquez Publier maintenant. La TV télécharge et lit hors-ligne même sans Wi-Fi.',
        cta: 'Publier sur la TV',
        action: 'publish' as const,
      },
      {
        title: '2. Plat épuisé ou promotion flash aujourd’hui ?',
        desc: 'Ouvrez « Promos & Rupture » → écrivez 1 phrase simple (ex. « -20% pâtisseries jusqu’à 20h ») : l’IA rédige l’annonce bilingue FR–VI avec aperçu en direct.',
        cta: 'Ouvrir Promos & IA',
        action: 'notice' as const,
      },
      {
        title: '3. Programmer les heures d’ouverture et la veille nocturne',
        desc: 'Configurez vos heures d’ouverture une seule fois pour économiser l’énergie la nuit, ou utilisez « Horaires » pour alterner menu midi et menu soir.',
        cta: 'Régler les heures',
        action: 'hours' as const,
      },
      {
        title: '4. Vérifier ce que la TV affiche réellement en salle',
        desc: 'Sur la carte de votre TV, cliquez sur « Capturer TV » pour recevoir une photo en direct (10–60 s) ou « Aperçu TV » pour simuler la boucle.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Étape 1 · Créer un resto, forfait & portail gérant',
        desc: 'Créez le commerce dans « Restos » avec son forfait mensuel (Starter/Pro/Multi), puis créez son accès Portail Resto dans « Rapports & Agence ».',
        cta: 'Ouvrir Restos',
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
    subtitle: 'Pick your role for the simplest step-by-step walkthrough — zero IT skills needed.',
    ownerTab: 'I’m a Restaurant Owner',
    adminTab: 'I’m a TYM Admin',
    doneBtn: 'Got it, let’s start',
    ownerSteps: [
      {
        title: '1. Push a new video or poster to your TV',
        desc: 'Tap “Push Video to TV” at the top → select a file from your phone or laptop → tap Publish Now. Your TV caches it locally and keeps playing even without Wi-Fi.',
        cta: 'Try Push Video to TV',
        action: 'publish' as const,
      },
      {
        title: '2. Sold out of a dish or running a today-only special?',
        desc: 'Tap “Promos & Sold-Out” → type one casual sentence (e.g. “20% off pastries until 8 PM”), and AI drafts bilingual copy with a live TV preview.',
        cta: 'Open Promos & AI',
        action: 'notice' as const,
      },
      {
        title: '3. Auto-sleep at closing & swap Lunch / Dinner menus',
        desc: 'Set Opening & Sleep Hours once so your TV rests overnight, or use “Schedules” to switch playlists by time of day.',
        cta: 'Edit Opening Hours',
        action: 'hours' as const,
      },
      {
        title: '4. Verify what’s live on your dining-room TV',
        desc: 'Tap “Snap TV” on your screen card to get a live capture (10–60s) or “Preview TV” to inspect the playlist loop.',
        cta: null,
        action: null,
      },
    ],
    adminSteps: [
      {
        title: 'Step 1 · Create Venue, Plan & Client Portal Account',
        desc: 'Add the restaurant and monthly plan in “Venues”, then issue an isolated Client Portal email/password inside “Reports & Agency”.',
        cta: 'Open Venues',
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
  const text = GUIDE_TEXT[locale];
  const steps = roleView === 'owner' ? text.ownerSteps : text.adminSteps;
  const icons = roleView === 'owner' ? OWNER_ICONS : ADMIN_ICONS;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#D4A853]/40 bg-[#11151C] p-5 shadow-2xl sm:p-6 space-y-5"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-extrabold text-white">{text.title}</h2>
              <p className="text-xs text-zinc-400">{text.subtitle}</p>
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

        {/* Role Switcher */}
        <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-white/10 bg-[#090B0F] p-1">
          <button
            type="button"
            onClick={() => setRoleView('owner')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              roleView === 'owner'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Building2 className="h-4 w-4" />
            {text.ownerTab}
          </button>
          <button
            type="button"
            onClick={() => setRoleView('admin')}
            className={`inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg text-xs font-bold transition ${
              roleView === 'admin'
                ? 'bg-[#D4A853]/20 text-[#F5DFAC] ring-1 ring-[#D4A853]/40'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <ShieldCheck className="h-4 w-4" />
            {text.adminTab}
          </button>
        </div>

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
