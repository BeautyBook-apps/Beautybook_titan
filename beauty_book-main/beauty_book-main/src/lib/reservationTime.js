const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

function normalizeTime(value) {
  if (value == null) return "";
  const candidate = String(value).trim();
  if (TIME_PATTERN.test(candidate)) return candidate.slice(0, 5);

  // Match French formats like "14h30", "14h", "14H00"
  const frenchMatch = /^([01]?\d|2[0-3])h([0-5]\d)?$/i.exec(candidate);
  if (frenchMatch) {
    const hh = String(frenchMatch[1]).padStart(2, "0");
    const mm = String(frenchMatch[2] || "00").padStart(2, "0");
    return `${hh}:${mm}`;
  }

  // If string contains ISO timestamp or datetime like "2026-11-29T14:30:00" or "2026-11-29 14:30:00"
  const isoMatch = /[T\s]([01]\d|2[0-3]):([0-5]\d)/.exec(candidate);
  if (isoMatch) {
    const time = `${isoMatch[1]}:${isoMatch[2]}`;
    if (time !== "00:00") return time;
  }

  return "";
}

/**
 * Returns the actual selected appointment time across current and legacy shapes.
 * Resolves time from time_slot, selectedTime, time, date timestamps, end_time_slot calculations,
 * and eliminates misleading 00:00 placeholders for daytime appointments.
 */
export function getReservationTime(reservation = {}) {
  if (!reservation || typeof reservation !== "object") return "";

  // 1. Direct candidate fields in order of preference
  const directCandidates = [
    reservation.time_slot,
    reservation.timeSlot,
    reservation.selectedTime,
    reservation.time,
    reservation.start_time,
    reservation.startTime,
    reservation.booking_time,
    reservation.bookingTime,
    reservation.heure,
    reservation.creneau,
    reservation.horaire,
    reservation.slot,
    reservation.starts_at,
    reservation.start_at,
    reservation.appointment_time,
  ];

  for (const c of directCandidates) {
    const normalized = normalizeTime(c);
    if (normalized && normalized !== "00:00") {
      return normalized;
    }
  }

  // 2. Try extracting from date if it has a non-midnight time (e.g. "2026-11-29T14:30:00")
  if (reservation.date) {
    const dateNorm = normalizeTime(reservation.date);
    if (dateNorm && dateNorm !== "00:00") {
      return dateNorm;
    }
  }

  // 3. Try calculating start time from end_time_slot and duration_min
  if (reservation.end_time_slot && reservation.duration_min) {
    const endNorm = normalizeTime(reservation.end_time_slot);
    if (endNorm) {
      const [eh, em] = endNorm.split(":").map(Number);
      let startMins = eh * 60 + em - Number(reservation.duration_min);
      if (startMins < 0) startMins += 1440;
      const sh = String(Math.floor(startMins / 60) % 24).padStart(2, "0");
      const sm = String(startMins % 60).padStart(2, "0");
      const calculated = `${sh}:${sm}`;
      if (calculated !== "00:00") return calculated;
    }
  }

  // 4. Try scanning notes or custom_answers for an explicit time mention (e.g. "14h30", "14:30")
  const notesText = String(reservation.notes || "") + " " + JSON.stringify(reservation.custom_answers || {});
  const notesTimeMatch = /(?:à|a|heure|horaire|créneau|creneau|rdv)?\s*([01]?\d|2[0-3])(?:[h:]|\s*h\s*)([0-5]\d)?\b/i.exec(notesText);
  if (notesTimeMatch && notesTimeMatch[1]) {
    const hh = String(notesTimeMatch[1]).padStart(2, "0");
    const mm = String(notesTimeMatch[2] || "00").padStart(2, "0");
    const extracted = `${hh}:${mm}`;
    if (extracted !== "00:00") return extracted;
  }

  // 5. If it's explicitly an overnight/night appointment, 00:00 might be legitimate
  const isNight = reservation.is_night || (Number(reservation.night_surcharge) > 0);
  if (isNight) {
    for (const c of directCandidates) {
      const normalized = normalizeTime(c);
      if (normalized === "00:00") return "00:00";
    }
  }

  // Otherwise empty string so UI displays "Heure à convenir" or "—" rather than an erroneous "00:00"
  return "";
}
