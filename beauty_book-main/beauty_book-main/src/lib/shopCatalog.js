import { entities } from "@/api/entities";
import { fetchShopifyProducts } from "@/api/shopifyClient";

const PLATFORM_EMAIL = "support@beautybook.fr";

export function shopSlug(value = "boutique") {
  return String(value || "boutique")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "boutique";
}

export function getShopIdentity(product = {}) {
  const rawName = product.vendor || product.brand || product.shop_name || "Boutique BeautyBook";
  const name = String(rawName).trim() || "Boutique BeautyBook";
  const ownerId = product.created_by_id || product.created_by || "";
  const isPlatformShop = Boolean(product._shopify) || /beauty\s*book/i.test(name);

  return {
    name,
    slug: shopSlug(name),
    ownerId,
    vendorKey: name.toLocaleLowerCase("fr"),
    source: product._shopify || product.source === "shopify" ? "shopify" : "beautybook",
    logo: product.vendor_logo || product.shop_logo || product.brand_image || "",
    email: product.seller_email || product.vendor_email || product.shop_email || (isPlatformShop ? PLATFORM_EMAIL : ""),
    verified: Boolean(product.vendor_verified || product._shopify || isPlatformShop),
  };
}

export function normalizeShopProduct(product = {}, source = "beautybook") {
  const images = Array.isArray(product.images)
    ? product.images.map(image => typeof image === "string" ? { url: image } : image).filter(image => image?.url)
    : [];
  const imageUrl = product.image_url || product.img || images[0]?.url || "";
  const oldPrice = Number(product.old_price ?? product.oldPrice ?? product.compare_at_price ?? 0) || null;

  return {
    ...product,
    id: product.id,
    name: product.name || product.title || "Produit",
    title: product.title || product.name || "Produit",
    brand: product.brand || product.vendor || "",
    vendor: product.vendor || product.brand || "",
    category: product.category || product.productType || "Autres",
    productType: product.productType || product.category || "Autres",
    price: Number(product.price || 0),
    oldPrice,
    old_price: oldPrice,
    image_url: imageUrl,
    img: imageUrl,
    images: images.length ? images : (imageUrl ? [{ url: imageUrl }] : []),
    rating: Number(product.rating || 0),
    reviews_count: Number(product.reviews_count || 0),
    created_by_id: product.created_by_id || product.created_by || "",
    created_by: product.created_by || product.created_by_id || "",
    source,
    _shopify: source === "shopify" || Boolean(product._shopify),
  };
}

function belongsToShop(product, shop) {
  const productOwner = String(product.created_by_id || product.created_by || "");
  if (shop.ownerId && productOwner && productOwner === String(shop.ownerId)) return true;
  const vendor = String(product.vendor || product.brand || "").trim().toLocaleLowerCase("fr");
  return Boolean(vendor && shop.vendorKey && vendor === shop.vendorKey);
}

/**
 * Source de vérité commune au profil boutique et à la fiche produit.
 * Les deux écrans restent ainsi synchronisés avec BeautyBook et Shopify.
 */
export async function loadShopCatalog(shopOrProduct) {
  const shop = shopOrProduct?.vendorKey ? shopOrProduct : getShopIdentity(shopOrProduct);
  const [databaseResult, shopifyResult] = await Promise.allSettled([
    entities.Produit.filter({ status: "actif" }, "-created_at", 500)
      .then(items => (items || []).map(item => normalizeShopProduct(item, "beautybook"))),
    fetchShopifyProducts({ first: 100 })
      .then(response => (response.data?.products || []).map(item => normalizeShopProduct(item, "shopify"))),
  ]);

  const products = [
    ...(databaseResult.status === "fulfilled" ? databaseResult.value : []),
    ...(shopifyResult.status === "fulfilled" ? shopifyResult.value : []),
  ].filter(product => belongsToShop(product, shop));

  const unique = new Map();
  products.forEach(product => {
    const key = String(product.id || `${product.source}:${product.name}:${product.price}`);
    if (!unique.has(key)) unique.set(key, product);
  });
  return [...unique.values()];
}

export function getShopCatalogStats(products = []) {
  const reviewed = products.filter(product => product.reviews_count > 0 && product.rating > 0);
  const reviewCount = reviewed.reduce((total, product) => total + product.reviews_count, 0);
  const weightedRating = reviewCount
    ? reviewed.reduce((total, product) => total + product.rating * product.reviews_count, 0) / reviewCount
    : 0;
  return { productCount: products.length, reviewCount, rating: weightedRating };
}
