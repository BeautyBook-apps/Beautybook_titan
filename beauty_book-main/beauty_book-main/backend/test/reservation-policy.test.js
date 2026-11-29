import test from "node:test";
import assert from "node:assert/strict";
import {
  isDuringBreak,
  isWithinOpeningHours,
  resolveEffectiveOpening,
  sameReservationIntent,
} from "../../shared/reservationPolicy.js";

test("uses legacy horaires and normalizes capitalized day keys", () => {
  const opening = resolveEffectiveOpening({
    ouverture: {},
    horaires: JSON.stringify({ Samedi: { open: true, start: "10:00", end: "18:00" } }),
  });
  assert.equal(isWithinOpeningHours({ date: "2026-11-28", timeSlot: "14:00", durationMinutes: 60, opening }), true);
  assert.equal(isWithinOpeningHours({ date: "2026-11-28", timeSlot: "18:00", durationMinutes: 60, opening }), false);
});

test("night mode accepts displayed evening and after-midnight slots", () => {
  const opening = resolveEffectiveOpening({
    ouverture: { dimanche: { open: true, start: "10:00", end: "18:00" } },
    travail_nuit: true,
  });
  assert.equal(isWithinOpeningHours({ date: "2026-11-29", timeSlot: "21:00", durationMinutes: 60, opening }), true);
  assert.equal(isWithinOpeningHours({ date: "2026-11-29", timeSlot: "01:00", durationMinutes: 60, opening }), true);
  assert.equal(isWithinOpeningHours({ date: "2026-11-29", timeSlot: "08:00", durationMinutes: 60, opening }), false);
});

test("rejects services that would finish after closing and overlaps with breaks", () => {
  const opening = resolveEffectiveOpening({ ouverture: { dimanche: { open: true, start: "09:00", end: "12:00" } } });
  assert.equal(isWithinOpeningHours({ date: "2026-11-29", timeSlot: "11:30", durationMinutes: 60, opening }), false);
  assert.equal(isDuringBreak({ timeSlot: "10:30", durationMinutes: 60, breaks: [{ start: "11:00", end: "11:30" }] }), true);
});

test("recognizes an idempotent retry from the same client", () => {
  const intent = { pro_email: "pro@test.fr", date: "2026-11-29", time_slot: "14:30", service_id: "service-1", service_name: "Coupe" };
  const existing = { ...intent, client_email: "client@test.fr", created_by_id: "user-1" };
  assert.equal(sameReservationIntent(existing, intent, { id: "user-1", email: "client@test.fr" }), true);
  assert.equal(sameReservationIntent(existing, { ...intent, time_slot: "15:30" }, { id: "user-1", email: "client@test.fr" }), false);
});
