const CART_KEY = 'bb_local_cart';
const CART_COUNT_KEY = 'bb_cart_count';
const MEMORY_CART_KEY = '__beautybook_cart_rows__';

function memoryRows() {
  const rows = globalThis[MEMORY_CART_KEY];
  return Array.isArray(rows) ? rows : null;
}

export function readCartRows() {
  const cached = memoryRows();
  if (cached) return cached;
  try {
    const rows = JSON.parse(localStorage.getItem(CART_KEY) || '[]');
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

export function saveCartCount(count) {
  try {
    localStorage.setItem(CART_COUNT_KEY, String(Number(count) || 0));
  } catch {
    // Le compteur reste disponible via l’événement même si le stockage est plein.
  }
}

export function readCartCount() {
  try {
    return Number(localStorage.getItem(CART_COUNT_KEY) || 0) || 0;
  } catch {
    return 0;
  }
}

export function countCartItems(rows) {
  return (Array.isArray(rows) ? rows : []).reduce((total, row) => total + Math.max(0, Number(row?.quantity) || 0), 0);
}

// Badge partagé par les en-têtes : le compteur persistant reste disponible
// même lorsque les lignes locales sont remplacées par le panier distant.
export function readCartBadgeCount() {
  return Math.max(readCartCount(), countCartItems(readCartRows()));
}

export function saveCartRows(rows) {
  const safeRows = Array.isArray(rows) ? rows : [];
  globalThis[MEMORY_CART_KEY] = safeRows;
  try {
    localStorage.setItem(CART_KEY, JSON.stringify(safeRows));
  } catch {
    // Le panier en mémoire permet de continuer le parcours sans bloquer l’achat.
  }
  saveCartCount(countCartItems(safeRows));
  return safeRows;
}

export function notifyCartUpdated() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('bb-cart-updated'));
}
