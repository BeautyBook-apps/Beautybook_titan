// ─── Client IA BeautyBook — DeepSeek & Grok (xAI) ──────────────────────────────
// Clé API DeepSeek par défaut : sk-8943d0f4ce254f0fa9b92bd0121a3474
// Fonctionne en local et sur Netlify (via fonction serverless et repli direct sécurisé).
import { recordChatUsage } from './apiUsage';

const LS_AGENT_ID = 'bb_grok_agent_id';
export const DEFAULT_AGENT_ID = 'agent_xGMVEL6cEMKtWzG8';

export const DEEPSEEK_API_KEY = (
  (typeof import.meta !== 'undefined' && import.meta.env?.VITE_DEEPSEEK_API_KEY) ||
  'sk-8943d0f4ce254f0fa9b92bd0121a3474'
);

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

/** Nettoie et formate les messages pour l'API DeepSeek / Grok */
function sanitizeMessages(messages, systemPrompt) {
  const result = [];
  if (systemPrompt && typeof systemPrompt === 'string' && systemPrompt.trim()) {
    result.push({ role: 'system', content: systemPrompt.trim() });
  }

  if (Array.isArray(messages)) {
    for (const m of messages) {
      if (!m) continue;
      const role = m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user';
      let content = '';
      if (typeof m.content === 'string') {
        content = m.content;
      } else if (Array.isArray(m.content)) {
        content = m.content
          .filter(p => p && (p.type === 'text' || typeof p.text === 'string'))
          .map(p => p.text || '')
          .join('\n');
      } else if (m.content != null) {
        content = String(m.content);
      }
      if (content.trim()) {
        result.push({ role, content });
      }
    }
  }
  return result;
}

/**
 * Appel direct côté navigateur vers l'API DeepSeek (avec support CORS natif).
 * Utilisé en repli garanti pour que l'IA ne bloque JAMAIS sur 500 sur Netlify ou en local.
 */
async function callDeepSeekDirect(messages, opts = {}) {
  const sanitized = sanitizeMessages(messages, opts.system);
  if (sanitized.length === 0) throw new Error("Aucun message à traiter.");

  const payload = {
    model: opts.model && opts.model.includes('deepseek') ? opts.model : 'deepseek-chat',
    messages: sanitized,
    max_tokens: Math.min(Math.max(parseInt(opts.max_tokens, 10) || 800, 50), 3000),
    temperature: opts.temperature ?? 0.7,
  };

  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${DEEPSEEK_API_KEY}`,
    },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(60000),
  });

  if (!res.ok) {
    const errorData = await res.json().catch(() => ({}));
    const msg = errorData?.error?.message || `Erreur DeepSeek (${res.status})`;
    throw new Error(msg);
  }

  const data = await res.json();
  const content = data?.choices?.[0]?.message?.content || '';
  if (!content.trim()) throw new Error('Réponse IA vide.');

  return { content, usage: data?.usage, model: data?.model || 'deepseek-chat' };
}

/**
 * Envoie une conversation à l'IA et renvoie le texte de réponse.
 * Tente d'abord le proxy serveur (/api/deepseek-chat ou /api/xai-chat).
 * Si le proxy renvoie 500 ou échoue (ex: Netlify serverless sans clé ou local),
 * bascule automatiquement et de façon transparente vers l'API DeepSeek directe.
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

  let data = null;
  let useFallback = false;

  // 1. Essai via endpoint serverless (/api/deepseek-chat ou /api/xai-chat)
  try {
    const endpoint = '/api/deepseek-chat';
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(45000),
    }).catch(async () => {
      // Repli sur /api/xai-chat
      return fetch('/api/xai-chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(45000),
      });
    });

    if (res && res.ok) {
      data = await res.json();
    } else {
      useFallback = true;
    }
  } catch {
    useFallback = true;
  }

  // 2. Repli direct DeepSeek si le serveur proxy est indisponible ou renvoie 500
  if (useFallback || !data?.content) {
    try {
      data = await callDeepSeekDirect(messages, opts);
    } catch (directErr) {
      console.warn('[DeepSeek AI] Direct call fallback failed:', directErr);
      throw directErr;
    }
  }

  const content = (data && data.content) || '';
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
