import { assert, HttpError } from '../lib/errors.js';

const DEEZER_API = 'https://api.deezer.com';

function mapTrack(track, category = 'all') {
  if (!track?.id || !track?.preview) return null;
  return {
    id: `dz-${track.id}`,
    title: String(track.title_short || track.title || 'Sans titre'),
    artist: String(track.artist?.name || 'Artiste'),
    artwork: track.album?.cover_medium || track.album?.cover_big || track.artist?.picture_medium || '',
    previewUrl: track.preview,
    durationMs: Math.max(30000, Number(track.duration || 30) * 1000),
    source: 'music-catalog',
    category,
  };
}

async function deezer(path, fetchImpl = fetch) {
  let response;
  try {
    response = await fetchImpl(`${DEEZER_API}${path}`, { signal: AbortSignal.timeout(15000) });
  } catch {
    throw new HttpError(502, 'MUSIC_PROVIDER_UNAVAILABLE', 'La bibliothèque musicale est momentanément indisponible.');
  }
  const body = await response.json().catch(() => ({}));
  assert(response.ok && !body?.error, 502, 'MUSIC_PROVIDER_ERROR', 'La bibliothèque musicale n’a pas pu être actualisée.');
  return Array.isArray(body?.data) ? body.data : [];
}

function unique(tracks) {
  const seen = new Set();
  return tracks.filter(Boolean).filter(track => {
    const key = `${track.title.toLowerCase()}::${track.artist.toLowerCase()}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export async function trendingMusic(limit = 120) {
  const safeLimit = Math.min(Math.max(Number(limit) || 120, 20), 200);
  const discovery = [
    ['afrobeats amapiano', 'afro'],
    ['nouveautés pop', 'tiktok'],
    ['hits france', 'hits_fr'],
    ['lofi chill', 'lofi'],
    ['beauty glow', 'beauty'],
  ];
  const requests = await Promise.allSettled([
    deezer(`/chart/0/tracks?limit=${Math.min(safeLimit, 100)}`),
    ...discovery.map(([query]) => deezer(`/search?q=${encodeURIComponent(query)}&limit=30`)),
  ]);
  const tracks = [];
  requests.forEach((result, index) => {
    if (result.status !== 'fulfilled') return;
    const category = index === 0 ? 'tiktok' : discovery[index - 1][1];
    result.value.forEach(item => tracks.push(mapTrack(item, category)));
  });
  const result = unique(tracks).slice(0, safeLimit);
  assert(result.length, 502, 'MUSIC_CATALOG_EMPTY', 'Aucun son n’est disponible pour le moment.');
  return { tracks: result, updatedAt: new Date().toISOString() };
}

export async function searchMusic(query, limit = 100) {
  const term = String(query || '').trim().slice(0, 120);
  assert(term.length >= 2, 400, 'MUSIC_QUERY_REQUIRED', 'Saisissez au moins deux caractères.');
  const safeLimit = Math.min(Math.max(Number(limit) || 100, 10), 200);
  const rows = await deezer(`/search?q=${encodeURIComponent(term)}&limit=${safeLimit}`);
  return { tracks: unique(rows.map(item => mapTrack(item))).slice(0, safeLimit) };
}
