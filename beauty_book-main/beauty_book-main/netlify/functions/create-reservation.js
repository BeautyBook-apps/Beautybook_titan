// Netlify serverless function: create-reservation
// Uses Supabase service_role key to bypass RLS and insert reservations.
// Called as a fallback when the Express backend is unavailable (local dev / Netlify deploy).

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://vimusrczrjvefsbljtmf.supabase.co';
const SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpbXVzcmN6cmp2ZWZzYmxqdG1mIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTk4ODUwOSwiZXhwIjoyMDk3NTY0NTA5fQ.tZZQe1H7ZkWkv53ytqzQGDs7AJIzpQO3JArntrwMKqU';
const ANON_KEY = process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZpbXVzcmN6cmp2ZWZzYmxqdG1mIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODE5ODg1MDksImV4cCI6MjA5NzU2NDUwOX0.2fSiqWfYKs3fadwRkS9Nvdq9b9JqnsmtMTHg-wN5m6k';

const supabaseAdmin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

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

function isWithinOpeningHours(date, timeSlot, ouverture) {
  if (!ouverture || Object.keys(ouverture).length === 0) return true;
  const days = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  const dow = new Date(date).getDay();
  const dayKey = days[dow];
  const d = ouverture[dayKey];
  if (!d || !d.open) return false;
  const slotMin = timeToMin(timeSlot);
  const startMin = timeToMin(d.start || '00:00');
  const endMin = timeToMin(d.end || '23:59');
  return slotMin >= startMin && slotMin < endMin;
}

function isDuringBreak(timeSlot, pauses) {
  if (!pauses || pauses.length === 0) return false;
  const slotMin = timeToMin(timeSlot);
  return pauses.some(p => {
    const pStart = timeToMin(p.start || '00:00');
    const pEnd = timeToMin(p.end || '00:00');
    return slotMin >= pStart && slotMin < pEnd;
  });
}

export const handler = async (event) => {
  const origin = event.headers.origin || event.headers.Origin || '*';
  const corsHeaders = {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  };

  if (event.httpMethod === 'OPTIONS') {
    return { statusCode: 204, headers: corsHeaders, body: '' };
  }
  if (event.httpMethod !== 'POST') {
    return { statusCode: 405, headers: corsHeaders, body: JSON.stringify({ error: 'Method not allowed' }) };
  }

  try {
    // Authenticate user via their JWT token
    const authHeader = event.headers.authorization || event.headers.Authorization || '';
    const token = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!token) {
      return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ error: 'Connectez-vous pour confirmer la réservation.' }) };
    }

    // Verify user JWT with anon client
    const supabaseUser = createClient(SUPABASE_URL, ANON_KEY, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { Authorization: `Bearer ${token}` } }
    });
    const { data: { user }, error: userError } = await supabaseUser.auth.getUser();
    if (userError || !user) {
      return { statusCode: 401, headers: corsHeaders, body: JSON.stringify({ error: 'Session invalide. Reconnectez-vous.' }) };
    }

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

    // Fetch pro profile for opening hours & seat check
    const { data: profilResults } = await supabaseAdmin
      .from('ProfilPro')
      .select('ouverture, pauses, seats_count')
      .eq('user_email', pro_email)
      .order('created_at', { ascending: false })
      .limit(1);

    const profil = profilResults?.[0];
    const seatsTotal = profil?.seats_count || 1;
    const ouverture = profil?.ouverture || {};
    const pauses = profil?.pauses || [];

    if (!isWithinOpeningHours(date, time_slot, ouverture)) {
      return { statusCode: 409, headers: corsHeaders, body: JSON.stringify({ error: "Ce créneau est en dehors des horaires d'ouverture du professionnel." }) };
    }
    if (isDuringBreak(time_slot, pauses)) {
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

    // Insert with service_role (bypasses RLS)
    const { data: reservation, error: reservationError } = await supabaseAdmin
      .from('Reservation')
      .insert({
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
        booking_code: booking_code || null,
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
      })
      .select()
      .single();

    if (reservationError) {
      console.error('[create-reservation] Supabase insert error:', reservationError);
      return { statusCode: 500, headers: corsHeaders, body: JSON.stringify({ error: reservationError.message || 'Erreur lors de la création de la réservation.' }) };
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
