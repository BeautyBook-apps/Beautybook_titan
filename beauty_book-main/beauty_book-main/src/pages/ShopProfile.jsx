import BeautyImage from "@/components/ui/BeautyImage";
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ArrowDownUp, ArrowLeft, BadgeCheck, ChevronDown, Grid2X2, Heart,
  List, Mail, MessageCircle, PackageCheck, Search, Share2, ShieldCheck,
  ShoppingBag, ShoppingCart, SlidersHorizontal, Star, Store, Truck, X,
} from "lucide-react";
import { useAuth } from "@/lib/AuthContext";
import { useFollow } from "@/hooks/useFollow";
import { useCartSync } from "@/hooks/useCartSync";
import { supabase } from "@/api/supabaseClient";
import { getShopCatalogStats, getShopIdentity, loadShopCatalog } from "@/lib/shopCatalog";

const FILTERS = [
  { id: "all", label: "Catégories", icon: SlidersHorizontal },
  { id: "offers", label: "Offres", icon: Heart },
  { id: "best", label: "Meilleures ventes", icon: Star },
  { id: "price", label: "Prix", icon: ArrowDownUp },
];

function priceLabel(value) {
  return new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" }).format(Number(value || 0));
}

function ProductRow({ product, onOpen }) {
  const discount = product.oldPrice > product.price
    ? Math.round((1 - product.price / product.oldPrice) * 100)
    : 0;

  return (
    <article className="grid grid-cols-[116px_1fr] gap-3 rounded-3xl bg-white p-2 shadow-[0_10px_30px_rgba(15,23,42,0.06)] ring-1 ring-slate-100">
      <button type="button" onClick={onOpen} className="relative aspect-square overflow-hidden rounded-[20px] bg-slate-100 text-left active:scale-[0.98]">
        {product.image_url ? (
          <BeautyImage src={product.image_url} alt={product.name} className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center"><ShoppingBag className="h-8 w-8 text-slate-300" /></span>
        )}
        {discount > 0 && <span className="absolute left-2 top-2 rounded-full bg-rose-500 px-2 py-1 text-[10px] font-black text-white">-{discount}%</span>}
      </button>
      <div className="flex min-w-0 flex-col py-1 pr-1">
        <p className="text-[10px] font-black uppercase tracking-[0.12em] text-orange-600">{product.category || "Produit"}</p>
        <button type="button" onClick={onOpen} className="mt-1 line-clamp-2 text-left text-[14px] font-extrabold leading-snug text-slate-950">
          {product.name}
        </button>
        {product.reviews_count > 0 && (
          <div className="mt-1 flex items-center gap-1 text-[11px] font-bold text-slate-500">
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>{product.rating.toFixed(1)}</span><span>({product.reviews_count})</span>
          </div>
        )}
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div>
            <p className="text-[17px] font-black tabular-nums text-slate-950">{priceLabel(product.price)}</p>
            {product.oldPrice > product.price && <p className="text-[11px] font-semibold text-slate-400 line-through">{priceLabel(product.oldPrice)}</p>}
          </div>
          <button type="button" onClick={onOpen} className="min-h-11 rounded-full bg-orange-500 px-4 text-[13px] font-black text-white shadow-lg shadow-orange-200 transition active:scale-95">
            Acheter
          </button>
        </div>
      </div>
    </article>
  );
}

function ProductTile({ product, onOpen }) {
  return (
    <article className="overflow-hidden rounded-3xl bg-white shadow-[0_10px_30px_rgba(15,23,42,0.06)] ring-1 ring-slate-100">
      <button type="button" onClick={onOpen} className="block aspect-square w-full overflow-hidden bg-slate-100 active:opacity-80">
        {product.image_url ? <BeautyImage src={product.image_url} alt={product.name} className="h-full w-full object-cover" /> : <span className="flex h-full items-center justify-center"><ShoppingBag className="h-8 w-8 text-slate-300" /></span>}
      </button>
      <div className="p-3">
        <p className="truncate text-[10px] font-black uppercase tracking-wider text-orange-600">{product.category}</p>
        <button type="button" onClick={onOpen} className="mt-1 line-clamp-2 min-h-10 text-left text-[13px] font-extrabold leading-tight text-slate-950">{product.name}</button>
        <div className="mt-2 flex items-center justify-between gap-2">
          <p className="text-[15px] font-black tabular-nums text-slate-950">{priceLabel(product.price)}</p>
          <button type="button" onClick={onOpen} aria-label={`Voir ${product.name}`} className="flex h-11 w-11 items-center justify-center rounded-full bg-orange-500 text-white active:scale-95"><ShoppingCart className="h-4 w-4" /></button>
        </div>
      </div>
    </article>
  );
}

export default function ShopProfile() {
  const navigate = useNavigate();
  const location = useLocation();
  const { vendorSlug } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { cartCount } = useCartSync();
  const stateShop = location.state?.shop;
  const vendorName = searchParams.get("vendor") || stateShop?.name || vendorSlug?.replace(/-/g, " ") || "Boutique BeautyBook";
  const source = searchParams.get("source") || stateShop?.source || "beautybook";
  const ownerId = searchParams.get("owner") || stateShop?.ownerId || "";
  const shop = useMemo(() => stateShop?.vendorKey ? stateShop : getShopIdentity({ ...stateShop, vendor: vendorName, _shopify: source === "shopify", created_by_id: ownerId }), [stateShop, vendorName, source, ownerId]);
  const { followed, loading: followLoading, toggle: toggleFollow, isSelf } = useFollow(shop.email);
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [followers, setFollowers] = useState(0);
  const [mode, setMode] = useState("all");
  const [category, setCategory] = useState("Tout");
  const [query, setQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [priceAsc, setPriceAsc] = useState(true);
  const [view, setView] = useState("list");

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setError("");
    loadShopCatalog(shop)
      .then(items => { if (alive) setProducts(items); })
      .catch(() => { if (alive) setError("Le catalogue de cette boutique est momentanément indisponible."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [shop.ownerId, shop.vendorKey]);

  useEffect(() => {
    if (!shop.email) return;
    supabase.from("user_follow").select("*", { count: "exact", head: true }).eq("followed_email", shop.email)
      .then(({ count }) => setFollowers(Number(count || 0))).catch(() => {});
  }, [shop.email, followed]);

  const stats = useMemo(() => getShopCatalogStats(products), [products]);
  const categories = useMemo(() => ["Tout", ...new Set(products.map(product => product.category).filter(Boolean))], [products]);
  const visibleProducts = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase("fr");
    let result = products.filter(product => {
      const categoryMatches = category === "Tout" || product.category === category;
      const queryMatches = !needle || `${product.name} ${product.category}`.toLocaleLowerCase("fr").includes(needle);
      return categoryMatches && queryMatches;
    });
    if (mode === "offers") result = result.filter(product => product.oldPrice > product.price || product.featured || (product.tags || []).some(tag => /promo|offre|sold/i.test(String(tag))));
    if (mode === "best") result = [...result].sort((a, b) => (b.reviews_count - a.reviews_count) || (b.rating - a.rating) || Number(b.featured) - Number(a.featured));
    if (mode === "price") result = [...result].sort((a, b) => priceAsc ? a.price - b.price : b.price - a.price);
    return result;
  }, [products, category, query, mode, priceAsc]);

  const openProduct = product => navigate(`/produit?id=${encodeURIComponent(product.id)}`, { state: { product } });
  const handleFollow = async () => {
    if (!user) { navigate("/connexion", { state: { redirectTo: location.pathname + location.search } }); return; }
    await toggleFollow();
  };
  const handleMessage = () => navigate(shop.email ? `/messages?to=${encodeURIComponent(shop.email)}&name=${encodeURIComponent(shop.name)}` : "/parametres/contact");
  const handleShare = async () => {
    const data = { title: shop.name, text: `Découvrez la boutique ${shop.name} sur BeautyBook`, url: window.location.href };
    if (navigator.share) await navigator.share(data).catch(() => {});
    else await navigator.clipboard?.writeText(window.location.href).catch(() => {});
  };

  return (
    <main className="min-h-dvh bg-[#f7f8fa] pb-12 font-display text-slate-950">
      <header className="relative overflow-hidden bg-[radial-gradient(circle_at_85%_15%,rgba(45,212,191,0.24),transparent_34%),linear-gradient(145deg,#083b3d,#0f5052)] px-4 pb-20 pt-[max(16px,env(safe-area-inset-top))] text-white">
        <div className="mx-auto flex max-w-3xl items-center gap-2">
          <button type="button" onClick={() => navigate(-1)} aria-label="Retour" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 backdrop-blur active:scale-95"><ArrowLeft className="h-5 w-5" /></button>
          <div className="min-w-0 flex-1"><p className="text-[11px] font-bold uppercase tracking-[0.2em] text-teal-100">BeautyBook</p><h1 className="truncate text-[20px] font-black">Boutique</h1></div>
          <button type="button" onClick={() => setSearchOpen(value => !value)} aria-label="Rechercher" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:scale-95"><Search className="h-5 w-5" /></button>
          <button type="button" onClick={() => navigate("/panier")} aria-label={`Panier, ${cartCount} article(s)`} className="relative flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:scale-95"><ShoppingCart className="h-5 w-5" />{cartCount > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full bg-orange-500 px-1 text-[10px] font-black">{cartCount}</span>}</button>
          <button type="button" onClick={handleShare} aria-label="Partager la boutique" className="flex h-11 w-11 items-center justify-center rounded-full bg-white/10 active:scale-95"><Share2 className="h-5 w-5" /></button>
        </div>
        {searchOpen && <div className="mx-auto mt-4 flex max-w-3xl items-center gap-2 rounded-2xl bg-white px-3 text-slate-950 shadow-xl"><Search className="h-4 w-4 text-slate-400" /><input value={query} onChange={event => setQuery(event.target.value)} autoFocus aria-label="Rechercher dans cette boutique" placeholder="Rechercher un produit…" className="h-12 min-w-0 flex-1 bg-transparent text-base outline-none" /><button type="button" onClick={() => { setQuery(""); setSearchOpen(false); }} aria-label="Fermer la recherche" className="flex h-11 w-11 items-center justify-center"><X className="h-4 w-4" /></button></div>}
      </header>

      <section className="relative z-10 mx-auto -mt-14 max-w-3xl px-4" aria-labelledby="shop-name">
        <div className="rounded-[28px] bg-white p-4 shadow-[0_18px_50px_rgba(15,23,42,0.12)] ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-teal-50 ring-1 ring-teal-100">
              {shop.logo ? <BeautyImage src={shop.logo} alt={`Logo ${shop.name}`} className="h-full w-full object-cover" /> : <span className="text-2xl font-black text-teal-800">{shop.name.charAt(0).toUpperCase()}</span>}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5"><h2 id="shop-name" className="truncate text-[20px] font-black">{shop.name}</h2>{shop.verified && <BadgeCheck className="h-5 w-5 shrink-0 fill-teal-600 text-white" aria-label="Boutique vérifiée" />}</div>
              <p className="mt-1 flex items-center gap-1 text-[12px] font-bold text-slate-500">{stats.rating > 0 ? <><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" /> {stats.rating.toFixed(1)} · {stats.reviewCount} avis</> : "Boutique partenaire BeautyBook"}</p>
            </div>
            {!isSelf && <button type="button" onClick={handleFollow} disabled={followLoading || !shop.email} className={`min-h-11 rounded-full px-5 text-[13px] font-black transition active:scale-95 disabled:opacity-50 ${followed ? "bg-slate-100 text-slate-700" : "bg-orange-500 text-white shadow-lg shadow-orange-200"}`}>{followLoading ? "…" : followed ? "Suivi" : "Suivre"}</button>}
          </div>
          <div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl bg-slate-50 py-3 text-center">
            <div><p className="text-[16px] font-black tabular-nums">{stats.productCount}</p><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Produits</p></div>
            <div><p className="text-[16px] font-black tabular-nums">{stats.reviewCount}</p><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Avis</p></div>
            <div><p className="text-[16px] font-black tabular-nums">{followers}</p><p className="text-[10px] font-bold uppercase tracking-wide text-slate-500">Abonnés</p></div>
          </div>
          <button type="button" onClick={handleMessage} className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-white text-[13px] font-black text-slate-800 active:bg-slate-50"><MessageCircle className="h-4 w-4" /> Message</button>
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pt-5" aria-label="Filtres du catalogue">
        <div className="flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none]">
          {FILTERS.map(filter => {
            const Icon = filter.icon;
            const active = mode === filter.id;
            return <button key={filter.id} type="button" onClick={() => { if (filter.id === "price" && active) setPriceAsc(value => !value); setMode(filter.id); }} className={`flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-[12px] font-black transition active:scale-95 ${active ? "bg-slate-950 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}><Icon className="h-4 w-4" />{filter.label}{filter.id === "price" && active ? (priceAsc ? " ↑" : " ↓") : ""}{filter.id === "all" && <ChevronDown className="h-3.5 w-3.5" />}</button>;
          })}
        </div>
        <div className="mt-2 flex gap-2 overflow-x-auto pb-2 [scrollbar-width:none]">
          {categories.map(item => <button key={item} type="button" onClick={() => setCategory(item)} className={`min-h-10 shrink-0 rounded-full px-4 text-[12px] font-extrabold ${category === item ? "bg-orange-500 text-white" : "bg-orange-50 text-orange-800"}`}>{item}</button>)}
        </div>
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-8 pt-4" aria-labelledby="catalog-title">
        <div className="mb-3 flex items-center justify-between gap-3"><div><h2 id="catalog-title" className="text-[18px] font-black">{mode === "offers" ? "Offres de la boutique" : mode === "best" ? "Meilleures ventes" : "Tous les produits"}</h2><p className="text-[12px] font-semibold text-slate-500">{visibleProducts.length} résultat{visibleProducts.length > 1 ? "s" : ""}</p></div><div className="flex rounded-xl bg-white p-1 ring-1 ring-slate-200"><button type="button" onClick={() => setView("list")} aria-label="Affichage liste" className={`flex h-10 w-10 items-center justify-center rounded-lg ${view === "list" ? "bg-slate-950 text-white" : "text-slate-500"}`}><List className="h-4 w-4" /></button><button type="button" onClick={() => setView("grid")} aria-label="Affichage grille" className={`flex h-10 w-10 items-center justify-center rounded-lg ${view === "grid" ? "bg-slate-950 text-white" : "text-slate-500"}`}><Grid2X2 className="h-4 w-4" /></button></div></div>
        {loading ? <div className="space-y-3" role="status" aria-label="Chargement des produits">{[1,2,3].map(item => <div key={item} className="h-36 animate-pulse rounded-3xl bg-slate-200" />)}</div> : error ? <div role="alert" className="rounded-3xl bg-red-50 p-5 text-[14px] font-bold text-red-700">{error}<button type="button" onClick={() => window.location.reload()} className="mt-3 block min-h-11 rounded-xl bg-red-600 px-4 text-white">Réessayer</button></div> : visibleProducts.length ? <div className={view === "grid" ? "grid grid-cols-2 gap-3" : "space-y-3"}>{visibleProducts.map(product => view === "grid" ? <ProductTile key={product.id} product={product} onOpen={() => openProduct(product)} /> : <ProductRow key={product.id} product={product} onOpen={() => openProduct(product)} />)}</div> : <div className="rounded-3xl bg-white p-8 text-center ring-1 ring-slate-100"><Store className="mx-auto h-10 w-10 text-slate-300" /><p className="mt-3 text-[15px] font-black">Aucun produit trouvé</p><p className="mt-1 text-[13px] text-slate-500">Modifiez le filtre ou votre recherche.</p><button type="button" onClick={() => { setMode("all"); setCategory("Tout"); setQuery(""); }} className="mt-4 min-h-11 rounded-full bg-orange-500 px-5 text-[13px] font-black text-white">Voir tout le catalogue</button></div>}
      </section>

      <section className="mx-auto max-w-3xl px-4 pb-8" aria-labelledby="about-shop">
        <div className="rounded-[28px] bg-white p-5 ring-1 ring-slate-100">
          <p className="text-[10px] font-black uppercase tracking-[0.18em] text-orange-600">À propos</p>
          <h2 id="about-shop" className="mt-1 text-[18px] font-black">Achetez auprès de {shop.name}</h2>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-600">Découvrez le catalogue de cette boutique partenaire. Les prix, disponibilités et produits affichés ici sont synchronisés avec ceux de la fiche produit.</p>
          <div className="mt-5 grid grid-cols-2 gap-3">
            {[{ icon: ShieldCheck, title: "Paiement sécurisé", text: "Transactions protégées" }, { icon: Truck, title: "Livraison suivie", text: "Délais indiqués par produit" }, { icon: PackageCheck, title: "Retours encadrés", text: "Conditions accessibles avant achat" }, { icon: Mail, title: "Contact direct", text: "Échangez avec la boutique" }].map(({ icon: Icon, title, text }) => <div key={title} className="rounded-2xl bg-slate-50 p-3"><Icon className="h-5 w-5 text-teal-700" /><p className="mt-2 text-[12px] font-black">{title}</p><p className="mt-0.5 text-[11px] leading-snug text-slate-500">{text}</p></div>)}
          </div>
        </div>
      </section>
    </main>
  );
}
