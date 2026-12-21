import { compressSimulationImage } from './simulationImage';

export const TEMPORARY_PHOTO_TTL = 3 * 60 * 1000;

function readBlobAsDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

export function readTemporaryPhoto(key) {
  try {
    const saved = JSON.parse(localStorage.getItem(key) || 'null');
    if (!saved?.dataUrl || Number(saved.expiresAt) <= Date.now()) {
      localStorage.removeItem(key);
      return null;
    }
    return saved.dataUrl;
  } catch {
    return null;
  }
}

export async function rememberTemporaryPhoto(key, file) {
  if (!file || typeof file === 'string') return typeof file === 'string' ? file : null;
  const compressed = await compressSimulationImage(file);
  const dataUrl = await readBlobAsDataUrl(compressed);
  const expiresAt = Date.now() + TEMPORARY_PHOTO_TTL;
  try {
    localStorage.setItem(key, JSON.stringify({ dataUrl, expiresAt }));
    if (typeof window !== 'undefined') window.setTimeout(() => {
      try {
        const current = JSON.parse(localStorage.getItem(key) || 'null');
        if (Number(current?.expiresAt) <= Date.now()) localStorage.removeItem(key);
      } catch { /* storage unavailable */ }
    }, TEMPORARY_PHOTO_TTL + 100);
  } catch {
    // Private mode or full storage must not block the current upload.
  }
  return dataUrl;
}

export function clearTemporaryPhoto(key) {
  try { localStorage.removeItem(key); } catch { /* storage unavailable */ }
}
