'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  Cpu,
  Download,
  QrCode,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tv,
  WifiOff,
} from 'lucide-react';
import {
  readStoredLocale,
  saveStoredLocale,
  type StudioLocale,
} from '@/lib/i18n';

const LANDING_COPY = {
  vi: {
    badge: 'Giải pháp Menu TV AI trọn gói tại Québec & Canada',
    navFeatures: 'Tính năng',
    navPricing: 'Bảng giá',
    navDemo: 'Đặt lịch lắp thử',
    navStudioLoggedIn: 'Mở Studio',
    navStudioLogin: 'Đăng nhập Studio',
    heroTitle1: 'Biến TV ngoài quán thành',
    heroTitleGold: 'Nhân Viên Bán Hàng 24/7',
    heroSub:
      'Quản lý video menu, khuyến mãi song ngữ Pháp–Việt và mã QR từ điện thoại trong 3 chạm. Phát mượt 100% kể cả khi rớt Wi-Fi, kết hợp dịch vụ sản xuất Video AI chuẩn điện ảnh từ TYM Production.',
    ctaPrimary: 'Đặt lịch demo miễn phí 15 phút',
    ctaSecondary: 'Vào TYM Screen Studio',
    trust1: 'Chạy 100% không cần Wi-Fi liên tục (Offline-First)',
    trust2: 'Lắp đặt trong 5 phút trên TCL / Fire TV / Google TV',
    trust3: 'Đo lượt khách quét mã QR thật từng ngày',
    caseBadge: 'Đang vận hành thực tế tại Brossard, QC',
    caseTitle: 'Pâtisserie Dzung — TV Menu Board & Cửa Kính 9:16',
    caseDesc:
      'Tự động bật giờ mở cửa, tự ngủ tiết kiệm điện ban đêm, hiển thị video món ăn AI độ nét cao và cập nhật thông báo hết món ngay từ điện thoại chủ tiệm.',
    caseMetric1Label: 'Độ ổn định offline',
    caseMetric2Label: 'Đổi video từ ĐT',
    caseMetric3Label: 'Ngôn ngữ FR·VI·EN',
    showcaseTabH: 'Menu TV Ngang 16:9',
    showcaseTabV: 'Video Cửa Kính 9:16',
    showcaseStatus: 'Phát 100% Offline · 4K',
    showcaseQrBadge: 'QR Đếm Lượt Quét',
    featTitle: 'Mọi thứ chủ quán cần — không cần rành kỹ thuật',
    featSub:
      'Được thiết kế cùng chủ tiệm thực tế tại Montréal & Brossard để bất kỳ ai cũng dùng được sau 3 phút.',
    features: [
      {
        title: 'Phát 100% Offline không lo rớt mạng',
        desc: 'Video được tải sẵn vào bộ nhớ trong của TV. Dù quán mất Wi-Fi giờ cao điểm, màn hình vẫn chiếu menu mượt mà không gián đoạn.',
      },
      {
        title: 'Đổi Video & Báo Hết Món bằng điện thoại',
        desc: 'Chọn file từ iPhone/Android là đẩy thẳng lên TV. Hết món hay giảm giá giờ vàng? Bật bảng thông báo nổi trong 10 giây.',
      },
      {
        title: 'AI viết song ngữ Pháp–Việt & Chụp soi TV',
        desc: 'Gemini AI tự soạn câu khuyến mãi chuẩn Pháp–Việt đúng luật Québec, tự động chụp ảnh TV từ xa để kiểm tra hình ảnh.',
      },
      {
        title: 'Đo lượt quét QR thật (ROI Analytics)',
        desc: 'Gắn mã QR đặt hàng hoặc đánh giá Google 5 sao lên góc TV và đếm chính xác bao nhiêu khách quét mỗi ngày.',
      },
      {
        title: 'Tự bật mở cửa · Tự ngủ bảo vệ TV',
        desc: 'Cài lịch mở sáng 10:30 – ngủ tối 20:00 một lần duy nhất. Tích hợp dịch chuyển điểm ảnh chống lưu ảnh màn hình.',
      },
      {
        title: 'Cảnh báo Telegram khi TV mất tín hiệu',
        desc: 'Tự động báo về điện thoại kỹ thuật nếu TV ngoài quán mất điện hoặc rớt mạng trong giờ bán hàng.',
      },
    ],
    pricingTitle: 'Bảng giá theo tháng (CAD)',
    pricingSub:
      'Không hợp đồng ràng buộc dài hạn. Có sẵn bộ TV Box cài sẵn cắm là chạy trong 2 phút.',
    plans: [
      {
        key: 'starter',
        name: 'Starter',
        price: '$39',
        unit: '/ tháng · 1 TV',
        desc: 'Phù hợp tiệm bánh, café, quán ăn nhỏ đã có sẵn file video/poster.',
        popular: false,
        items: [
          '1 màn hình TV (ngang hoặc xoay dọc 90°/270°)',
          'Phát 100% Offline-First chống rớt Wi-Fi',
          'Đổi video, bật khuyến mãi & mã QR từ điện thoại',
          'Tự động hẹn giờ bật/tắt bảo vệ màn hình',
          'Báo cáo giờ phát & lượt quét QR hàng tháng',
        ],
      },
      {
        key: 'pro',
        name: 'Pro + AI Video',
        price: '$89',
        unit: '/ tháng · tối đa 3 TV',
        desc: 'Gói bán chạy nhất: Phần mềm thông minh + dịch vụ sáng tạo từ TYM Production.',
        popular: true,
        items: [
          'Tối đa 3 màn hình TV (cửa kính + quầy order)',
          'Tặng 1 Video AI món mới hoặc Poster thiết kế mỗi tháng',
          'AI viết khuyến mãi song ngữ Pháp–Việt–Anh',
          'Chụp ảnh TV từ xa + AI tự kiểm tra lỗi màn hình',
          'Cảnh báo rớt mạng Telegram & hỗ trợ ưu tiên tại QC',
        ],
      },
      {
        key: 'agency',
        name: 'Chuỗi Quán',
        price: '$149',
        unit: '/ tháng · tối đa 10 TV',
        desc: 'Dành cho chuỗi nhà hàng, nhượng quyền hoặc đối tác lắp đặt nhiều chi nhánh.',
        popular: false,
        items: [
          'Quản lý tới 10 màn hình trên nhiều chi nhánh',
          'Phân quyền tài khoản riêng từng quản lý quán',
          'Đẩy đồng loạt khuyến mãi theo nhóm chi nhánh',
          'Nhật ký hoạt động (Audit Log) & báo cáo CSV/PDF',
          'Tên miền riêng White-Label & cài đặt tận nơi',
        ],
      },
    ],
    choosePlan: 'Đăng ký tư vấn gói này',
    formTitle: 'Đăng ký Demo miễn phí tại quán hoặc Online (15 phút)',
    formSub:
      'Để lại thông tin quán — đội ngũ TYM Production sẽ liên hệ trong ngày và gửi thử 1 bản xem trước menu TV cho riêng quán của bạn.',
    labelBiz: 'Tên nhà hàng / tiệm *',
    phBiz: 'Ví dụ: Phở Sài Gòn — Montréal',
    labelContact: 'Tên người liên hệ *',
    phContact: 'Anh/Chị...',
    labelPhone: 'Số điện thoại hoặc Email *',
    phPhone: '514-xxx-xxxx hoặc email@quan.ca',
    labelScreens: 'Số lượng TV dự kiến',
    labelPlan: 'Gói quan tâm',
    labelNotes: 'Ghi chú (không bắt buộc)',
    phNotes: 'Quán đã có TV chưa, cần làm thêm video món ăn không...',
    submitBtn: 'Gửi yêu cầu Demo miễn phí',
    submitting: 'Đang gửi...',
    successTitle: 'Đã nhận yêu cầu của bạn!',
    successDesc:
      'Cảm ơn bạn đã quan tâm đến TYM Screen. Đội ngũ TYM Production sẽ liên hệ lại sớm nhất (thường trong vòng vài giờ làm việc).',
    footerRights: 'TYM Production · Brossard, Québec, Canada',
    privacy: 'Chính sách bảo mật (Loi 25)',
    terms: 'Điều khoản dịch vụ',
    apkLink: 'Tải App TV (.apk)',
  },
  fr: {
    badge: 'Affichage numérique IA clé en main · Québec & Canada',
    navFeatures: 'Fonctionnalités',
    navPricing: 'Tarifs',
    navDemo: 'Demander une démo',
    navStudioLoggedIn: 'Ouvrir Studio',
    navStudioLogin: 'Connexion Studio',
    heroTitle1: 'Transformez vos écrans TV en',
    heroTitleGold: 'Vendeur Automatique 24/7',
    heroSub:
      'Pilotez vos menus vidéo, promotions bilingues et codes QR depuis votre téléphone en 3 clics. Lecture 100 % hors-ligne même sans Wi-Fi, combinée à la production vidéo IA par TYM Production.',
    ctaPrimary: 'Réserver une démo gratuite (15 min)',
    ctaSecondary: 'Accéder à TYM Screen Studio',
    trust1: 'Lecture 100 % hors-ligne même sans Wi-Fi',
    trust2: 'Installation en 5 min sur TCL / Fire TV / Google TV',
    trust3: 'Suivi réel des scans QR de vos clients',
    caseBadge: 'En production réelle à Brossard, QC',
    caseTitle: 'Pâtisserie Dzung — Menu TV & Vitrine verticale 9:16',
    caseDesc:
      'Allumage automatique à l’ouverture, mise en veille écoénergétique la nuit, vidéos culinaires IA haute définition et annonces de rupture de stock instantanées.',
    caseMetric1Label: 'Fiabilité hors-ligne',
    caseMetric2Label: 'Mise à jour mobile',
    caseMetric3Label: 'Langues FR·VI·EN',
    showcaseTabH: 'Menu TV 16:9',
    showcaseTabV: 'Vitrine 9:16',
    showcaseStatus: 'Lecture Hors-Ligne · 4K',
    showcaseQrBadge: 'Suivi Scans QR',
    featTitle: 'Tout ce dont un restaurateur a besoin — sans jargon technique',
    featSub:
      'Conçu avec de vrais commerçants du Grand Montréal pour être pris en main en moins de 3 minutes.',
    features: [
      {
        title: '100 % Hors-Ligne (anti-coupure Wi-Fi)',
        desc: 'Vos vidéos sont enregistrées directement dans la mémoire de la TV. Même si Internet tombe à midi, vos menus continuent sans interruption.',
      },
      {
        title: 'Contrôle complet depuis votre cellulaire',
        desc: 'Téléversez une vidéo MP4 ou affiche en 1 étape. Plat épuisé ou spécial du jour ? Affichez un bandeau en 10 secondes.',
      },
      {
        title: 'IA bilingue FR/EN/VI & Capture TV à distance',
        desc: 'Gemini AI rédige vos promotions conformes à la Loi 96 et vérifie visuellement que vos écrans affichent correctement.',
      },
      {
        title: 'Statistiques de scans QR mesurables (ROI)',
        desc: 'Ajoutez un code QR vers votre menu, Uber Eats ou avis Google et mesurez les scans réels chaque jour.',
      },
      {
        title: 'Horaires intelligents & Protection anti-brûlure',
        desc: 'Programmez vos heures d’ouverture une seule fois : la TV se met en veille automatiquement le soir.',
      },
      {
        title: 'Alertes Telegram en cas de panne',
        desc: 'Recevez une alerte automatique si une TV en salle perd le courant ou le réseau pendant vos heures d’ouverture.',
      },
    ],
    pricingTitle: 'Tarifs simples et transparents (CAD / mois)',
    pricingSub:
      'Sans contrat à long terme. Boîtier Google TV préconfiguré disponible (prêt à brancher en 2 minutes).',
    plans: [
      {
        key: 'starter',
        name: 'Starter',
        price: '39 $',
        unit: '/ mois · 1 TV',
        desc: 'Idéal pour cafés, boulangeries et restos ayant déjà leurs visuels.',
        popular: false,
        items: [
          '1 écran TV (horizontal ou vertical 90°/270°)',
          'Lecture 100 % hors-ligne garantie',
          'Changement de vidéo, annonces et QR depuis mobile',
          'Horaires automatiques d’ouverture et veille nocturne',
          'Rapport mensuel de diffusion et scans QR',
        ],
      },
      {
        key: 'pro',
        name: 'Pro + Vidéo IA',
        price: '89 $',
        unit: '/ mois · jusqu’à 3 TV',
        desc: 'Notre formule phare : logiciel intelligent + création visuelle par TYM Production.',
        popular: true,
        items: [
          'Jusqu’à 3 écrans TV (vitrine + comptoir)',
          '1 nouvelle vidéo IA ou affiche promo offerte chaque mois',
          'Copilote IA bilingue Français–Anglais–Vietnamien',
          'Capture d’écran TV à distance + audit visuel IA',
          'Alertes Telegram & support prioritaire au Québec',
        ],
      },
      {
        key: 'agency',
        name: 'Multi-Succursales',
        price: '149 $',
        unit: '/ mois · jusqu’à 10 TV',
        desc: 'Pour chaînes de restaurants, franchises et groupes commerciaux.',
        popular: false,
        items: [
          'Jusqu’à 10 écrans sur plusieurs emplacements',
          'Portails indépendants pour chaque gérant',
          'Diffusion groupée des campagnes par étiquette',
          'Journal d’audit complet & export CSV/PDF',
          'Domaine personnalisé White-Label & installation sur place',
        ],
      },
    ],
    choosePlan: 'Choisir ce forfait',
    formTitle: 'Demandez votre démo gratuite (15 min en ligne ou sur place)',
    formSub:
      'Laissez-nous vos coordonnées — l’équipe TYM Production vous recontacte aujourd’hui avec un aperçu personnalisé pour votre commerce.',
    labelBiz: 'Nom du restaurant / commerce *',
    phBiz: 'Ex. : Bistro Saint-Laurent — Montréal',
    labelContact: 'Votre nom *',
    phContact: 'Prénom et nom',
    labelPhone: 'Téléphone ou courriel *',
    phPhone: '514-xxx-xxxx ou info@resto.ca',
    labelScreens: 'Nombre d’écrans TV souhaités',
    labelPlan: 'Forfait souhaité',
    labelNotes: 'Notes (optionnel)',
    phNotes: 'Avez-vous déjà vos écrans TV ? Souhaitez-vous des vidéos culinaires IA ?',
    submitBtn: 'Envoyer ma demande de démo',
    submitting: 'Envoi en cours...',
    successTitle: 'Demande bien reçue !',
    successDesc:
      'Merci pour votre intérêt envers TYM Screen. Notre équipe basée à Brossard vous contactera très rapidement.',
    footerRights: 'TYM Production · Brossard, Québec, Canada',
    privacy: 'Confidentialité (Loi 25)',
    terms: 'Conditions d’utilisation',
    apkLink: 'Télécharger l’app TV (.apk)',
  },
  en: {
    badge: 'Turnkey AI Digital Menu Boards · Québec & Canada',
    navFeatures: 'Features',
    navPricing: 'Pricing',
    navDemo: 'Book a Demo',
    navStudioLoggedIn: 'Open Studio',
    navStudioLogin: 'Studio Login',
    heroTitle1: 'Turn Your Storefront TVs Into a',
    heroTitleGold: '24/7 Visual Salesperson',
    heroSub:
      'Update menu videos, multilingual promos, and scannable QR codes from your phone in 3 taps. 100% offline-first playback even when Wi-Fi drops, backed by TYM Production’s AI food videos.',
    ctaPrimary: 'Book a Free 15-Min Demo',
    ctaSecondary: 'Launch TYM Screen Studio',
    trust1: '100% Offline-First playback even without Wi-Fi',
    trust2: '5-minute setup on TCL / Fire TV / Google TV',
    trust3: 'Real-time customer QR scan ROI tracking',
    caseBadge: 'Live in Production · Brossard, QC',
    caseTitle: 'Pâtisserie Dzung — Digital Menu Board & 9:16 Window TV',
    caseDesc:
      'Auto-wakes at opening, sleeps at night to protect the panel, plays crisp AI food reels offline, and lets staff post sold-out or promo alerts straight from their phone.',
    caseMetric1Label: 'Offline uptime',
    caseMetric2Label: 'Mobile update',
    caseMetric3Label: 'Languages FR·VI·EN',
    showcaseTabH: '16:9 Menu TV',
    showcaseTabV: '9:16 Window Reel',
    showcaseStatus: '100% Offline · 4K',
    showcaseQrBadge: 'Live QR Tracking',
    featTitle: 'Everything busy restaurant owners need — zero IT skills required',
    featSub:
      'Built directly with real bakery and restaurant operators so anyone can run it in under 3 minutes.',
    features: [
      {
        title: '100% Offline-First Reliability',
        desc: 'Every video is stored directly inside your TV memory. Even if shop Wi-Fi goes down during lunch rush, screens keep playing smoothly.',
      },
      {
        title: '3-Tap Mobile Publishing & Sold-Out Alerts',
        desc: 'Upload a video or poster straight from your phone. Running a happy hour or sold out of an item? Flash a banner on TV in 10 seconds.',
      },
      {
        title: 'Bilingual AI Copilot & Remote TV Snapshot',
        desc: 'Gemini AI drafts polished FR/EN/VI promos and inspects remote TV screenshots automatically for blank or rotated screens.',
      },
      {
        title: 'Real QR Scan ROI Tracking',
        desc: 'Overlay a Google Review or online ordering QR code on your TV and track exact customer scans day by day.',
      },
      {
        title: 'Smart Active Hours & Burn-In Protection',
        desc: 'Set opening/closing hours once. Screens automatically enter power-saving sleep overnight with pixel-shift protection.',
      },
      {
        title: 'Instant Offline Alerts via Telegram',
        desc: 'Get notified immediately if a dining room TV loses power or internet during business hours.',
      },
    ],
    pricingTitle: 'Simple, Transparent Pricing (CAD / month)',
    pricingSub:
      'No long-term lock-in. Optional pre-configured plug-and-play Google TV Box ready in 2 minutes.',
    plans: [
      {
        key: 'starter',
        name: 'Starter',
        price: '$39',
        unit: '/ mo · 1 TV',
        desc: 'Great for cafés, bakeries, and single-screen shops with existing media.',
        popular: false,
        items: [
          '1 TV screen (landscape or vertical 90°/270°)',
          '100% Offline-First playback engine',
          'Mobile video push, flash promos & QR codes',
          'Automated opening hours & night sleep mode',
          'Monthly Proof-of-Play & QR scan report',
        ],
      },
      {
        key: 'pro',
        name: 'Pro + AI Video',
        price: '$89',
        unit: '/ mo · up to 3 TVs',
        desc: 'Most popular: Smart signage platform + monthly AI creative from TYM Production.',
        popular: true,
        items: [
          'Up to 3 TV screens (window + order counter)',
          '1 custom AI dish video or promo poster every month',
          'Multilingual AI promo writer (FR / EN / VI)',
          'Remote TV live snapshot + AI visual health audit',
          'Telegram offline alerts & priority local support',
        ],
      },
      {
        key: 'agency',
        name: 'Multi-Location',
        price: '$149',
        unit: '/ mo · up to 10 TVs',
        desc: 'Built for multi-branch restaurants, franchises, and commercial groups.',
        popular: false,
        items: [
          'Manage up to 10 TVs across multiple venues',
          'Dedicated isolated Client Portal login per store',
          'Bulk campaign updates by location tag',
          'Full Activity Audit Log & CSV/PDF reporting',
          'White-Label custom domain & on-site setup',
        ],
      },
    ],
    choosePlan: 'Request This Plan',
    formTitle: 'Book Your Free 15-Min Demo (Online or On-Site)',
    formSub:
      'Leave your shop details — TYM Production will reach out today with a custom TV menu preview for your restaurant.',
    labelBiz: 'Restaurant / Business Name *',
    phBiz: 'e.g. Saigon Bistro — Montreal',
    labelContact: 'Contact Name *',
    phContact: 'Your name',
    labelPhone: 'Phone or Email *',
    phPhone: '514-xxx-xxxx or hello@shop.ca',
    labelScreens: 'Estimated TV Screens',
    labelPlan: 'Interested Plan',
    labelNotes: 'Notes (optional)',
    phNotes: 'Do you already have TVs installed? Interested in custom AI food videos?',
    submitBtn: 'Request Free Demo',
    submitting: 'Sending...',
    successTitle: 'Request Received!',
    successDesc:
      'Thank you for reaching out to TYM Screen. Our team in Brossard will contact you shortly.',
    footerRights: 'TYM Production · Brossard, Québec, Canada',
    privacy: 'Privacy Policy (Law 25)',
    terms: 'Terms of Service',
    apkLink: 'Download TV App (.apk)',
  },
} as const;

const FEATURE_ICONS = [WifiOff, Smartphone, Sparkles, QrCode, Clock, ShieldCheck];

export function LandingPage({ isAuthenticated }: { isAuthenticated: boolean }) {
  const [locale, setLocale] = useState<StudioLocale>('vi');
  const [showcaseTab, setShowcaseTab] = useState<'horizontal' | 'vertical'>('horizontal');
  const [businessName, setBusinessName] = useState('');
  const [contactName, setContactName] = useState('');
  const [phoneOrEmail, setPhoneOrEmail] = useState('');
  const [screenCount, setScreenCount] = useState(1);
  const [planInterest, setPlanInterest] = useState('pro');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocale(readStoredLocale());
  }, []);

  function switchLocale(next: StudioLocale) {
    setLocale(next);
    saveStoredLocale(next);
  }

  const copy = LANDING_COPY[locale];

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName,
          contactName,
          phoneOrEmail,
          screenCount,
          planInterest,
          notes,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setError(data.error || 'Có lỗi xảy ra, vui lòng thử lại.');
        return;
      }
      setSubmitted(true);
      setBusinessName('');
      setContactName('');
      setPhoneOrEmail('');
      setNotes('');
    } catch {
      setError('Không thể kết nối máy chủ.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen overflow-x-clip bg-[#090B0F] text-zinc-100">
      {/* Sticky Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-white/10 bg-[#090B0F]/90 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/tym-logo.png"
              alt="TYM Screen"
              className="h-9 w-9 shrink-0 rounded-xl ring-1 ring-[#D4A853]/45"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-extrabold tracking-tight text-white sm:text-base">
                TYM Screen <span className="hidden text-[#D4A853] sm:inline">Studio</span>
              </p>
              <p className="hidden text-[11px] text-zinc-400 sm:block">
                Digital Signage by TYM Production
              </p>
            </div>
          </Link>

          <nav className="hidden items-center gap-6 text-xs font-semibold text-zinc-300 md:flex">
            <a href="#features" className="transition hover:text-[#F5DFAC]">
              {copy.navFeatures}
            </a>
            <a href="#pricing" className="transition hover:text-[#F5DFAC]">
              {copy.navPricing}
            </a>
            <a href="#demo" className="transition hover:text-[#F5DFAC]">
              {copy.navDemo}
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            <div
              className="inline-flex rounded-lg border border-white/10 bg-[#11151C] p-0.5 text-[11px] font-bold"
              role="group"
              aria-label="Language"
            >
              {(['fr', 'vi', 'en'] as StudioLocale[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => switchLocale(code)}
                  className={`rounded-md px-2 py-1 uppercase transition ${
                    locale === code
                      ? 'bg-[#D4A853]/25 text-[#F5DFAC]'
                      : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {code}
                </button>
              ))}
            </div>

            <Link
              href="/studio"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-3.5 py-2 text-xs font-extrabold text-black shadow-lg shadow-[#D4A853]/20 transition hover:brightness-110"
            >
              <span className="hidden sm:inline">
                {isAuthenticated ? copy.navStudioLoggedIn : copy.navStudioLogin}
              </span>
              <span className="sm:hidden">Studio</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="relative overflow-hidden px-4 pb-16 pt-12 sm:px-6 sm:pt-20">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-[420px] w-[720px] -translate-x-1/2 rounded-full bg-[#D4A853]/12 blur-3xl" />

        <div className="relative mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A853]/35 bg-[#D4A853]/10 px-3.5 py-1.5 text-xs font-bold text-[#F5DFAC]">
              <Sparkles className="h-3.5 w-3.5 text-[#D4A853]" />
              {copy.badge}
            </span>

            <h1 className="mt-5 text-balance text-3xl font-extrabold leading-tight tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
              {copy.heroTitle1}{' '}
              <span className="bg-gradient-to-r from-[#F5DFAC] via-[#D4A853] to-[#C29239] bg-clip-text text-transparent">
                {copy.heroTitleGold}
              </span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-sm leading-relaxed text-zinc-300 sm:text-base">
              {copy.heroSub}
            </p>

            <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
              <a
                href="#demo"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-6 py-3 text-sm font-extrabold text-black shadow-xl shadow-[#D4A853]/20 transition hover:brightness-110 sm:w-auto"
              >
                {copy.ctaPrimary}
                <ArrowRight className="h-4 w-4" />
              </a>
              <Link
                href="/studio"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#11151C] px-6 py-3 text-sm font-bold text-white transition hover:border-[#D4A853]/50 hover:text-[#F5DFAC] sm:w-auto"
              >
                <Tv className="h-4 w-4 text-[#D4A853]" />
                {copy.ctaSecondary}
              </Link>
            </div>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {copy.trust1}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {copy.trust2}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />
                {copy.trust3}
              </span>
            </div>
          </div>

          {/* Live Case Study Spotlight Card */}
          <div className="mt-12 overflow-hidden rounded-3xl border border-[#D4A853]/25 bg-gradient-to-br from-[#131822] to-[#0D1017] p-5 shadow-2xl sm:p-8">
            <div className="grid items-center gap-7 lg:grid-cols-12">
              <div className="min-w-0 space-y-4 lg:col-span-5">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300 ring-1 ring-emerald-400/30">
                  <span className="h-2 w-2 rounded-full bg-emerald-400" />
                  {copy.caseBadge}
                </span>
                <h2 className="text-balance text-xl font-extrabold leading-snug text-white sm:text-2xl">
                  {copy.caseTitle}
                </h2>
                <p className="text-sm leading-relaxed text-zinc-300">{copy.caseDesc}</p>

                <div className="grid grid-cols-3 gap-2 pt-1 sm:gap-2.5">
                  <div className="min-w-0 rounded-2xl border border-white/10 bg-black/40 p-3 text-center sm:text-left">
                    <p className="font-mono text-base font-extrabold text-[#F5DFAC] sm:text-xl">
                      99.9%
                    </p>
                    <p className="mt-1 text-[11px] leading-tight text-zinc-400">
                      {copy.caseMetric1Label}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-2xl border border-white/10 bg-black/40 p-3 text-center sm:text-left">
                    <p className="font-mono text-base font-extrabold text-emerald-300 sm:text-xl">
                      &lt; 60s
                    </p>
                    <p className="mt-1 text-[11px] leading-tight text-zinc-400">
                      {copy.caseMetric2Label}
                    </p>
                  </div>
                  <div className="min-w-0 rounded-2xl border border-white/10 bg-black/40 p-3 text-center sm:text-left">
                    <p className="font-mono text-base font-extrabold text-sky-300 sm:text-xl">
                      3
                    </p>
                    <p className="mt-1 text-[11px] leading-tight text-zinc-400">
                      {copy.caseMetric3Label}
                    </p>
                  </div>
                </div>
              </div>

              {/* Art-Directed Real Production TV Showcase (Zero clipping on any mobile or desktop screen!) */}
              <div className="min-w-0 space-y-3 lg:col-span-7">
                {/* Interactive Mode Switcher: 16:9 Menu Board vs 9:16 Vertical AI Food Reels */}
                <div className="inline-flex w-full rounded-xl border border-white/10 bg-black/50 p-1 sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setShowcaseTab('horizontal')}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition sm:flex-initial ${
                      showcaseTab === 'horizontal'
                        ? 'bg-[#D4A853] text-black shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {copy.showcaseTabH}
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowcaseTab('vertical')}
                    className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-bold transition sm:flex-initial ${
                      showcaseTab === 'vertical'
                        ? 'bg-[#D4A853] text-black shadow-sm'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {copy.showcaseTabV}
                  </button>
                </div>

                {/* Realistic Ultra-Thin OLED TV Frame */}
                <div className="relative rounded-2xl border-[5px] border-zinc-900 bg-black p-1.5 shadow-[0_24px_60px_-15px_rgba(212,168,83,0.22)] ring-1 ring-[#D4A853]/35">
                  {showcaseTab === 'horizontal' ? (
                    <div className="relative aspect-video w-full overflow-hidden rounded-xl bg-black">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src="/showcase-menu-16x9.jpg"
                        alt="Pâtisserie Dzung 4K Digital Menu Board"
                        className="h-full w-full object-cover"
                      />
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#07090D] p-2">
                      <div className="overflow-hidden rounded-lg border border-white/10 bg-black aspect-[9/16]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/showcase-hotpot-9x16.jpg"
                          alt="Lẩu Thái Tom-Yum 9:16 Storefront Reel"
                          className="h-full w-full object-cover"
                        />
                      </div>
                      <div className="overflow-hidden rounded-lg border border-white/10 bg-black aspect-[9/16]">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src="/showcase-xoiga-9x16.jpg"
                          alt="Xôi Gà Mắm Nhỉ 9:16 Storefront Reel"
                          className="h-full w-full object-cover"
                        />
                      </div>
                    </div>
                  )}

                  {/* Clean Hardware Status Bar BELOW the display (never overlaps or clips artwork!) */}
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#0D1118] px-3 py-2 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-300">
                      <span className="h-2 w-2 rounded-full bg-emerald-400" />
                      {copy.showcaseStatus}
                    </span>
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#F5DFAC]">
                      <QrCode className="h-3.5 w-3.5 text-[#D4A853]" />
                      {copy.showcaseQrBadge}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Features Grid */}
      <section id="features" className="border-t border-white/10 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-2xl font-extrabold text-white sm:text-3xl">
              {copy.featTitle}
            </h2>
            <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">{copy.featSub}</p>
          </div>

          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {copy.features.map((f, idx) => {
              const Icon = FEATURE_ICONS[idx % FEATURE_ICONS.length];
              return (
                <div
                  key={f.title}
                  className="rounded-2xl border border-white/10 bg-[#11151C] p-5 transition hover:border-[#D4A853]/35"
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/30">
                    <Icon className="h-5 w-5" />
                  </div>
                  <h3 className="mt-4 text-base font-bold text-white">{f.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">{f.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Pricing Section */}
      <section id="pricing" className="border-t border-white/10 bg-[#0C0F15] px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="text-balance text-2xl font-extrabold text-white sm:text-3xl">
              {copy.pricingTitle}
            </h2>
            <p className="mt-2.5 text-sm text-zinc-400 sm:text-base">{copy.pricingSub}</p>
          </div>

          <div className="mt-10 grid gap-5 lg:grid-cols-3">
            {copy.plans.map((plan) => (
              <div
                key={plan.key}
                className={`relative flex flex-col justify-between rounded-3xl border p-6 ${
                  plan.popular
                    ? 'border-[#D4A853]/60 bg-gradient-to-b from-[#D4A853]/12 to-[#11151C] shadow-2xl shadow-[#D4A853]/10'
                    : 'border-white/10 bg-[#11151C]'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-lg font-extrabold text-white">{plan.name}</h3>
                    {plan.popular && (
                      <span className="rounded-full bg-[#D4A853] px-2.5 py-0.5 text-[10px] font-extrabold uppercase text-black">
                        {locale === 'fr' ? 'Populaire' : locale === 'en' ? 'Popular' : 'Phổ biến nhất'}
                      </span>
                    )}
                  </div>
                  <div className="mt-4 flex items-baseline gap-1.5">
                    <span className="font-mono text-3xl font-extrabold text-[#F5DFAC]">
                      {plan.price}
                    </span>
                    <span className="text-xs text-zinc-400">{plan.unit}</span>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-zinc-300">{plan.desc}</p>

                  <ul className="mt-5 space-y-2.5 text-xs text-zinc-200">
                    {plan.items.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <a
                  href="#demo"
                  onClick={() => setPlanInterest(plan.key)}
                  className={`mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-extrabold transition ${
                    plan.popular
                      ? 'bg-gradient-to-r from-[#D4A853] to-[#B98B35] text-black hover:brightness-110'
                      : 'border border-white/15 bg-white/5 text-white hover:border-[#D4A853]/50 hover:text-[#F5DFAC]'
                  }`}
                >
                  {copy.choosePlan}
                  <ArrowRight className="h-3.5 w-3.5" />
                </a>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Demo Lead Capture Section */}
      <section id="demo" className="border-t border-white/10 px-4 py-16 sm:px-6">
        <div className="mx-auto max-w-3xl rounded-3xl border border-[#D4A853]/30 bg-[#11151C] p-6 shadow-2xl sm:p-8">
          <div className="text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-2xl bg-[#D4A853]/15 text-[#E8C77B] ring-1 ring-[#D4A853]/35">
              <Cpu className="h-5 w-5" />
            </div>
            <h2 className="mt-3 text-xl font-extrabold text-white sm:text-2xl">{copy.formTitle}</h2>
            <p className="mt-2 text-xs leading-relaxed text-zinc-400 sm:text-sm">{copy.formSub}</p>
          </div>

          {submitted ? (
            <div className="mt-6 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-6 text-center">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-400" />
              <h3 className="mt-3 text-base font-extrabold text-emerald-200">{copy.successTitle}</h3>
              <p className="mt-1.5 text-xs text-emerald-100/80 sm:text-sm">{copy.successDesc}</p>
            </div>
          ) : (
            <form onSubmit={handleLeadSubmit} className="mt-6 space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {copy.labelBiz}
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder={copy.phBiz}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {copy.labelContact}
                  </label>
                  <input
                    type="text"
                    required
                    value={contactName}
                    onChange={(e) => setContactName(e.target.value)}
                    placeholder={copy.phContact}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <div className="sm:col-span-1">
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {copy.labelPhone}
                  </label>
                  <input
                    type="text"
                    required
                    value={phoneOrEmail}
                    onChange={(e) => setPhoneOrEmail(e.target.value)}
                    placeholder={copy.phPhone}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {copy.labelScreens}
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={50}
                    value={screenCount}
                    onChange={(e) => setScreenCount(Number(e.target.value) || 1)}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
                  />
                </div>
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                    {copy.labelPlan}
                  </label>
                  <select
                    value={planInterest}
                    onChange={(e) => setPlanInterest(e.target.value)}
                    className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#D4A853]"
                  >
                    {copy.plans.map((p) => (
                      <option key={p.key} value={p.key}>
                        {p.name} ({p.price} CAD)
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-300">
                  {copy.labelNotes}
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder={copy.phNotes}
                  className="w-full rounded-xl border border-white/12 bg-[#090B0F] px-3.5 py-2.5 text-sm text-white placeholder-zinc-500 outline-none focus:border-[#D4A853]"
                />
              </div>

              {error && (
                <p className="rounded-xl border border-red-500/35 bg-red-500/10 px-3.5 py-2 text-xs text-red-200">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-[#D4A853] to-[#B98B35] px-5 py-3 text-sm font-extrabold text-black shadow-lg shadow-[#D4A853]/20 transition hover:brightness-110 disabled:opacity-50"
              >
                {submitting ? copy.submitting : copy.submitBtn}
                <ArrowRight className="h-4 w-4" />
              </button>
            </form>
          )}
        </div>
      </section>

      {/* Footer with Law 25 Privacy & Terms */}
      <footer className="border-t border-white/10 px-4 py-8 text-xs text-zinc-400 sm:px-6">
        <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-4 sm:flex-row">
          <div className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/tym-logo.png" alt="TYM" className="h-6 w-6 rounded-md" />
            <span>{copy.footerRights}</span>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <Link href="/studio" className="hover:text-[#F5DFAC]">
              TYM Screen Studio
            </Link>
            <a href="/apk" className="inline-flex items-center gap-1 hover:text-[#F5DFAC]">
              <Download className="h-3.5 w-3.5" />
              {copy.apkLink}
            </a>
            <Link href="/privacy" className="hover:text-[#F5DFAC]">
              {copy.privacy}
            </Link>
            <Link href="/terms" className="hover:text-[#F5DFAC]">
              {copy.terms}
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
