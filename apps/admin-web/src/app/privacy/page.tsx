import Link from 'next/link';
import { ArrowLeft, ShieldCheck } from 'lucide-react';

export const metadata = {
  title: 'Politique de confidentialité (Loi 25) · TYM Screen',
  description:
    'Politique de protection des renseignements personnels conforme à la Loi 25 du Québec — TYM Screen par TYM Production.',
};

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-[#090B0F] px-4 py-10 text-zinc-200 sm:px-6">
      <div className="mx-auto max-w-3xl space-y-6 rounded-3xl border border-white/10 bg-[#11151C] p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-5">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E8C77B] hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Retour / Quay lại trang chủ
          </Link>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-3 py-1 text-[11px] font-bold text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            Conforme Loi 25 (Québec)
          </span>
        </div>

        <header className="space-y-2">
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            Politique de confidentialité · Chính sách bảo mật
          </h1>
          <p className="text-xs text-zinc-400">
            TYM Production (Brossard, Québec, Canada) · Dernière mise à jour : Novembre 2026
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            1. Responsable de la protection des renseignements personnels (Loi 25)
          </h2>
          <p>
            TYM Production est responsable de la protection des renseignements personnels traités
            dans le cadre de la plateforme <strong>TYM Screen Studio</strong>. Pour toute demande
            d’accès, de rectification ou de suppression de vos données, veuillez contacter notre
            responsable de la confidentialité à Brossard (QC) via votre portail TYM Production.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            2. Données collectées / Dữ liệu được thu thập
          </h2>
          <ul className="list-disc space-y-1.5 pl-5">
            <li>
              <strong>Comptes clients (Cổng Chủ Quán)</strong> : nom affiché, adresse courriel,
              mot de passe chiffré (hash <code>scrypt</code> salé — jamais stocké en clair), nom et
              adresse commerciale du restaurant.
            </li>
            <li>
              <strong>Télémétrie des écrans TV</strong> : état de connexion (heartbeat), titre de
              la vidéo diffusée, espace disque libre et version de l’application TV.
            </li>
            <li>
              <strong>Captures d’écran TV à distance (Chụp ảnh TV)</strong> : l’application
              capture uniquement l’image vidéo rendue à l’intérieur de l’écran TV à des fins de
              vérification technique. <strong>Aucune caméra et aucun microphone</strong> ne sont
              utilisés ni activés par TYM Screen.
            </li>
            <li>
              <strong>Statistiques de scans QR</strong> : comptage anonyme des redirections QR
              (date/heure, pays approximatif) afin de mesurer l’efficacité des campagnes du
              commerçant, sans stockage d’identité personnelle des clients du restaurant.
            </li>
          </ul>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            3. Sécurité, hébergement &amp; conservation
          </h2>
          <p>
            Toutes les communications entre les écrans TV, les téléphones et nos serveurs sont
            chiffrées en HTTPS (TLS). Les fichiers médias sont hébergés sur Cloudflare R2, les
            données structurées sur Supabase PostgreSQL avec isolation par établissement (RBAC) et
            journal d’audit (Audit Log). Les données de compte sont supprimées sous 30 jours sur
            demande après résiliation.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            4. Vos droits (Loi 25 / PIPEDA)
          </h2>
          <p>
            Vous pouvez demander l’accès à vos renseignements personnels, leur correction, le
            retrait de votre consentement ou la fermeture définitive de votre compte à tout moment.
          </p>
        </section>
      </div>
    </main>
  );
}
