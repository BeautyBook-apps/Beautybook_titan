const DAY_KEYS = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"];
const DAY_KEYS_JS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];

function parseJson(value) {
  if (typeof value !== "string") return value;
  try { return JSON.parse(value); } catch { return null; }
}

function timeToMinutes(value) {
  const match = /^(?:([01]?\d|2[0-3])):([0-5]\d)/.exec(String(value || "").trim());
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

function normalizeOpening(value) {
  const parsed = parseJson(value);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
  const normalized = { ...parsed };
  for (const day of DAY_KEYS) {
    const capitalized = day.charAt(0).toUpperCase() + day.slice(1);
    if (!normalized[day] && normalized[capitalized]) normalized[day] = normalized[capitalized];
  }
  return normalized;
}

function hasOpeningData(opening) {
  return Boolean(opening && DAY_KEYS.some((day) => {
    const config = opening[day];
    return config && typeof config === "object" && (
      config.open === true || config.open === false ||
      config.open === "true" || config.open === "false" ||
      config.start || config.end
    );
  }));
}

export function resolveEffectiveOpening(profile = {}) {
  const opening = normalizeOpening(profile.ouverture);
  const legacyOpening = normalizeOpening(profile.horaires);
  const base = hasOpeningData(opening) ? opening : hasOpeningData(legacyOpening) ? legacyOpening : null;
  if (!base) return null;

  if (!(profile.travail_nuit === true || profile.travail_nuit === "true")) return base;
  const nightOpening = { ...base };
  for (const day of DAY_KEYS) {
    const config = base[day];
    const isOpen = config && config.open !== false && config.open !== "false" && (config.open || config.start || config.end);
    nightOpening[day] = isOpen ? { ...config, open: true, start: "09:00", end: "07:00" } : config;
  }
  return nightOpening;
}

export function normalizeBreaks(value) {
  const parsed = parseJson(value);
  return Array.isArray(parsed) ? parsed : [];
}

function dateDayKey(date) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(date || ""));
  if (!match) return null;
  const dayIndex = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12)).getUTCDay();
  return DAY_KEYS_JS[dayIndex];
}

function isOnLeave(date, opening) {
  const day = String(date || "").slice(0, 10);
  return Array.isArray(opening?.conges) && opening.conges.some((leave) => (
    leave?.start && leave?.end && day >= String(leave.start).slice(0, 10) && day <= String(leave.end).slice(0, 10)
  ));
}

export function isWithinOpeningHours({ date, timeSlot, durationMinutes = 60, opening }) {
  if (!hasOpeningData(opening)) return true;
  if (isOnLeave(date, opening)) return false;
  const dayKey = dateDayKey(date);
  const config = dayKey ? opening[dayKey] : null;
  if (!config || config.open === false || config.open === "false") return false;

  const slot = timeToMinutes(timeSlot);
  const start = timeToMinutes(config.start || "09:00");
  const end = timeToMinutes(config.end || "18:00");
  const duration = Math.max(1, Number(durationMinutes) || 60);
  if (slot == null || start == null || end == null) return false;

  if (end <= start) {
    const normalizedSlot = slot < end ? slot + 24 * 60 : slot;
    return normalizedSlot >= start && normalizedSlot + duration <= end + 24 * 60;
  }
  return slot >= start && slot + duration <= end;
}

export function isDuringBreak({ timeSlot, durationMinutes = 60, breaks }) {
  const slotStart = timeToMinutes(timeSlot);
  if (slotStart == null) return false;
  const slotEnd = slotStart + Math.max(1, Number(durationMinutes) || 60);
  return normalizeBreaks(breaks).some((pause) => {
    const pauseStart = timeToMinutes(pause?.start);
    const pauseEnd = timeToMinutes(pause?.end);
    if (pauseStart == null || pauseEnd == null) return false;
    const normalizedPauseEnd = pauseEnd <= pauseStart ? pauseEnd + 24 * 60 : pauseEnd;
    const normalizedSlotStart = slotStart < pauseStart && normalizedPauseEnd > 24 * 60 ? slotStart + 24 * 60 : slotStart;
    return normalizedSlotStart < normalizedPauseEnd && normalizedSlotStart + (slotEnd - slotStart) > pauseStart;
  });
}

export function sameReservationIntent(existing, intent, user) {
  if (!existing) return false;
  const ownerMatches = existing.created_by_id === user?.id || existing.client_email === user?.email;
  return ownerMatches && existing.pro_email === intent.pro_email &&
    String(existing.date).slice(0, 10) === String(intent.date).slice(0, 10) &&
    String(existing.time_slot || existing.time).slice(0, 5) === String(intent.time_slot).slice(0, 5) &&
    String(existing.service_id || existing.service_name || "") === String(intent.service_id || intent.service_name || "");
}

export function generateServerBookingCode() {
  const seed = globalThis.crypto?.randomUUID?.().replace(/-/g, "") || `${Date.now()}${Math.random()}`.replace(/\D/g, "");
  return `BB-${seed.slice(0, 8).toUpperCase()}`;
}
