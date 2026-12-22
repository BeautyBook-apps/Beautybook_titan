// Netlify serverless function: create-reservation
// Uses Supabase service_role key to bypass RLS and insert reservations.
// Called as a fallback when the Express backend is unavailable (local dev / Netlify deploy).

import { createClient } from '@supabase/supabase-js';
import {
  generateServerBookingCode,
  isDuringBreak,
  isWithinOpeningHours,
  normalizeBreaks,
  resolveEffectiveOpening,
  sameReservationIntent,
} from '../../shared/reservationPolicy.js';

function normalizeSupabaseUrl(raw) {
  try { const parsed=new URL(String(raw || '').trim()); return `${parsed.protocol}//${parsed.host}`; }
  catch { return String(raw || '').trim().replace(/\/+$/,''); }
}

const SUPABASE_URL = normalizeSupabaseUrl(process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL);
const SERVICE_ROLE_KEY = String(process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
// Netlify n'expose pas toujours la clé publique séparément. La clé service_role
// suffit ici pour appeler auth.getUser avec le JWT du client et permet au
// fallback de fonctionner avec la configuration serveur déjà requise.
const ANON_KEY = String(process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || SERVICE_ROLE_KEY).trim();

function serverConfigError() {
  return !SUPABASE_URL || !SERVICE_ROLE_KEY;
}

function adminClient() {
  return createClient(SUPABASE_URL,SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
}

function timeToMin(t) {
  const [h, m] = (t || '00:00').split(':').map(Number);
  return h * 60 + m;
}

function addMinutes(t, mins) {
  const total = timeToMin(t) + mins;
  const h = Math.floor(total / 60) % 24;
  const m = total % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

function overlaps(startA, endA, startB, endB) {
  return timeToMin(startA) < timeToMin(endB) && timeToMin(endA) > timeToMin(startB);
}

export const handler = async (event) => {
  const origin = event.headers.origin || event.headers.Origin || '*';
  const corsHeaders = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, Idempotency-Key',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    if(serverConfigError()) {
      return {statusCode:503,headers:corsHeaders,body:JSON.stringify({error:'Le service de réservation est momentanément indisponible.',code:'BACKEND_NOT_CONFIGURED'})};
    }
    // Authenticate user via their JWT token
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ error: 'Connectez-vous pour confirmer la réservation.' }) };
    }

    // Verify user JWT with anon client
    let authUrl=SUPABASE_URL;
    let authKey=ANON_KEY;
    try {
      const claims=JSON.parse(Buffer.from(token.split('.')[1],'base64url').toString('utf8'));
      const issuerUrl=normalizeSupabaseUrl(String(claims?.iss || '').replace(/\/auth\/v1$/,''));
      const publicUrl=normalizeSupabaseUrl(process.env.VITE_SUPABASE_URL || '');
      if(issuerUrl && publicUrl && issuerUrl===publicUrl) {
        authUrl=publicUrl;
        authKey=String(process.env.VITE_SUPABASE_ANON_KEY || ANON_KEY).trim();
      }
    } catch { /* Supabase validera le jeton */ }
    const supabaseUser = createClient(authUrl, authKey, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user) {
      return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ error: 'Session invalide. Reconnectez-vous.' }) };
    }

    const supabaseAdmin=adminClient();
    const payload = JSON.parse(event.body || '{}');
    const {
      pro_email, pro_name, service_name, service_id, service_price,
      date, time_slot, duration_min, addons, total_price, notes, custom_answers = {}, custom_answer_labels = {},
      salon_name, salon_address, persons = 1,
      service_location = 'salon', client_address, client_postal_code, client_city,
      client_latitude, client_longitude, transport_fee = 0, transport_distance_km = 0,
      payment_type = 'full', night_surcharge = 0, seat_number = null, booking_code = null, crg_code,
      acompte_amount, payment_status, client_name: payloadClientName, source
    } = payload;

    if (!pro_email || !service_name || !date || !time_slot) {
      return { statusCode: 400, headers: corsHeaders, body: JSON.stringify({ error: 'Champs requis manquants.' }) };
    }

    const dur = duration_min || 60;
    const endSlot = addMinutes(time_slot, dur);
    const intent = { pro_email, service_id, service_name, date, time_slot };
    let effectiveBookingCode = booking_code || generateServerBookingCode();

    // A mobile network can lose the successful response and retry the same request.
    // Returning the reservation already created makes confirmation idempotent.
    if (booking_code) {
      const { data: existingByCode } = await supabaseAdmin
        .from('Reservation')
        .select('*')
        .eq('booking_code', booking_code)
        .maybeSingle();
      if (sameReservationIntent(existingByCode, intent, user)) {
        return {
          statusCode: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          body: JSON.stringify({ success: true, reservation: existingByCode, idempotent: true }),
        };
      }
      if (existingByCode) effectiveBookingCode = generateServerBookingCode();
    }

    // Fetch pro profile for opening hours & seat check
    const { data: profilResults } = await supabaseAdmin
      .from('ProfilPro')
      .select('*')
      .eq('user_email', pro_email)
      .order('created_at', { ascending: false })
      .limit(1);

    const profil = profilResults?.[0];
    const seatsTotal = profil?.seats_count || 1;
    const ouverture = resolveEffectiveOpening(profil);
    const pauses = normalizeBreaks(profil?.pauses);

    if (!isWithinOpeningHours({ date, timeSlot: time_slot, durationMinutes: dur, opening: ouverture })) {
      return { statusCode: 409, headers: corsHeaders, body: JSON.stringify({ error: "Ce créneau est en dehors des horaires d'ouverture du professionnel." }) };
    }
    if (isDuringBreak({ timeSlot: time_slot, durationMinutes: dur, breaks: pauses })) {
      return { statusCode: 409, headers: corsHeaders, body: JSON.stringify({ error: 'Ce créneau est pendant une pause du professionnel.' }) };
    }

    // Seat conflict check
    const { data: existingRes } = await supabaseAdmin
      .from('Reservation')
      .select('time_slot, end_time_slot, duration_min, persons')
      .eq('pro_email', pro_email)
      .eq('date', date)
      .in('status', ['en_attente', 'confirme']);

    const seatsOccupied = (existingRes || [])
      .filter(r => overlaps(time_slot, endSlot, r.time_slot, r.end_time_slot || addMinutes(r.time_slot, r.duration_min || 60)))
      .reduce((sum, r) => sum + (r.persons || 1), 0);

    const seatsAvailable = seatsTotal - seatsOccupied;
    if (persons > seatsAvailable) {
      return {
        statusCode: 409, headers: corsHeaders,
        body: JSON.stringify({
          error: `Plus assez de sièges disponibles. Disponible: ${seatsAvailable}, demandé: ${persons}`,
          seats_available: seatsAvailable,
          seats_total: seatsTotal
        })
      };
    }

    // Fetch user profile for client name
    const { data: userProfile } = await supabaseAdmin
      .from('profiles')
      .select('full_name')
      .eq('id', user.id)
      .single();

    const clientName = payloadClientName || userProfile?.full_name || user.user_metadata?.full_name || '';
    const computedPaymentStatus = payment_status || (payment_type === 'surplace' ? 'non_paye' : payment_type === 'acompte' ? 'acompte_paye' : 'paye');
    const acompteAmt = acompte_amount != null ? acompte_amount : (payment_type === 'acompte' ? Math.round(total_price * 0.3 * 100) / 100 : 0);

    // Insert with service_role (bypasses RLS). One retry handles the extremely
    // unlikely case where a display code collides with another reservation.
    const insertReservation = (code) => supabaseAdmin.from('Reservation').insert({
        client_email: user.email,
        client_name: clientName,
        pro_email,
        pro_name,
        service_id: service_id || null,
        service_name,
        service_price,
        date,
        time_slot,
        end_time_slot: endSlot,
        duration_min: dur,
        persons,
        total_price,
        addons: addons || null,
        payment_type,
        payment_status: computedPaymentStatus,
        acompte_amount: acompteAmt,
        night_surcharge: Number(night_surcharge) || 0,
        seat_number: seat_number == null ? null : String(seat_number),
        booking_code: code,
        crg_code: crg_code || null,
        service_location,
        client_address: client_address || null,
        client_postal_code: client_postal_code || null,
        client_city: client_city || null,
        client_latitude: client_latitude || null,
        client_longitude: client_longitude || null,
        transport_fee: Number(transport_fee) || 0,
        transport_distance_km: Number(transport_distance_km) || 0,
        salon_name: salon_name || null,
        salon_address: salon_address || null,
        notes: typeof notes === 'string' ? notes.slice(0, 4000) : '',
        custom_answers,
        custom_answer_labels,
        seats_total: seatsTotal,
        status: 'en_attente',
        source: source || 'app',
        created_by_id: user.id,
      }).select().single();

    let { data: reservation, error: reservationError } = await insertReservation(effectiveBookingCode);

    if (reservationError?.code === '23505' && String(reservationError?.message || '').includes('booking_code')) {
      const { data: existingByCode } = await supabaseAdmin
        .from('Reservation')
        .select('*')
        .eq('booking_code', effectiveBookingCode)
        .maybeSingle();
      if (sameReservationIntent(existingByCode, intent, user)) {
        reservation = existingByCode;
        reservationError = null;
      } else {
        effectiveBookingCode = generateServerBookingCode();
        ({ data: reservation, error: reservationError } = await insertReservation(effectiveBookingCode));
      }
    }

    if (reservationError) {
      console.error('[create-reservation] Supabase insert error:', reservationError);
      return { statusCode: 500, headers: corsHeaders, body: JSON.stringify({ error: 'La réservation n’a pas pu être enregistrée. Réessayez dans quelques instants.' }) };
    }

    // Send notifications (best effort)
    await supabaseAdmin.from('Notification').insert([
      {
        user_email: user.email,
        type: 'reservation',
        title: '✅ Réservation confirmée !',
        body: `Votre rendez-vous pour "${service_name}" est enregistré le ${date} à ${time_slot}.`,
        link: '/rendez-vous',
        read: false,
        data: { reservation_id: reservation.id },
      },
      {
        user_email: pro_email,
        type: 'reservation',
        title: '📅 Nouvelle réservation',
        body: `${clientName || user.email} a réservé : ${service_name} le ${date} à ${time_slot} (${persons} pers.)`,
        link: '/pro/gestion-agenda',
        read: false,
      }
    ]).catch(err => console.warn('[create-reservation] Notification insert warning:', err?.message));

    return {
      statusCode: 201,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        success: true,
        reservation,
        seats_available: seatsAvailable - persons,
      })
    };
  } catch (err) {
    console.error('[create-reservation] Unexpected error:', err);
    return { statusCode: 500, headers: { 'Access-Control-Allow-Origin': '*', 'Content-Type': 'application/json' }, body: JSON.stringify({ error: err.message || 'Erreur serveur' }) };
  }
};
