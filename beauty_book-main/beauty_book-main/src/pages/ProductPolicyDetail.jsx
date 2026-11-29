import { useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, BadgeCheck, Box, Check, ChevronRight, Clock3, ExternalLink,
  HeartHandshake, PackageCheck, RefreshCcw, ShieldCheck, Sparkles, Truck,
  TriangleAlert,
} from 'lucide-react';

const OFFICIAL_LINKS = {
  retours: {
    label: 'Droit de rétractation — economie.gouv.fr',
    href: 'https://www.economie.gouv.fr/particuliers/mes-droits-conso/bien-consommer/vente-distance-tout-savoir-sur-votre-droit-de-retractation',
  },
  livraison: {
    label: 'Droits liés à la livraison — DGCCRF',
    href: 'https://www.economie.gouv.fr/dgccrf/les-fiches-pratiques/livraison-quelles-sont-les-obligations-du-professionnel-et-les-recours',
  },
  securite: {
    label: 'Règlement européen sur la sécurité des produits',
    href: 'https://eur-lex.europa.eu/eli/reg/2023/988/oj?locale=fr',
  },
};

const POLICY_META = {
  retours: {
    eyebrow: 'Achetez sereinement',
    title: 'Politique de retour',
    intro: 'Les étapes, délais et conditions à connaître si un article ne vous convient pas.',
    icon: RefreshCcw,
    tone: 'orange',
  },
  livraison: {
    eyebrow: 'Votre commande, pas à pas',
    title: 'Livraison gratuite',
    intro: 'Ce qui est inclus, comment suivre votre colis et quoi faire en cas d’imprévu.',
    icon: Truck,
    tone: 'blue',
  },
  securite: {
    eyebrow: 'Utilisation responsable',
    title: 'Normes et sécurité',
    intro: 'Informations de traçabilité, précautions et bons gestes avant la première utilisation.',
    icon: ShieldCheck,
    tone: 'emerald',
  },
};

const TONES = {
  orange: { hero: 'from-orange-500 to-amber-400', soft: 'bg-orange-50', text: 'text-orange-700', border: 'border-orange-100' },
  blue: { hero: 'from-sky-600 to-cyan-400', soft: 'bg-sky-50', text: 'text-sky-700', border: 'border-sky-100' },
  emerald: { hero: 'from-emerald-600 to-teal-400', soft: 'bg-emerald-50', text: 'text-emerald-700', border: 'border-emerald-100' },
};

function DetailCard({ icon: Icon, title, children, tone }) {
  return (
    <section className="rounded-[24px] border border-slate-100 bg-white p-4 shadow-[0_10px_34px_rgba(15,23,42,0.055)]">
      <div className="flex items-center gap-3">
        <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${tone.soft} ${tone.text}`}>
          <Icon className="h-5 w-5" aria-hidden="true" />
        </span>
        <h2 className="text-[15px] font-black tracking-[-0.02em] text-slate-950">{title}</h2>
      </div>
      <div className="mt-3 text-[12px] font-medium leading-6 text-slate-600">{children}</div>
    </section>
  );
}

function CheckList({ items }) {
  return (
    <ul className="space-y-2.5">
      {items.map(item => (
        <li key={item} className="flex gap-2.5">
          <span className="mt-1 grid h-4 w-4 shrink-0 place-items-center rounded-full bg-emerald-100 text-emerald-700"><Check className="h-2.5 w-2.5" strokeWidth={3} /></span>
          <span>{item}</span>
        </li>
      ))}
    </ul>
  );
}

function ReturnContent({ product, tone }) {
  return (
    <>
      {product?.return_policy && (
        <div className="rounded-[20px] border border-orange-100 bg-orange-50 p-4 text-[12px] font-semibold leading-5 text-orange-900">
          <p className="mb-1 text-[10px] font-black uppercase tracking-[.14em] text-orange-600">Condition indiquée par la boutique</p>
          {product.return_policy}
        </div>
      )}
      <DetailCard icon={Clock3} title="Délai de rétractation" tone={tone}>
        Pour la plupart des achats à distance, vous disposez de 14 jours à compter de la réception pour informer le vendeur de votre décision, sans avoir à la justifier. Le produit doit ensuite être renvoyé dans les 14 jours suivant cette notification.
      </DetailCard>
      <DetailCard icon={PackageCheck} title="Préparer le retour" tone={tone}>
        <CheckList items={[
          'Conservez l’article complet, ses accessoires et son emballage.',
          'Prenez des photos si l’article est endommagé, incomplet ou non conforme.',
          'Contactez la boutique depuis votre commande avant toute expédition.',
          'Gardez la preuve de dépôt et le numéro de suivi du colis.',
        ]} />
      </DetailCard>
      <DetailCard icon={TriangleAlert} title="Exceptions et hygiène" tone={tone}>
        Certains produits scellés ne peuvent plus être retournés après ouverture lorsqu’un retour présenterait un risque pour l’hygiène ou la santé. Les articles personnalisés peuvent également être exclus. La fiche du vendeur et les conditions communiquées avant l’achat restent déterminantes.
      </DetailCard>
      <DetailCard icon={HeartHandshake} title="Remboursement" tone={tone}>
        Le remboursement intervient en principe dans les 14 jours suivant l’information du vendeur. Il peut être différé jusqu’à la récupération du bien ou la réception d’une preuve d’expédition. Les frais de retour peuvent rester à votre charge si cela a été clairement annoncé avant l’achat.
      </DetailCard>
    </>
  );
}

function DeliveryContent({ product, tone }) {
  const isFree = product?.free_shipping !== false;
  return (
    <>
      <div className={`rounded-[20px] border p-4 ${isFree ? 'border-emerald-100 bg-emerald-50 text-emerald-900' : 'border-amber-100 bg-amber-50 text-amber-900'}`}>
        <p className="text-[11px] font-black uppercase tracking-[.14em]">{isFree ? 'Livraison standard offerte' : 'Livraison calculée avant paiement'}</p>
        <p className="mt-1 text-[12px] font-medium leading-5">{isFree ? 'Aucun frais de livraison standard n’est ajouté pour cet article. Les options express ou particulières peuvent rester payantes.' : 'Le montant et le délai sont affichés avant la validation définitive de votre commande.'}</p>
      </div>
      <DetailCard icon={Box} title="Préparation de la commande" tone={tone}>
        La boutique confirme et prépare votre article avant sa remise au transporteur. {product?.delivery_time ? `Le délai estimé communiqué est : ${product.delivery_time}.` : 'Le délai estimé est affiché dans le récapitulatif de commande dès qu’il est disponible.'}
      </DetailCard>
      <DetailCard icon={Truck} title="Expédition et suivi" tone={tone}>
        <CheckList items={[
          'Une confirmation est envoyée dès que la commande est prise en charge.',
          'Le numéro de suivi apparaît dans Mes commandes lorsqu’il est fourni par le transporteur.',
          'L’adresse de livraison ne doit plus être modifiée après l’expédition.',
          'Vérifiez l’état du colis au moment de sa réception.',
        ]} />
      </DetailCard>
      <DetailCard icon={TriangleAlert} title="Retard, perte ou colis endommagé" tone={tone}>
        Contactez d’abord la boutique depuis la commande avec le numéro de suivi et, si nécessaire, des photos. En cas de produit non conforme ou endommagé, les frais de retour ne doivent pas vous être facturés. Si le délai annoncé n’est pas respecté, les recours prévus par le droit de la consommation restent applicables.
      </DetailCard>
    </>
  );
}

function SafetyContent({ product, tone }) {
  const title = product?.title || product?.name || 'Cet article';
  const manufacturer = product?.manufacturer || product?.fabricant || {};
  const euRep = product?.eu_representative || product?.representant_ue || {};
  const isHair = /wig|perruque|lace|cheveux|hair/i.test(`${title} ${product?.category || ''}`);
  return (
    <>
      <div className="rounded-[20px] border border-emerald-100 bg-emerald-50 p-4 text-[12px] font-medium leading-5 text-emerald-950">
        <p className="mb-1 text-[10px] font-black uppercase tracking-[.14em] text-emerald-700">Information importante</p>
        BeautyBook présente les informations transmises par le vendeur. L’absence d’une mention sur cette page ne constitue pas une certification. Consultez toujours l’étiquette, l’emballage et la notice reçue avec le produit.
      </div>
      <DetailCard icon={BadgeCheck} title="Identification et traçabilité" tone={tone}>
        <p><span className="font-black text-slate-900">Produit :</span> {title}</p>
        {product?.vendor && <p><span className="font-black text-slate-900">Vendeur ou marque :</span> {product.vendor}</p>}
        {manufacturer?.name && <p><span className="font-black text-slate-900">Fabricant :</span> {manufacturer.name}</p>}
        {euRep?.name && <p><span className="font-black text-slate-900">Responsable dans l’UE :</span> {euRep.name}</p>}
        {!manufacturer?.name && !euRep?.name && <p>Les coordonnées du fabricant ou de la personne responsable doivent être vérifiées sur l’emballage ou demandées au vendeur avant utilisation.</p>}
      </DetailCard>
      <DetailCard icon={ShieldCheck} title="Précautions d’utilisation" tone={tone}>
        <CheckList items={isHair ? [
          'Éloignez la fibre synthétique des flammes, étincelles et sources de chaleur directe.',
          'N’utilisez un appareil chauffant que si le fabricant l’autorise et indique une température maximale.',
          'Vérifiez les attaches avant chaque utilisation et cessez l’usage en cas d’irritation ou d’inconfort.',
          'Conservez le produit propre, sec et hors de portée des jeunes enfants.',
        ] : [
          'Lisez la notice et les avertissements avant la première utilisation.',
          'Respectez la destination du produit et les conditions d’entretien indiquées.',
          'Cessez l’utilisation en cas de réaction, d’échauffement ou de détérioration anormale.',
          'Gardez l’emballage et la référence du lot pour faciliter tout signalement.',
        ]} />
      </DetailCard>
      <DetailCard icon={Sparkles} title="Sécurité des produits vendus en ligne" tone={tone}>
        Le règlement européen sur la sécurité générale des produits impose que seuls des produits sûrs soient proposés aux consommateurs. L’offre en ligne doit notamment permettre d’identifier le produit, le fabricant ou la personne responsable dans l’Union européenne et les avertissements utiles lorsqu’ils sont requis.
      </DetailCard>
      <DetailCard icon={TriangleAlert} title="Signaler un problème" tone={tone}>
        N’utilisez pas un article présentant un défaut, une odeur inhabituelle, une pièce coupante ou un échauffement anormal. Photographiez le produit et son étiquette, puis contactez la boutique depuis votre commande en précisant la référence et le problème observé.
      </DetailCard>
    </>
  );
}

export default function ProductPolicyDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const { section = 'securite' } = useParams();
  const product = location.state?.product || null;
  const meta = POLICY_META[section] || POLICY_META.securite;
  const tone = TONES[meta.tone];
  const Icon = meta.icon;
  const source = OFFICIAL_LINKS[section] || OFFICIAL_LINKS.securite;

  return (
    <main className="min-h-screen bg-slate-50 pb-12 font-display text-slate-950">
      <header className="sticky top-0 z-20 flex min-h-16 items-center gap-3 border-b border-slate-100 bg-white/95 px-4 backdrop-blur-xl">
        <button type="button" onClick={() => navigate(-1)} aria-label="Retour" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-slate-100 active:scale-95">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="min-w-0"><p className="truncate text-[15px] font-black">{meta.title}</p><p className="truncate text-[10px] font-semibold text-slate-400">Informations produit</p></div>
      </header>

      <div className="mx-auto w-full max-w-2xl px-4 py-4">
        <section className={`relative overflow-hidden rounded-[30px] bg-gradient-to-br ${tone.hero} p-5 text-white shadow-[0_18px_42px_rgba(15,23,42,0.14)]`}>
          <div className="absolute -right-8 -top-8 h-36 w-36 rounded-full bg-white/10" />
          <div className="relative">
            <span className="grid h-12 w-12 place-items-center rounded-[18px] bg-white/20 backdrop-blur"><Icon className="h-6 w-6" /></span>
            <p className="mt-5 text-[10px] font-black uppercase tracking-[.2em] text-white/75">{meta.eyebrow}</p>
            <h1 className="mt-1 text-[27px] font-black tracking-[-0.04em]">{meta.title}</h1>
            <p className="mt-2 max-w-md text-[13px] font-medium leading-6 text-white/85">{meta.intro}</p>
          </div>
        </section>

        {product && <div className="my-4 flex items-center gap-3 rounded-[20px] border border-slate-100 bg-white p-3 shadow-sm">
          <div className={`grid h-10 w-10 shrink-0 place-items-center rounded-2xl ${tone.soft} ${tone.text}`}><PackageCheck className="h-5 w-5" /></div>
          <div className="min-w-0"><p className="text-[10px] font-black uppercase tracking-[.12em] text-slate-400">Concerne ce produit</p><p className="truncate text-[12px] font-black text-slate-900">{product.title || product.name}</p></div>
        </div>}

        <div className="mt-4 space-y-3">
          {section === 'retours' && <ReturnContent product={product} tone={tone} />}
          {section === 'livraison' && <DeliveryContent product={product} tone={tone} />}
          {section !== 'retours' && section !== 'livraison' && <SafetyContent product={product} tone={tone} />}
        </div>

        <a href={source.href} target="_blank" rel="noreferrer" className={`mt-4 flex min-h-14 items-center gap-3 rounded-[20px] border bg-white px-4 ${tone.border}`}>
          <ExternalLink className={`h-5 w-5 shrink-0 ${tone.text}`} />
          <span className="flex-1 text-[11px] font-bold leading-5 text-slate-600">Consulter la source officielle<br /><span className={tone.text}>{source.label}</span></span>
          <ChevronRight className="h-4 w-4 text-slate-300" />
        </a>

        <button type="button" onClick={() => navigate(-1)} className="mt-5 min-h-14 w-full rounded-[20px] bg-slate-950 px-5 text-[13px] font-black uppercase tracking-[.08em] text-white shadow-lg active:scale-[0.99]">
          Retour au produit
        </button>
      </div>
    </main>
  );
}
