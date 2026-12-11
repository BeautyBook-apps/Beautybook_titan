// ─── Client IA BeautyBook ─────────────────────────────────────────────────────
// Toutes les requêtes passent par le serveur. Aucune clé fournisseur ne doit
// être incluse dans le bundle navigateur.
import { recordChatUsage } from './apiUsage';

const LS_AGENT_ID = 'bb_grok_agent_id';
export const DEFAULT_AGENT_ID = 'agent_xGMVEL6cEMKtWzG8';

export function getGrokAgentId() {
  try {
    return localStorage.getItem(LS_AGENT_ID) || DEFAULT_AGENT_ID;
  } catch {
    return DEFAULT_AGENT_ID;
  }
}

export function setGrokAgentId(id) {
  try {
    if (id) localStorage.setItem(LS_AGENT_ID, id);
    else localStorage.removeItem(LS_AGENT_ID);
  } catch { /* stockage indisponible */ }
}

/**
 * Envoie une conversation à l'IA et renvoie le texte de réponse.
 * Le serveur choisit DeepSeek en priorité puis xAI en repli. Le second endpoint
 * permet aussi de récupérer DeepSeek directement sur les déploiements Netlify
 * quand le proxy local /api/xai-chat est momentanément indisponible.
 *
 * @param {Array<{role:string, content:string}>} messages
 * @param {{system?:string, model?:string, max_tokens?:number, feature?:string, enableTools?:boolean, salonEmail?:string, temperature?:number}} opts
 * @returns {Promise<string>}
 */
export async function grokChat(messages, opts = {}) {
  const body = {
    messages,
    system: opts.system,
    model: opts.model || 'deepseek-chat',
    max_tokens: opts.max_tokens || 800,
  };
  if (opts.enableTools && opts.salonEmail) {
    body.enable_tools = true;
    body.tool_context = { pro_email: opts.salonEmail };
  }

  const endpoints = ['/api/xai-chat', '/api/deepseek-chat'];
  let firstError = null;
  let lastError = null;
  let data = null;

  for (const endpoint of endpoints) {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60000),
      });
      const candidate = await res.json().catch(() => ({}));
      if (!res.ok) {
        const error = new Error(candidate?.error || 'Le service IA est momentanément indisponible.');
        error.status = res.status;
        firstError ||= error;
        lastError = error;
        continue;
      }
      data = candidate;
      break;
    } catch (error) {
      firstError ||= error;
      lastError = error;
    }
  }

  if (!data) throw firstError || lastError || new Error('Le service IA est momentanément indisponible.');

  const content = data?.content || '';
  if (!content.trim()) throw new Error('Réponse IA vide.');

  // Suivi d'utilisation optionnel
  try {
    if (data?.usage) {
      recordChatUsage({
        model: data.model || opts.model || 'deepseek-chat',
        promptTokens: data.usage.prompt_tokens,
        completionTokens: data.usage.completion_tokens,
        feature: opts.feature || 'other',
      });
    }
  } catch { /* suivi optionnel */ }

  return content;
}

// Alias pour clarté
export const deepseekChat = grokChat;

/** Récupère un token éphémère pour la session voix */
export async function mintVoiceToken(proEmail) {
  let accessToken = '';
  try {
    const { supabase } = await import('@/api/supabaseClient');
    const { data } = await supabase.auth.getSession();
    accessToken = data?.session?.access_token || '';
  } catch { /* session indisponible */ }

  const res = await fetch('/api/xai-token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pro_email: proEmail || '', access_token: accessToken }),
    signal: AbortSignal.timeout(20000),
  }).catch(() => null);

  let data = null;
  try { data = await res?.json(); } catch { /* pas de JSON */ }
  if (!res || !res.ok || !data?.token) {
    const err = new Error((data && data.error) || `Service vocal indisponible`);
    err.code = data && data.code;
    throw err;
  }
  return data;
}
