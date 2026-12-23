import { supabase } from '@/api/supabaseClient';

// Certaines installations historiques ont créé la table en minuscules,
// tandis que le schéma actuel utilise l'entité Supabase « CallSignal ».
// On garde une compatibilité transparente pour que client et professionnel
// puissent toujours se retrouver sur le même canal de signalisation.
const SIGNAL_TABLES = ['CallSignal', 'call_signals'];

const isMissingTable = (error) => {
  const message = String(error?.message || '').toLowerCase();
  return ['pgrst205', '42p01'].includes(String(error?.code || '').toLowerCase())
    || message.includes('could not find the table')
    || message.includes('does not exist')
    || message.includes('relation')
    || String(error?.code || '').toLowerCase() === 'pgrst204'
    || message.includes('column');
};

const rememberSuccessfulTable = (table) => {
  if (typeof window !== 'undefined') window.__beautybook_call_signal_table__ = table;
};

const missingColumn = (error) => {
  const message = String(error?.message || '');
  return message.match(/column (?:[a-zA-Z0-9_]+\.)?["']?([a-zA-Z0-9_]+)["']? (?:of relation|does not exist)/i)?.[1]
    || message.match(/Could not find the '([^']+)' column/i)?.[1]
    || message.match(/column "([^"]+)" does not exist/i)?.[1]
    || null;
};

const orderedTables = () => {
  const preferred = typeof window !== 'undefined' ? window.__beautybook_call_signal_table__ : null;
  return preferred ? [preferred, ...SIGNAL_TABLES.filter(table => table !== preferred)] : SIGNAL_TABLES;
};

export async function insertCallSignal(payload) {
  let lastResult = { data: null, error: null };

  for (const table of orderedTables()) {
    const tablePayload = { ...payload };
    if (table === 'call_signals') delete tablePayload.caller_name;

    // Retry the same table after removing optional columns that are absent in
    // an older deployment. This is important for the initial offer: without a
    // durable offer row, the callee has nothing to display or ring on.
    for (let attempt = 0; attempt < 8; attempt += 1) {
      const result = await supabase.from(table).insert(tablePayload);
      lastResult = result;
      if (!result.error) {
        rememberSuccessfulTable(table);
        return result;
      }
      const column = missingColumn(result.error);
      if (column && Object.prototype.hasOwnProperty.call(tablePayload, column)) {
        delete tablePayload[column];
        continue;
      }
      // On passe à la table historique uniquement si la table actuelle est
      // absente ou si ses règles d'accès empêchent l'écriture côté client.
      if (!isMissingTable(result.error) && !['42501', '401', '403'].includes(String(result.error.code || ''))) {
        return result;
      }
      break;
    }
  }

  return lastResult;
}

export async function listCallSignals(filters = {}) {
  const tables = orderedTables();
  const results = await Promise.all(tables.map(async (table) => {
    const activeFilters = { ...filters };
    for (let attempt = 0; attempt < 8; attempt += 1) {
      let query = supabase.from(table).select('*');
      for (const [key, value] of Object.entries(activeFilters)) {
        query = query.eq(key, value);
      }
      const result = await query.order('created_at', { ascending: true });
      if (!result.error) return result;
      const column = missingColumn(result.error);
      if (column && Object.prototype.hasOwnProperty.call(activeFilters, column)) {
        // If an old table does not have status, read the rows and let the
        // caller's normal signal checks handle the remaining fields.
        delete activeFilters[column];
        continue;
      }
      return result;
    }
    return { data: [], error: null };
  }));

  const rows = [];
  results.forEach((result, index) => {
    if (!result.error) {
      rememberSuccessfulTable(tables[index]);
      rows.push(...(result.data || []));
    }
  });

  // Une ancienne table peut contenir le même signal : on ne le traite qu'une
  // fois, même si les deux tables sont disponibles dans la base.
  const unique = new Map();
  rows.forEach(row => {
    const key = row.id || `${row.call_id}:${row.signal_type}:${row.payload || ''}`;
    if (!unique.has(key)) unique.set(key, row);
  });
  return Array.from(unique.values()).sort((a, b) => new Date(a.created_at || 0) - new Date(b.created_at || 0));
}

