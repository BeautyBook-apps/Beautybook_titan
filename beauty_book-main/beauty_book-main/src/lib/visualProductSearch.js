import { entities } from '@/api/entities';
import { fetchShopifyProducts } from '@/api/shopifyClient';
import { apiClient } from '@/lib/apiClient';
import { compressSimulationImage } from '@/lib/simulationImage';

const STOP_WORDS = new Set([
  'avec', 'dans', 'pour', 'style', 'article', 'produit', 'couleur', 'color',
  'hair', 'the', 'and', 'avec', 'une', 'des', 'les', 'sur', 'long', 'short',
]);

export function visualImageUrl(value) {
  return typeof value === 'string' ? value : value?.url || value?.src || value?.image_url || '';
}

export function productImageUrl(product) {
  return visualImageUrl(product?.img)
    || visualImageUrl(product?.image_url)
    || visualImageUrl(product?.images?.[0]);
}

function normalize(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function words(value) {
  return normalize(value)
    .split(/[^a-z0-9]+/)
    .filter(word => word.length >= 3 && !STOP_WORDS.has(word));
}

function productText(product) {
  return normalize([
    product?.name,
    product?.title,
    product?.brand,
    product?.vendor,
    product?.category,
    product?.sub_category,
    product?.productType,
    product?.description,
    ...(Array.isArray(product?.tags) ? product.tags : []),
  ].join(' '));
}

export function rankVisualProducts(products, detectedItems = [], limit = 12) {
  const unique = [...new Map((Array.isArray(products) ? products : [])
    .filter(product => product && product.id && productImageUrl(product))
    .map(product => [String(product.id), product])).values()];
  const terms = (Array.isArray(detectedItems) ? detectedItems : [])
    .flatMap(item => [item?.type, item?.color])
    .map(normalize)
    .filter(term => term.length >= 2);
  const tokens = [...new Set(terms.flatMap(words))];

  const scored = unique.map((product, index) => {
    const text = productText(product);
    let score = 0;
    for (const term of terms) if (text.includes(term)) score += 5;
    for (const token of tokens) if (text.includes(token)) score += 2;
    return { product, score, index };
  }).sort((a, b) => b.score - a.score || a.index - b.index);

  const matches = scored.some(item => item.score > 0) ? scored.filter(item => item.score > 0) : scored;
  return matches.slice(0, limit).map(item => ({ ...item.product, _visualScore: item.score }));
}

function normalizeNativeProduct(product) {
  if (!product?.id) return null;
  const images = Array.isArray(product.images) ? product.images : [];
  return {
    ...product,
    name: product.name || product.title || 'Produit BeautyBook',
    img: productImageUrl(product),
    images,
    brand: product.brand || '',
    category: product.category || '',
    source: product.source || 'db',
  };
}

export async function loadVisualProductCatalog(seed = []) {
  if (Array.isArray(seed) && seed.length) return seed;
  const [shopifyResult, nativeResult] = await Promise.allSettled([
    fetchShopifyProducts({ first: 100 }).then(result => result?.data?.products || []),
    entities.Produit.filter({ status: 'actif' }, '-created_at', 200),
  ]);
  const shopify = shopifyResult.status === 'fulfilled' ? shopifyResult.value : [];
  const native = nativeResult.status === 'fulfilled' ? nativeResult.value.map(normalizeNativeProduct).filter(Boolean) : [];
  return [...native, ...shopify].filter(product => productImageUrl(product));
}

async function fileToDataUrl(file) {
  const compressed = await compressSimulationImage(file);
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Lecture de la photo impossible.'));
    reader.readAsDataURL(compressed);
  });
}

export async function searchProductsByImage(file, catalog = []) {
  if (!file) throw new Error('Choisissez une image à analyser.');
  // Do not upload the reference to public storage just to analyse it. Apart
  // from being unnecessary, an unavailable uploads bucket used to turn this
  // optional feature into the blocking 500 shown on the exchange screen.
  // The compressed data URL is small enough for the serverless vision route.
  const imageUrl = await fileToDataUrl(file);
  let payload = {};
  try {
    const response = await apiClient.callFunction('shAiImageSearch', { image_url: imageUrl });
    payload = response?.data || response || {};
  } catch (error) {
    // Image search is an enhancement, not a prerequisite for trying on a
    // garment. Keep the uploaded reference usable and rank the known catalog
    // locally when the optional vision endpoint is unavailable.
    console.warn('[visualProductSearch] vision search unavailable:', error?.message || error);
  }
  const detectedItems = Array.isArray(payload.detected_items) ? payload.detected_items : [];
  const discovered = Array.isArray(payload.products) ? payload.products : [];
  const availableCatalog = await loadVisualProductCatalog(catalog);
  return {
    imageUrl,
    detectedItems,
    products: rankVisualProducts([...discovered, ...availableCatalog], detectedItems),
  };
}
