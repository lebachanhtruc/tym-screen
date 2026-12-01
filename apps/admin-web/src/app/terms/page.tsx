import Link from 'next/link';
import { ArrowLeft, FileText } from 'lucide-react';

export const metadata = {
  title: 'Conditions d’utilisation · TYM Screen',
  description:
    'Conditions générales d’utilisation du service d’affichage numérique TYM Screen par TYM Production.',
};

export default function TermsPage() {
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
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4A853]/35 bg-[#D4A853]/10 px-3 py-1 text-[11px] font-bold text-[#F5DFAC]">
            <FileText className="h-3.5 w-3.5" />
            Conditions SaaS · Québec
          </span>
        </div>

        <header className="space-y-2">
          <h1 className="text-2xl font-extrabold text-white sm:text-3xl">
            Conditions d’utilisation · Điều khoản dịch vụ
          </h1>
          <p className="text-xs text-zinc-400">
            TYM Production (Brossard, Québec, Canada) · Dernière mise à jour : Novembre 2026
          </p>
        </header>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">1. Objet du service</h2>
          <p>
            TYM Screen fournit un logiciel d’affichage numérique hors-ligne (CMS Web + application
            Android TV / Fire TV) permettant aux commerces de diffuser des menus vidéo, promotions
            et codes QR sur leurs écrans.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            2. Abonnement, facturation &amp; suspension
          </h2>
          <p>
            Les forfaits mensuels (Starter, Pro + Vidéo IA, Multi-Succursales) sont facturés en
            dollars canadiens (CAD), sans engagement annuel obligatoire, annulables avant le cycle
            suivant. En cas d’impayé prolongé, l’accès à la modification de contenu et la diffusion
            sur les écrans peuvent être temporairement suspendus jusqu’à régularisation.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">
            3. Contenu diffusé &amp; propriété intellectuelle
          </h2>
          <p>
            Le commerçant demeure responsable de la légalité, des prix affichés et des droits sur
            les médias qu’il téléverse (incluant les obligations linguistiques applicables au
            Québec). Les vidéos produites sur mesure par TYM Production dans le cadre d’un forfait
            actif incluent une licence d’utilisation commerciale pour les écrans et réseaux sociaux
            du client.
          </p>
        </section>

        <section className="space-y-3 text-sm leading-relaxed text-zinc-300">
          <h2 className="text-base font-bold text-[#F5DFAC]">4. Disponibilité &amp; loi applicable</h2>
          <p>
            Grâce au mode Offline-First, les écrans poursuivent la lecture même lors d’une panne
            Internet locale. Les présentes conditions sont régies par les lois de la province de
            Québec et les lois fédérales du Canada applicables.
          </p>
        </section>
      </div>
    </main>
  );
}
