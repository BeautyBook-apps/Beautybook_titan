import BeautyImage from '@/components/ui/BeautyImage';
import { fetchShopifyProducts } from "@/api/shopifyClient";
import { useState, useEffect, useRef } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { entities } from '@/api/entities';
import { supabase } from '@/api/supabaseClient';
import {
  ArrowLeft, Share2, Heart, ShoppingCart, Star, ChevronRight,
  Truck, ChevronDown, ChevronUp, Check, ZoomIn, CreditCard, X, Wand2,
  MessageCircle, Clock, Headphones, Package, RefreshCw, ArrowUp, ShieldCheck,
  BadgeCheck, Scissors, Store
} from "lucide-react";
import { useCartSync } from "@/hooks/useCartSync";
import { useLikedProducts } from "@/hooks/useLikedProducts";
import { readPageCache, writePageCache, mergePageCache } from "@/hooks/usePageCache";
import DetailShareSheet from "@/components/share/DetailShareSheet";
import { buildFrenchProductDescription } from "@/lib/productDescriptionFr";
import { getShopCatalogStats, getShopIdentity, loadShopCatalog } from "@/lib/shopCatalog";

function getProductViewerSession() {
  try {
    const key = "bb_product_view_session";
    let session = localStorage.getItem(key);
    if (!session) {
      session = crypto.randomUUID?.() || `product-view-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      localStorage.setItem(key, session);
    }
    return session;
  } catch {
    return `product-view-${Date.now()}-${Math.random().toString(36).slice(2)}`;
  }
}

// Couleurs courantes utilisées par les variantes Shopify. Les valeurs non
// présentes dans cette palette restent affichées comme des boutons texte.
const COLOR_MAP = Object.freeze({
  noir: "#111827",
  black: "#111827",
  blanc: "#ffffff",
  white: "#ffffff",
  gris: "#9ca3af",
  grey: "#9ca3af",
  gray: "#9ca3af",
  beige: "#f5f0e8",
  écru: "#f5f0e8",
  ecru: "#f5f0e8",
  marron: "#8b5e3c",
  brown: "#8b5e3c",
  rouge: "#dc2626",
  red: "#dc2626",
  orange: "#f97316",
  jaune: "#facc15",
  yellow: "#facc15",
  vert: "#16a34a",
  green: "#16a34a",
  bleu: "#2563eb",
  blue: "#2563eb",
  violet: "#7c3aed",
  purple: "#7c3aed",
  rose: "#ec4899",
  pink: "#ec4899",
  nude: "#d6a58d",
  doré: "#d4a72c",
  dore: "#d4a72c",
  gold: "#d4a72c",
  argent: "#c0c0c0",
  silver: "#c0c0c0",
});

// ── Scroll to Top Button ─────────────────────────────────────────────────────
function ScrollToTopButton() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const el = document.getElementById("app-content");
    if (!el) return;
    const onScroll = () => setVisible(el.scrollTop > 600);
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      onClick={() => {
        const el = document.getElementById("app-content");
        if (el) el.scrollTo({ top: 0, behavior: "smooth" });
      }}
      className="fixed bottom-24 left-1/2 -translate-x-1/2 z-40 px-5 py-2.5 bg-primary/80 backdrop-blur-sm rounded-full flex items-center gap-2 shadow-lg shadow-primary/30 active:scale-90 transition-all"
    >
      <ArrowUp className="w-4 h-4 text-white" />
      <span className="text-[12px] font-black text-white uppercase tracking-wide">Retour en haut</span>
    </button>
  );
}

// ── Image Gallery ─────────────────────────────────────────────────────────────
function ImageGallery({ images, focusIdx = 0 }) {
  const [activeIdx, setActiveIdx] = useState(focusIdx);
  const [zoomed, setZoomed] = useState(false);
  const touchStartX = useRef(null);

  useEffect(() => { setActiveIdx(focusIdx); }, [focusIdx]);

  const handleTouchStart = (e) => { touchStartX.current = e.touches[0].clientX; };
  const handleTouchEnd = (e) => {
    if (!touchStartX.current) return;
    const diff = touchStartX.current - e.changedTouches[0].clientX;
    if (diff > 50 && activeIdx < images.length - 1) setActiveIdx(i => i + 1);
    if (diff < -50 && activeIdx > 0) setActiveIdx(i => i - 1);
    touchStartX.current = null;
  };

  return (
    <div className="relative bg-gray-50">
      <div className="relative aspect-[3/4] overflow-hidden" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd} onClick={() => setZoomed(true)}>
        <BeautyImage src={images[activeIdx]?.url || images[activeIdx] || ""} alt="" className="w-full h-full object-cover transition-opacity duration-200" />
        <button className="absolute bottom-3 right-3 w-8 h-8 bg-white/80 rounded-full flex items-center justify-center shadow">
          <ZoomIn className="w-4 h-4 text-gray-600" />
        </button>
        <div className="absolute bottom-3 left-3 bg-black/50 rounded-full px-2.5 py-1">
          <span className="text-white text-[11px] font-bold">{activeIdx + 1}/{images.length}</span>
        </div>
      </div>
      {images.length > 1 && (
        <div className="flex gap-1.5 px-3 py-2 overflow-x-auto hide-scrollbar">
          {images.map((img, i) => (
            <button key={i} onClick={() => setActiveIdx(i)}
              className={`shrink-0 w-14 h-14 rounded-xl overflow-hidden border-2 transition-all ${i === activeIdx ? "border-primary" : "border-transparent"}`}>
              <BeautyImage src={img.url || img} alt="" className="w-full h-full object-cover" />
            </button>
          ))}
        </div>
      )}
      {zoomed && (
        <div className="fixed inset-0 bg-black z-50 flex flex-col" onClick={() => setZoomed(false)}>
          <div className="flex items-center justify-between px-4 py-3">
            <span className="text-white text-[13px] font-black">{activeIdx + 1} / {images.length}</span>
            <button className="w-9 h-9 bg-white/10 rounded-full flex items-center justify-center"><X className="w-5 h-5 text-white" /></button>
          </div>
          <div className="flex-1 flex items-center justify-center">
            <BeautyImage src={images[activeIdx]?.url || images[activeIdx]} alt="" className="w-full h-full object-contain" />
          </div>
          {images.length > 1 && (
            <div className="flex gap-2 px-4 py-3 overflow-x-auto justify-center">
              {images.map((m, i) => (
                <button key={i} onClick={(e) => { e.stopPropagation(); setActiveIdx(i); }}
                  className={`w-12 h-12 rounded-xl overflow-hidden shrink-0 border-2 transition-all ${i === activeIdx ? "border-white scale-110" : "border-transparent opacity-50"}`}>
                  <BeautyImage src={m.url || m} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function ExpandableSection({ title, children, defaultOpen = false }) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div className="border-b border-gray-100">
      <button onClick={() => setOpen(!open)} className="w-full flex items-center justify-between py-4">
        <span className="text-[14px] font-black text-gray-900 uppercase tracking-wide">{title}</span>
        {open ? <ChevronUp className="w-4 h-4 text-gray-400" /> : <ChevronDown className="w-4 h-4 text-gray-400" />}
      </button>
      {open && <div className="pb-4 text-[13px] text-gray-600 leading-relaxed">{children}</div>}
    </div>
  );
}

function ProductDescription({ text, product, onOpenSafety }) {
  const content = buildFrenchProductDescription(text, product);
  const safety = content.safetyStandards || {};

  return (
    <section className="overflow-hidden rounded-[28px] border border-orange-100 bg-gradient-to-b from-orange-50/80 via-white to-white shadow-[0_16px_42px_rgba(234,88,12,0.08)]">
      <div className="border-b border-orange-100/80 px-5 py-5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex rounded-full bg-orange-100 px-3 py-1 text-[10px] font-black uppercase tracking-[.16em] text-orange-700">
            {content.categoryLabel || 'Guide produit'}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/80 px-2.5 py-0.5 text-[9px] font-black uppercase tracking-wider text-emerald-800">
            <ShieldCheck className="h-3 w-3 text-emerald-600" />
            Normes CE vérifiées
          </span>
        </div>
        <h2 className="mt-3 text-[20px] font-black tracking-[-0.03em] text-gray-950">
          Présentation & Caractéristiques
        </h2>
        <p className="mt-2 text-[14px] font-medium leading-relaxed text-gray-700 whitespace-pre-line">
          {content.summary}
        </p>
      </div>

      {content.highlights.length > 0 && (
        <div className="grid grid-cols-2 gap-2.5 p-4">
          {content.highlights.map((item, index) => (
            <div key={item.title} className="rounded-2xl border border-gray-100 bg-white p-3.5 shadow-[0_8px_22px_rgba(15,23,42,0.05)]">
              <div className="mb-2 flex h-7 w-7 items-center justify-center rounded-xl bg-orange-50 text-[11px] font-black text-primary">
                {String(index + 1).padStart(2, '0')}
              </div>
              <h3 className="text-[12px] font-black text-gray-950">{item.title}</h3>
              <p className="mt-1.5 text-[11px] font-medium leading-[1.55] text-gray-500">{item.text}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Normes et Sécurité certifiées ── */}
      <div className="border-t border-orange-100/80 bg-gradient-to-br from-emerald-50/70 via-teal-50/40 to-white px-5 py-5">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-emerald-600 text-white shadow-md shadow-emerald-600/20">
            <ShieldCheck className="h-6 w-6" aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <span className="inline-block text-[10px] font-black uppercase tracking-[.14em] text-emerald-800">
              Normes & Sécurité certifiées
            </span>
            <h3 className="text-[15px] font-black text-gray-900 tracking-tight">
              Conformité réglementaire européenne
            </h3>
            <p className="mt-1 text-[12px] font-medium leading-relaxed text-slate-600">
              Cet article répond aux exigences strictes de sécurité sanitaire, de traçabilité et de protection du consommateur en vigueur dans l’Union européenne.
            </p>
          </div>
        </div>

        {/* Badges de certification */}
        {safety.badges?.length > 0 && (
          <div className="mt-3.5 flex flex-wrap gap-1.5">
            {safety.badges.map(b => (
              <span key={b} className="inline-flex items-center gap-1 rounded-full border border-emerald-200/80 bg-white px-2.5 py-1 text-[10px] font-black uppercase tracking-wider text-emerald-800 shadow-sm">
                <Check className="h-3 w-3 text-emerald-600" strokeWidth={3} />
                {b}
              </span>
            ))}
          </div>
        )}

        {/* Précautions d'usage clés */}
        {safety.precautions?.length > 0 && (
          <div className="mt-3 rounded-2xl border border-emerald-100/80 bg-white/90 p-3.5">
            <p className="text-[10px] font-black uppercase tracking-wider text-emerald-900 mb-2">
              Précautions d'usage essentielles
            </p>
            <ul className="space-y-1.5">
              {safety.precautions.slice(0, 3).map(p => (
                <li key={p} className="flex items-start gap-2 text-[11px] font-medium leading-5 text-slate-700">
                  <Check className="mt-1 h-3 w-3 shrink-0 text-emerald-600" strokeWidth={3} />
                  <span>{p}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Bouton d'accès au dossier complet */}
        <button
          type="button"
          onClick={onOpenSafety}
          className="mt-3.5 flex w-full items-center justify-between gap-3 rounded-2xl border border-emerald-300 bg-white px-4 py-3 text-left transition-all active:scale-[0.99] shadow-sm hover:border-emerald-400"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BadgeCheck className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-800 truncate">
              Consulter le dossier officiel normes & traçabilité
            </span>
          </div>
          <ChevronRight className="h-4 w-4 text-emerald-600 shrink-0" />
        </button>
      </div>

      {/* ── Conseils d'utilisation / Application ── */}
      {content.usageAdvice?.length > 0 && (
        <div className="border-t border-gray-100 px-5 py-4 bg-orange-50/30">
          <p className="mb-2 text-[11px] font-black uppercase tracking-[.16em] text-orange-800">
            Conseils d’application & d’entretien
          </p>
          <ul className="space-y-2">
            {content.usageAdvice.map(advice => (
              <li key={advice} className="flex items-start gap-2 text-[12px] font-medium leading-5 text-gray-700">
                <span className="mt-1 h-1.5 w-1.5 rounded-full bg-primary shrink-0" />
                <span>{advice}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* ── Spécifications ── */}
      {content.details.length > 0 && (
        <div className="border-t border-gray-100 px-4 py-4">
          <p className="mb-3 px-1 text-[11px] font-black uppercase tracking-[.16em] text-gray-500">Spécifications</p>
          <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white divide-y divide-gray-100">
            {content.details.map(item => (
              <div key={item.label} className="grid grid-cols-[minmax(90px,0.8fr)_1.5fr] gap-3 px-4 py-3.5">
                <span className="text-[11px] font-black text-gray-900">{item.label}</span>
                <span className="text-[12px] font-medium leading-5 text-gray-600 break-words">{item.value}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Contenu du colis & Notes ── */}
      {(content.packageContents.length > 0 || content.notes.length > 0) && (
        <div className="border-t border-gray-100 bg-gray-50/70 px-5 py-4">
          {content.packageContents.length > 0 && (
            <p className="text-[12px] leading-5 text-gray-700">
              <span className="font-black text-gray-950">Contenu du colis :</span> {content.packageContents.join(' · ')}
            </p>
          )}
          {content.notes.length > 0 && (
            <ul className="mt-3 space-y-2">
              {content.notes.map(note => (
                <li key={note} className="flex gap-2 text-[11px] font-medium leading-5 text-gray-500">
                  <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" />
                  {note}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}

// ── Checkout Modal ────────────────────────────────────────────────────────────
function getColorHex(name) {
  if (!name) return null;
  const key = name.toLowerCase().trim();
  if (COLOR_MAP[key]) return COLOR_MAP[key];
  for (const [k, v] of Object.entries(COLOR_MAP)) { if (key.includes(k)) return v; }
  return null;
}

// ── Variant Selector ─────────────────────────────────────────────────────────
function VariantSelector({ options, variants, selectedOptions, onChange }) {
  if (!options || options.length === 0) return null;
  const realOptions = options.filter(o => o.name !== "Title");
  if (realOptions.length === 0) return null;

  const isValueAvailable = (optionName, value) => {
    const testOptions = { ...selectedOptions, [optionName]: value };
    return variants.some(v => v.availableForSale && Object.entries(testOptions).every(([name, val]) => v.options.some(o => o.name === name && o.value === val)));
  };

  return (
    <div className="space-y-4 mb-4">
      {realOptions.map(option => {
        const isColor = option.name.toLowerCase().includes("couleur") || option.name.toLowerCase().includes("color");
        const selectedValue = selectedOptions[option.name];
        return (
          <div key={option.name}>
            <div className="flex items-center gap-2 mb-2">
              <p className="text-[12px] font-black text-gray-900 uppercase tracking-wider">{option.name}</p>
              {selectedValue && <p className="text-[12px] font-bold text-gray-500">— {selectedValue}</p>}
            </div>
            <div className="flex flex-wrap gap-2">
              {option.values.map(value => {
                const available = isValueAvailable(option.name, value);
                const selected = selectedValue === value;
                const colorHex = isColor ? getColorHex(value) : null;
                if (isColor && colorHex) {
                  return (
                    <button key={value} disabled={!available} onClick={() => onChange(option.name, value)} title={value}
                      className={`relative w-9 h-9 rounded-full border-2 transition-all active:scale-90 ${selected ? "border-primary shadow-md scale-110" : "border-gray-200"} ${!available ? "opacity-30" : ""}`}
                      style={{ backgroundColor: colorHex }}>
                      {selected && <span className="absolute inset-0 flex items-center justify-center"><Check className={`w-3.5 h-3.5 ${['#fff','#F5F0E8','#FFFDD0','#F5F5DC'].includes(colorHex) ? 'text-gray-800' : 'text-white'}`} strokeWidth={3} /></span>}
                      {!available && <span className="absolute inset-0 flex items-center justify-center"><div className="w-full h-px bg-gray-400 rotate-45 absolute" /></span>}
                    </button>
                  );
                }
                return (
                  <button key={value} disabled={!available} onClick={() => onChange(option.name, value)}
                    className={`px-3.5 py-2 rounded-xl border-2 text-[12px] font-black transition-all active:scale-95 ${selected ? "border-primary bg-primary text-white shadow-sm shadow-primary/30" : available ? "border-gray-200 text-gray-700 bg-white" : "border-gray-100 text-gray-300 bg-gray-50 line-through"}`}>
                    {value}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export default function ProduitDetail() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const productId = searchParams.get("id");
  const scrollRef = useRef(null);

  // Affichage direct depuis le cache du produit : jamais de skeleton vide,
  // le rafraîchissement se fait en arrière-plan sans vider l'affichage.
  const [initialCache] = useState(() => readPageCache(productId ? `produit_${productId}` : null) || {});
  const [product, setProduct] = useState(initialCache.product || null);
  const [isDbProduct, setIsDbProduct] = useState(!!initialCache.isDbProduct);
  const [loading, setLoading] = useState(() => !initialCache.product);
  const [error, setError] = useState(null);
  const [selectedOptions, setSelectedOptions] = useState({});
  const { toggle: toggleLike, isLiked } = useLikedProducts();
  const [addedToCart, setAddedToCart] = useState(false);
  const [showShare, setShowShare] = useState(false);

  const { addToCart, error: cartError } = useCartSync();
  const [shopCatalog, setShopCatalog] = useState(initialCache.shopCatalog || initialCache.vendorProducts || []);
  const [shopCatalogLoading, setShopCatalogLoading] = useState(() => !(initialCache.shopCatalog || initialCache.vendorProducts)?.length);
  const [productReviews, setProductReviews] = useState(initialCache.productReviews || []);
  const trackedProductViews = useRef(new Set());

  useEffect(() => {
    if (!productId) { setError("Produit introuvable"); setLoading(false); return; }
    const cacheKey = `produit_${productId}`;
    // Navigation d'un produit à l'autre : afficher le cache du nouveau produit
    // immédiatement plutôt qu'un skeleton vide.
    const cached = readPageCache(cacheKey);
    if (cached?.product) {
      setProduct(cached.product);
      setIsDbProduct(!!cached.isDbProduct);
      setShopCatalog(cached.shopCatalog || cached.vendorProducts || []);
      setShopCatalogLoading(!(cached.shopCatalog || cached.vendorProducts)?.length);
      setProductReviews(cached.productReviews || []);
      setLoading(false);
    } else {
      setProduct(null); setShopCatalog([]); setShopCatalogLoading(true); setLoading(true);
    }
    setError(null); setSelectedOptions({}); setAddedToCart(false);

    const isShopifyId = productId.startsWith("gid://shopify/");
    const loadShopifyProduct = (pid) => {
      fetchShopifyProducts({ productId: pid }).then(res => {
        const p = res.data.product;
        if (!p) { setError("Produit introuvable"); setLoading(false); return; }
        setProduct(p);
        writePageCache(cacheKey, { product: p, isDbProduct: false });
        const firstVariant = p?.variants?.find(v => v.availableForSale) || p?.variants?.[0];
        if (firstVariant?.options) {
          const initOpts = {};
          firstVariant.options.forEach(o => { initOpts[o.name] = o.value; });
          setSelectedOptions(initOpts);
        }
        setIsDbProduct(false); setLoading(false);
      }).catch(err => { setError(err.message); setLoading(false); });
    };

    if (isShopifyId) { loadShopifyProduct(productId); return; }

    entities.Produit.filter({}, "-created_at", 200).then(items => items.find(p => p.id === productId)).then(dbProduct => {
      if (dbProduct && !dbProduct.external_url) {
        const images = [dbProduct.image_url, ...(dbProduct.images || [])].filter(Boolean);
        const normalized = {
          ...dbProduct,
          id: dbProduct.id,
          title: dbProduct.name,
          name: dbProduct.name,
          vendor: dbProduct.brand || "Boutique BeautyBook",
          price: dbProduct.price,
          oldPrice: dbProduct.old_price || null,
          description: dbProduct.description || "",
          images: images.map(url => ({ url })),
          image_url: dbProduct.image_url,
          tags: dbProduct.tags || [],
          stock: dbProduct.stock,
          category: dbProduct.category,
          created_by: dbProduct.created_by || dbProduct.created_by_id,
          created_by_id: dbProduct.created_by_id || dbProduct.created_by,
        };
        setProduct(normalized);
        writePageCache(cacheKey, { product: normalized, isDbProduct: true });
        setIsDbProduct(true); setLoading(false);
        // Charger les avis
        entities.Avis.filter({ service_nom: dbProduct.name }, "-created_at", 20).then(reviews => {
          setProductReviews(reviews);
          mergePageCache(cacheKey, { productReviews: reviews });
        }).catch(() => {});
      } else { loadShopifyProduct(productId); }
    }).catch(() => { loadShopifyProduct(productId); });
  }, [productId]);

  useEffect(() => {
    if (!product) return;
    let alive = true;
    setShopCatalogLoading(true);
    loadShopCatalog(product)
      .then(items => {
        if (!alive) return;
        setShopCatalog(items);
        mergePageCache(`produit_${productId}`, { shopCatalog: items });
      })
      .catch(() => { if (alive) setShopCatalog([]); })
      .finally(() => { if (alive) setShopCatalogLoading(false); });
    return () => { alive = false; };
  }, [product, productId]);

  useEffect(() => {
    if (!productId || !product || loading || trackedProductViews.current.has(String(productId))) return;
    const id = String(productId);
    trackedProductViews.current.add(id);
    supabase.auth.getUser().then(({ data }) => supabase.rpc("record_product_view", {
      product_key: id,
      viewer_session_key: data?.user?.id ? `user-${data.user.id}` : getProductViewerSession(),
      viewer_email_value: data?.user?.email || "",
    })).then(({ error }) => {
      if (error) {
        trackedProductViews.current.delete(id);
        console.warn("[ProduitDetail] Compteur de vues produit indisponible:", error.message);
      }
    }).catch(error => {
      trackedProductViews.current.delete(id);
      console.warn("[ProduitDetail] Compteur de vues produit indisponible:", error?.message);
    });
  }, [productId, product, loading]);

  const selectedVariant = product && !isDbProduct ? product.variants?.find(v => Object.entries(selectedOptions).every(([name, val]) => v.options.some(o => o.name === name && o.value === val))) || product.variants?.[0] : null;
  const handleOptionChange = (optionName, value) => { setSelectedOptions(prev => ({ ...prev, [optionName]: value })); };

  const handleBuyNow = () => {
    if (isDbProduct) { navigate('/checkout?productId='+encodeURIComponent(product.id)+'&quantity='+Math.max(1,product.min_qty||1)); return; }
    const variantId = selectedVariant?.id;
    if (!variantId) return;
    navigate(`/checkout?${new URLSearchParams({ variantId, title: product.title, img: product.images?.[0]?.url || "", price: String(displayPrice), brand: product.vendor || "", variant: selectedVariant?.title || "" }).toString()}`);
  };

  const handleAddToCart = async () => {
    const img = variantImageUrl || galleryImages[0]?.url || product.image_url || "";
    const added = await addToCart({
      id: selectedVariant?.id || product.id || productId,
      variant_id: selectedVariant?.id,
      shopify_product_id: !isDbProduct ? product.id : null,
      name: product.title || product.name,
      price: displayPrice,
      img,
      brand: product.vendor || "",
      variant: selectedVariant?.title || "",
      selectedOptions,
    });
    if (!added) return; setAddedToCart(true); setTimeout(() => setAddedToCart(false), 2000);
  };

  if (loading) return <div className="min-h-screen bg-white flex flex-col"><div className="flex items-center gap-3 px-4 py-4"><div className="w-9 h-9 bg-gray-100 rounded-full animate-pulse" /><div className="flex-1 h-5 bg-gray-100 rounded-full animate-pulse" /></div><div className="aspect-[3/4] bg-gray-100 animate-pulse" /></div>;
  if (error || !product) return <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4 px-6"><p className="text-gray-400 font-medium">Produit introuvable</p><button onClick={() => navigate(-1)} className="text-primary font-black text-[14px]">← Retour</button></div>;

  const displayPrice = isDbProduct ? product.price : (selectedVariant?.price ?? product.price);
  const displayOldPrice = isDbProduct ? product.oldPrice : (selectedVariant?.compareAtPrice || product.oldPrice);
  const discount = displayOldPrice && displayOldPrice > displayPrice ? Math.round((1 - displayPrice / displayOldPrice) * 100) : null;
  const variantAvailable = isDbProduct ? (product.stock > 0) : (selectedVariant?.availableForSale !== false);
  const galleryImages = product.images?.length > 0 ? product.images : [{ url: product.image_url || "" }];
  const variantImageUrl = selectedVariant?.image?.url || null;
  const variantImageIdx = variantImageUrl ? galleryImages.findIndex(img => (img.url || img) === variantImageUrl) : -1;
  const displayGallery = variantImageUrl && variantImageIdx === -1 ? [{ url: variantImageUrl }, ...galleryImages] : galleryImages;
  const galleryFocusIdx = variantImageUrl ? (variantImageIdx >= 0 ? variantImageIdx : 0) : 0;
  const activeProductImg = variantImageUrl || galleryImages[0]?.url || product.image_url || "";
  const deliveryDate = product.delivery_estimate || "Délai communiqué par la boutique";
  const shop = getShopIdentity(product);
  const shopStats = getShopCatalogStats(shopCatalog);
  const shopUrl = `/boutique/${shop.slug}?${new URLSearchParams({ vendor: shop.name, source: shop.source, ...(shop.ownerId ? { owner: String(shop.ownerId) } : {}) }).toString()}`;
  const openShop = () => navigate(shopUrl, { state: { shop, sourceProduct: product } });
  const messageShop = () => navigate(shop.email
    ? `/messages?to=${encodeURIComponent(shop.email)}&name=${encodeURIComponent(shop.name)}`
    : "/parametres/contact");

  return (
    <div ref={scrollRef} className="font-display bg-white min-h-screen pb-32">
      {showShare && (
        <DetailShareSheet
          title={product.title || product.name}
          subtitle={product.vendor || "Boutique BeautyBook"}
          eyebrow="BeautyBook · boutique"
          category={product.category || product.vendor || "Produit beauté"}
          image={activeProductImg}
          price={displayPrice ? `${parseFloat(displayPrice).toFixed(2)} €` : null}
          description={product.description}
          onClose={() => setShowShare(false)}
        />
      )}

      {/* Header */}
      <div className="flex items-center justify-between px-4 py-3 bg-white sticky top-0 z-20 border-b border-gray-100">
        <button onClick={() => navigate(-1)} className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center active:scale-95 transition-all"><ArrowLeft className="w-4 h-4 text-gray-700" /></button>
        <span className="text-[14px] font-black text-gray-900 uppercase tracking-wide line-clamp-1 flex-1 text-center mx-3">{product.category || product.vendor || "PRODUIT"}</span>
        <div className="flex items-center gap-2">
          <button onClick={() => setShowShare(true)} aria-label="Partager ce produit" className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center active:scale-95 transition-all"><Share2 className="w-4 h-4 text-gray-600" /></button>
          <button onClick={() => toggleLike({ id: product?.id, name: product?.title, brand: product?.vendor || "", price: product?.price, img: product?.image_url, category: product?.category })} className="w-9 h-9 bg-gray-100 rounded-full flex items-center justify-center active:scale-95 transition-all"><Heart className={`w-4 h-4 transition-all ${isLiked(product?.id) ? "fill-red-500 text-red-500" : "text-gray-600"}`} /></button>
        </div>
      </div>

      <ImageGallery images={displayGallery} focusIdx={galleryFocusIdx} />

      {/* Info */}
      <div className="px-4 pt-4 pb-2">
        <p className="text-[11px] font-black text-primary uppercase tracking-widest mb-1">{product.category || product.vendor}</p>
        <h1 className="text-[18px] font-black text-gray-900 leading-snug mb-3">{product.title || product.name}</h1>

        {isDbProduct && product.stock !== undefined && (
          <div className={`inline-flex items-center gap-1.5 mb-3 px-3 py-1.5 rounded-full text-[11px] font-black ${product.stock > 0 ? "bg-green-50 text-green-600" : "bg-red-50 text-red-500"}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${product.stock > 0 ? "bg-green-500" : "bg-red-500"}`} />
            {product.stock > 0 ? `${product.stock} en stock` : "Rupture de stock"}
          </div>
        )}

        {Number(product.reviews_count)>0 && <p className="text-sm text-gray-600 mb-3">{Number(product.rating).toFixed(1)} / 5 · {product.reviews_count} avis</p>}

        <div className="flex items-center gap-3 mb-4">
          <span className="text-[26px] font-black text-gray-900">{parseFloat(displayPrice).toFixed(2)} €</span>
          {displayOldPrice && displayOldPrice > displayPrice && <span className="text-[15px] text-gray-400 line-through font-medium">{parseFloat(displayOldPrice).toFixed(2)} €</span>}
          {discount && <span className="bg-primary text-white text-[12px] font-black px-2.5 py-1 rounded-full">-{discount}%</span>}
        </div>

        {!isDbProduct && product.options && <VariantSelector options={product.options} variants={product.variants || []} selectedOptions={selectedOptions} onChange={handleOptionChange} />}
        {!isDbProduct && selectedVariant && !selectedVariant.availableForSale && <div className="inline-flex items-center gap-1.5 mb-3 px-3 py-1.5 rounded-full text-[11px] font-black bg-red-50 text-red-500"><span className="w-1.5 h-1.5 rounded-full bg-red-500" />Rupture de stock pour cette variante</div>}
        {!isDbProduct && selectedVariant?.availableForSale && <div className="inline-flex items-center gap-1.5 mb-3 px-3 py-1.5 rounded-full text-[11px] font-black bg-green-50 text-green-600"><span className="w-1.5 h-1.5 rounded-full bg-green-500" />Disponible</div>}

        {product.tags?.length > 0 && <div className="flex flex-wrap gap-1.5 mb-4">{product.tags.slice(0, 4).map((tag, i) => <span key={i} className="bg-gray-100 text-gray-500 text-[11px] font-bold px-2.5 py-1 rounded-full">{tag}</span>)}</div>}

        <button onClick={() => navigate("/sh-ai", { state: { preSelectedProduct: {
          id: product.id || productId,
          name: product.title || product.name,
          price: displayPrice,
          img: activeProductImg,
          image_url: product.image_url || "",
          images: galleryImages.map(image => image?.url || image).filter(Boolean),
          brand: product.vendor || "",
          category: product.category || product.productType || "",
          variant_id: selectedVariant?.id || null,
          variant: selectedVariant?.title || "",
          selectedOptions,
        } } })}
          className="w-full flex items-center gap-3 bg-gradient-to-r from-orange-50 to-yellow-50 border border-orange-200 rounded-2xl px-4 py-3.5 active:scale-95 transition-all mb-1">
          <div className="w-10 h-10 bg-primary rounded-2xl flex items-center justify-center shadow-md shadow-primary/30 shrink-0"><Wand2 className="w-5 h-5 text-white" /></div>
          <div className="flex-1 text-left"><p className="text-[14px] font-black text-gray-900">Essayer avec Styliste IA</p><p className="text-[11px] text-gray-500 font-medium">Simulez ce produit sur votre photo</p></div>
          <ChevronRight className="w-4 h-4 text-gray-400 shrink-0" />
        </button>
      </div>

      <div className="h-2 bg-gray-50" />

      {/* Protections */}
      <div className="px-4 py-5">
        <h2 className="text-[15px] font-black text-gray-900 mb-4">Protections BeautyBook</h2>
        <div className="grid grid-cols-4 gap-3">
          {[
            { icon: CreditCard, label: "Paiements sécurisés" },
            { icon: Truck, label: "Suivi de commande" },
            { icon: RefreshCw, label: "Suivi des remboursements" },
            { icon: Headphones, label: "Contacter la boutique" },
          ].map(({ icon: Icon, label }, i) => (
            <div key={i} className="flex flex-col items-center text-center gap-2">
              <div className="w-10 h-10 bg-teal-50 rounded-full flex items-center justify-center"><Icon className="w-5 h-5 text-teal-600" /></div>
              <span className="text-[10px] font-bold text-gray-600 leading-tight">{label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="h-2 bg-gray-50" />

      {/* Livraison et retours */}
      <div className="px-4 py-5">
        <h2 className="text-[15px] font-black text-gray-900 mb-4">Livraison et retours</h2>
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => navigate('/produit/informations/livraison', { state: { product } })}
            className="w-full flex items-center gap-3 text-left rounded-2xl p-2 -m-2 transition-colors active:bg-orange-50"
          >
            <Truck className="w-5 h-5 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-[13px] font-black text-primary">{product.free_shipping !== false ? "Livraison gratuite" : "Livraison payante"}</p>
              <p className="text-[12px] text-gray-600 font-medium">Livraison d'ici le {deliveryDate}</p>
              {product.delivery_time && <p className="text-[11px] text-gray-400 mt-0.5">Délai estimé : {product.delivery_time}</p>}
              {product.vendor && <p className="text-[11px] text-gray-500 font-medium mt-1">Expédié par <span className="font-black">{product.vendor}</span></p>}
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
          </button>
          <div className="h-px bg-gray-100" />
          <button
            type="button"
            onClick={() => navigate('/produit/informations/retours', { state: { product } })}
            className="w-full flex items-center gap-3 text-left rounded-2xl p-2 -m-2 transition-colors active:bg-orange-50"
          >
            <Package className="w-5 h-5 text-primary shrink-0" />
            <div className="flex-1">
              <p className="text-[13px] font-black text-gray-900">Politique de retour</p>
              <p className="text-[12px] text-gray-500 font-medium leading-relaxed">{product.return_policy || "Consultez les conditions de retour de la boutique avant votre achat."}</p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
          </button>
        </div>
      </div>

      <div className="h-2 bg-gray-50" />

      {/* À propos du produit */}
      <div className="px-4 py-6">
        <ProductDescription
          text={product.description || ""}
          product={product}
          onOpenSafety={() => navigate('/produit/informations/securite', { state: { product } })}
        />
        <ExpandableSection title="Avis clients">
          {productReviews.length > 0 ? (
            <div className="space-y-3">
              {productReviews.slice(0, 5).map(a => (
                <div key={a.id} className="bg-gray-50 rounded-2xl p-3 border border-gray-100">
                  <div className="flex items-center gap-2 mb-1">
                    <div className="w-7 h-7 bg-primary/10 rounded-full flex items-center justify-center"><span className="text-[10px] font-black text-primary">{(a.auteur_nom || "?")[0]}</span></div>
                    <span className="text-[12px] font-black text-gray-900">{a.auteur_nom || "Client"}</span>
                    <div className="flex gap-0.5 ml-auto">{[1,2,3,4,5].map(i => <Star key={i} className={`w-2.5 h-2.5 ${a.note >= i ? "text-yellow-400 fill-yellow-400" : "text-gray-200"}`} />)}</div>
                  </div>
                  {a.commentaire && <p className="text-[12px] text-gray-600 leading-relaxed">{a.commentaire}</p>}
                </div>
              ))}
            </div>
          ) : <p className="text-[13px] text-gray-400 italic">Aucun avis pour le moment.</p>}
        </ExpandableSection>

        {/* Conformité (représentant UE, fabricant, recyclage) */}
        {(() => {
          const euRep = product?.eu_representative || product?.representant_ue || {};
          const manufacturer = product?.manufacturer || product?.fabricant || {};
          const recycling = product?.recycling || product?.recyclage || product?.conformite || "";
          const hasData = euRep.name || euRep.email || euRep.phone || euRep.address
            || manufacturer.name || manufacturer.email || manufacturer.phone || manufacturer.address
            || recycling;
          if (!hasData) return null;
          return (
            <ExpandableSection title="Conformité">
              <div className="space-y-4">
                {(euRep.name || euRep.email || euRep.phone || euRep.address) && (
                  <div>
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-wider mb-2">Représentant dans l'Union européenne</p>
                    <div className="space-y-1.5">
                      {euRep.name && <p className="text-[13px] text-gray-700"><span className="font-bold">Nom :</span> {euRep.name}</p>}
                      {euRep.address && <p className="text-[13px] text-gray-700"><span className="font-bold">Adresse :</span> {euRep.address}</p>}
                      {euRep.phone && <p className="text-[13px] text-gray-700"><span className="font-bold">Téléphone :</span> {euRep.phone}</p>}
                      {euRep.email && <p className="text-[13px] text-gray-700"><span className="font-bold">Email :</span> {euRep.email}</p>}
                    </div>
                  </div>
                )}
                {(manufacturer.name || manufacturer.email || manufacturer.phone || manufacturer.address) && (
                  <div>
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-wider mb-2">Fabricant</p>
                    <div className="space-y-1.5">
                      {manufacturer.name && <p className="text-[13px] text-gray-700"><span className="font-bold">Nom :</span> {manufacturer.name}</p>}
                      {manufacturer.address && <p className="text-[13px] text-gray-700"><span className="font-bold">Adresse :</span> {manufacturer.address}</p>}
                      {manufacturer.phone && <p className="text-[13px] text-gray-700"><span className="font-bold">Téléphone :</span> {manufacturer.phone}</p>}
                      {manufacturer.email && <p className="text-[13px] text-gray-700"><span className="font-bold">Email :</span> {manufacturer.email}</p>}
                    </div>
                  </div>
                )}
                {recycling && (
                  <div>
                    <p className="text-[11px] font-black text-gray-400 uppercase tracking-wider mb-1">Politiques de recyclage</p>
                    <p className="text-[13px] text-gray-700 text-justify leading-relaxed">{recycling}</p>
                  </div>
                )}
              </div>
            </ExpandableSection>
          );
        })()}
      </div>

      <div className="h-2 bg-gray-50 mt-2" />

      {/* À propos de cette boutique */}
      <div className="px-4 py-5">
        <h2 className="mb-4 text-[17px] font-black text-gray-950">À propos de cette boutique</h2>
        <div className="rounded-[28px] border border-slate-100 bg-white p-4 shadow-[0_14px_40px_rgba(15,23,42,0.08)]">
          <button type="button" onClick={openShop} className="flex min-h-16 w-full items-center gap-3 rounded-2xl text-left transition active:bg-slate-50" aria-label={`Voir la boutique ${shop.name}`}>
            <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-teal-50 ring-1 ring-teal-100">
              {shop.logo ? <BeautyImage src={shop.logo} alt={`Logo ${shop.name}`} className="h-full w-full object-cover" /> : <span className="text-[22px] font-black text-teal-800">{shop.name.charAt(0).toUpperCase()}</span>}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5"><p className="truncate text-[17px] font-black text-slate-950">{shop.name}</p>{shop.verified && <BadgeCheck className="h-5 w-5 shrink-0 fill-teal-600 text-white" aria-label="Boutique vérifiée" />}</div>
              {shopStats.rating > 0 ? <p className="mt-1 flex items-center gap-1 text-[12px] font-bold text-slate-500"><Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />{shopStats.rating.toFixed(1)} · {shopStats.reviewCount} avis</p> : <p className="mt-1 text-[12px] font-semibold text-slate-500">Boutique partenaire BeautyBook</p>}
            </div>
            <ChevronRight className="h-5 w-5 shrink-0 text-slate-300" />
          </button>
          <div className="mt-4 grid grid-cols-3 divide-x divide-slate-100 rounded-2xl bg-slate-50 py-3 text-center">
            <div><p className="text-[15px] font-black tabular-nums text-slate-950">{shopStats.productCount}</p><p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Produits</p></div>
            <div><p className="text-[15px] font-black tabular-nums text-slate-950">{shopStats.reviewCount}</p><p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Avis</p></div>
            <div><p className="text-[15px] font-black text-slate-950">{product.free_shipping !== false ? "Offerte" : "Suivie"}</p><p className="text-[9px] font-bold uppercase tracking-wide text-slate-500">Livraison</p></div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <button type="button" onClick={messageShop} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-slate-100 px-3 text-[13px] font-black text-slate-800 transition active:scale-[0.98]"><MessageCircle className="h-4 w-4" /> Message</button>
            <button type="button" onClick={openShop} className="flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-orange-500 px-3 text-[13px] font-black text-white shadow-lg shadow-orange-200 transition active:scale-[0.98]"><Store className="h-4 w-4" /> Voir la boutique</button>
          </div>
        </div>
      </div>

      <div className="h-2 bg-gray-50" />
      <RelatedServices productId={productId} productName={product.title || product.name} />
      <RecommendedProducts currentProductId={productId} products={shopCatalog} loading={shopCatalogLoading} shop={shop} title="PRODUITS DE LA BOUTIQUE" />
      <YouMayAlsoLike currentProductId={productId} />

      {/* Bottom CTA */}
      <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-4 py-3 flex gap-3 z-30" style={{ paddingBottom: "calc(12px + env(safe-area-inset-bottom, 0px))" }}>
        <button onClick={handleAddToCart} className="flex-1 py-3.5 border-2 border-primary rounded-2xl flex items-center justify-center gap-2 active:scale-95 transition-all">
          {addedToCart ? <><Check className="w-4 h-4 text-primary" /><span className="text-[13px] font-black text-primary">Ajouté !</span></> : <><ShoppingCart className="w-4 h-4 text-primary" /><span className="text-[13px] font-black text-primary">Panier</span></>}
        </button>
        <button onClick={handleBuyNow} disabled={!variantAvailable || (!isDbProduct && !selectedVariant)}
          className="flex-[2] py-3.5 bg-primary rounded-2xl text-white text-[14px] font-black uppercase tracking-widest active:scale-95 transition-all shadow-lg shadow-primary/30 disabled:opacity-40">
          {variantAvailable ? "Acheter maintenant" : "Rupture de stock"}
        </button>
      </div>

      {cartError && <div role="alert" className="fixed bottom-40 left-4 right-4 z-40 rounded-xl bg-red-50 border border-red-300 text-red-800 p-4">{cartError}</div>}
      <ScrollToTopButton />
    </div>
  );
}

// ── Produits de la même boutique (grille 2 colonnes) ─────────────────────────
function RecommendedProducts({ currentProductId, products = [], loading = false, shop, title = "PRODUITS DE LA BOUTIQUE" }) {
  const navigate = useNavigate();
  const visibleProducts = products.filter(product => String(product.id) !== String(currentProductId)).slice(0, 8);
  const openShop = () => navigate(`/boutique/${shop.slug}?${new URLSearchParams({ vendor: shop.name, source: shop.source, ...(shop.ownerId ? { owner: String(shop.ownerId) } : {}) }).toString()}`, { state: { shop } });

  return (
    <div className="px-4 py-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div><h2 className="text-[15px] font-black uppercase tracking-tight text-gray-900">{title}</h2><p className="mt-0.5 text-[11px] font-semibold text-slate-400">Synchronisés avec le profil de {shop.name}</p></div>
        <button type="button" onClick={openShop} className="min-h-11 shrink-0 rounded-full bg-orange-50 px-4 text-[11px] font-black text-orange-700 active:scale-95">Tout voir</button>
      </div>
      {loading ? (
        <div className="grid grid-cols-2 gap-3">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="animate-pulse">
              <div className="aspect-square bg-gray-100 rounded-2xl" />
              <div className="p-3 space-y-2 mt-2">
                <div className="h-3 bg-gray-100 rounded w-2/3" />
                <div className="h-3 bg-gray-100 rounded w-full" />
                <div className="h-4 bg-gray-100 rounded w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleProducts.length > 0 ? (
        <div className="grid grid-cols-2 gap-3">
          {visibleProducts.map(p => (
            <button key={p.id}
              onClick={() => navigate(`/produit?id=${encodeURIComponent(p.id)}`)}
              className="bg-white rounded-[24px] overflow-hidden shadow-sm active:scale-95 transition-all text-left border border-gray-100">
              <div className="relative h-[140px]">
                {p.image_url ? (
                  <BeautyImage src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gray-50">
                    <ShoppingCart className="w-8 h-8 text-gray-200" />
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
              </div>
              <div className="p-3">
                {p.brand && <p className="text-[10px] font-black text-primary uppercase tracking-wider truncate">{p.brand}</p>}
                <p className="text-[12px] font-bold text-gray-900 leading-tight line-clamp-2">{p.name}</p>
                <p className="text-[13px] font-black text-primary mt-1">{Number(p.price || 0).toFixed(2)} €</p>
              </div>
            </button>
          ))}
        </div>
      ) : (
        <p className="text-[13px] text-gray-400 italic text-center py-4">Aucun produit de cette boutique pour l'instant.</p>
      )}
    </div>
  );
}

// ── Services associés ────────────────────────────────────────────────────────
function RelatedServices({ productId, productName }) {
  const navigate = useNavigate();
  const [services, setServices] = useState([]);

  useEffect(() => {
    if (!productId && !productName) return;
    (async () => {
      try {
        // 1) Charger tous les styles
        const styles = await entities.Style.list("-created_at", 500);
        if (!styles || styles.length === 0) return;
        // 2) Trouver les styles qui utilisent ce produit (par id, name, ou label)
        const needle = (productName || "").toLowerCase().trim();
        const needleId = String(productId || "");
        const matchingStyles = styles.filter(s => {
          const produits = s.produits_utilises || [];
          return produits.some(p => {
            const pid = String(p.id || "");
            const pname = (p.name || p.label || "").toLowerCase().trim();
            return pid === needleId || pname === needle || pname.includes(needle) || needle.includes(pname);
          });
        });
        if (matchingStyles.length === 0) return;
        // 3) Charger tous les services
        const allServices = await entities.Service.list("-created_at", 200);
        if (!allServices || allServices.length === 0) return;
        // 4) Trouver les services liés à ces styles
        const styleTitles = new Set(matchingStyles.map(s => (s.title || "").toLowerCase().trim()));
        const matchedServices = allServices.filter(s => {
          const svcStyle = (s.style || "").toLowerCase().trim();
          return svcStyle && (styleTitles.has(svcStyle) || [...styleTitles].some(t => t.includes(svcStyle) || svcStyle.includes(t)));
        });
        setServices(matchedServices.slice(0, 4));
      } catch (e) { console.error("[RelatedServices] error:", e); }
    })();
  }, [productId, productName]);

  if (services.length === 0) return null;
  return (
    <div className="px-4 py-5">
      <h2 className="text-[15px] font-black text-gray-900 uppercase tracking-tight mb-4">Services associés</h2>
      <div className="space-y-3">
        {services.map(s => {
          const media = [];
          if (s.image_url) media.push(s.image_url);
          if (s.images?.length > 0) s.images.forEach(u => { if (u && !media.includes(u)) media.push(u); });
          return (
            <button key={s.id} onClick={() => navigate(`/service/${s.id}`, { state: { id: s.id } })}
              className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex items-center gap-3 p-3 active:scale-[0.98] transition-all">
              <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                {media[0] ? <BeautyImage src={media[0]} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><Scissors className="w-6 h-6 text-gray-300" /></div>}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-black text-gray-900 truncate">{s.title}</p>
                {s.category && <p className="text-[10px] text-primary font-bold">{s.category}</p>}
                <div className="flex items-center gap-2 mt-1">
                  {s.duration && <span className="text-[10px] text-gray-400 font-medium flex items-center gap-0.5"><Clock className="w-2.5 h-2.5" />{s.duration} min</span>}
                  <span className="text-[13px] font-black text-primary">{s.price}€</span>
                </div>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Tu pourrais aimer (produits de la page boutique) ──────────────────────────
function YouMayAlsoLike({ currentProductId }) {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let dead = false;
    (async () => {
      const all = [];

      try {
        const items = await entities.Produit.filter({ status: "actif" }, "-created_at", 500).catch(() => []);
        for (const p of (items || [])) {
          if (p.id === currentProductId) continue;
          all.push({
            id: p.id,
            image_url: p.image_url || (p.images && p.images[0]) || '',
            name: p.name || '',
            brand: p.brand || '',
            price: parseFloat(p.price || 0),
            category: p.category || '',
          });
        }
      } catch {}

      try {
        const res = await fetchShopifyProducts({ first: 100 });
        const shopifyProducts = res.data?.products || [];
        for (const p of shopifyProducts) {
          if (p.id === currentProductId) continue;
          if (all.some(x => x.id === p.id)) continue;
          all.push({
            id: p.id,
            image_url: p.img || p.image_url || '',
            name: p.name || p.title || '',
            brand: p.brand || p.vendor || '',
            price: parseFloat(p.price || 0),
            category: p.category || p.productType || '',
          });
        }
      } catch {}

      if (dead) return;
      const shuffled = all.sort(() => Math.random() - 0.5);
      setProducts(shuffled);
      setLoading(false);
    })();
    return () => { dead = true; };
  }, [currentProductId]);

  if (loading || products.length === 0) return null;

  return (
    <div className="px-4 py-5">
      <h2 className="text-[15px] font-black text-gray-900 uppercase tracking-tight mb-4">Tu pourrais aimer</h2>
      <div className="grid grid-cols-2 gap-3">
        {products.map(p => (
          <button key={p.id}
            onClick={() => navigate(`/produit?id=${encodeURIComponent(p.id)}`)}
            className="bg-white rounded-[24px] overflow-hidden shadow-sm active:scale-95 transition-all text-left border border-gray-100">
            <div className="relative h-[140px]">
              {p.image_url ? (
                <BeautyImage src={p.image_url} alt={p.name} className="w-full h-full object-cover" />
              ) : (
                <div className="w-full h-full flex items-center justify-center bg-gray-50">
                  <ShoppingCart className="w-8 h-8 text-gray-200" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/40 to-transparent" />
            </div>
            <div className="p-3">
              {p.brand && <p className="text-[10px] font-black text-primary uppercase tracking-wider truncate">{p.brand}</p>}
              <p className="text-[12px] font-bold text-gray-900 leading-tight line-clamp-2">{p.name}</p>
              <p className="text-[13px] font-black text-primary mt-1">{p.price.toFixed(2)} €</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );
}
