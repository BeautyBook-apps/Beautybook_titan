// ─── Netlify Function : DeepSeek AI Proxy ──────────────────────────────────
import { toNetlify } from './_adapter.js';

const cleanEnv = name => String(process.env[name] || '').trim().replace(/^['"]|['"]$/g, '');
const DEEPSEEK_KEY = cleanEnv('DEEPSEEK_API_KEY');
const XAI_KEY = cleanEnv('XAI_API_KEY') || cleanEnv('GROK_API_KEY');

function cleanMessages(messages, systemPrompt) {
  const result = [];
  if (systemPrompt && typeof systemPrompt === 'string' && systemPrompt.trim()) {
    result.push({ role: 'system', content: systemPrompt.trim().slice(0, 8000) });
  }

  if (Array.isArray(messages)) {
    for (const m of messages.slice(-16)) {
      if (!m) continue;
      const role = m.role === 'assistant' ? 'assistant' : m.role === 'system' ? 'system' : 'user';
      let content = '';
      if (typeof m.content === 'string') content = m.content.slice(0,4000);
      else if (Array.isArray(m.content) && role === 'user') {
        content = m.content.slice(0,6).map(part => {
          if (part?.type === 'text' && typeof part.text === 'string') return {type:'text',text:part.text.slice(0,4000)};
          const url=part?.type === 'image_url' ? part.image_url?.url : '';
          if (typeof url === 'string' && (/^https:\/\//.test(url) || /^data:image\/(jpeg|png|webp);base64,/.test(url))) {
            return {type:'image_url',image_url:{url,detail:part.image_url?.detail || 'high'}};
          }
          return null;
        }).filter(Boolean);
      } else if (m.content != null) content=String(m.content).slice(0,4000);
      if (Array.isArray(content) ? content.length : content.trim()) result.push({role,content});
    }
  }
  return result;
}

async function requestProvider({ url, key, payload, provider }) {
  try {
    const upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(45000),
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return {
        ok: false,
        status: upstream.status,
        error: data?.error?.message || `Erreur ${provider} (${upstream.status})`,
        code: `${provider.toUpperCase()}_ERROR`,
      };
    }
    return { ok: true, data };
  } catch (error) {
    return {
      ok: false,
      status: 502,
      error: error?.name === 'TimeoutError' ? `Délai dépassé avec ${provider}.` : `Impossible de joindre ${provider}.`,
      code: `${provider.toUpperCase()}_UNREACHABLE`,
    };
  }
}

export default toNetlify(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') {
    return res.status(204).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Méthode non autorisée.' });
  }

  if (!DEEPSEEK_KEY && !XAI_KEY) {
    return res.status(503).json({
      error: 'Configurez DEEPSEEK_API_KEY ou XAI_API_KEY dans les variables du serveur.',
      code: 'AI_NOT_CONFIGURED',
    });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { body = {}; }
  }
  body = body && typeof body === 'object' ? body : {};

  const messages = cleanMessages(body.messages, body.system);
  if (messages.length === 0) {
    return res.status(400).json({ error: 'Aucun message à traiter.' });
  }

  const maxTokens = Math.min(Math.max(parseInt(body.max_tokens, 10) || 800, 50), 2000);
  const providers = [
    DEEPSEEK_KEY && {
      name: 'DeepSeek',
      key: DEEPSEEK_KEY,
      url: 'https://api.deepseek.com/chat/completions',
      model: cleanEnv('DEEPSEEK_MODEL') || 'deepseek-chat',
    },
    XAI_KEY && {
      name: 'xAI',
      key: XAI_KEY,
      url: 'https://api.x.ai/v1/chat/completions',
      model: cleanEnv('XAI_CHAT_MODEL') || 'grok-4-1-fast-non-reasoning',
    },
  ].filter(Boolean);

  let failure = null;
  for (const provider of providers) {
    const result = await requestProvider({
      url: provider.url,
      key: provider.key,
      provider: provider.name,
      payload: {
        model: provider.model,
        messages,
        max_tokens: maxTokens,
        temperature: 0.7,
      },
    });
    if (result.ok) {
      const content = result.data?.choices?.[0]?.message?.content || '';
      return res.status(200).json({
        content,
        model: result.data?.model || provider.model,
        usage: result.data?.usage,
      });
    }
    failure = result;
  }

  const status = failure?.status === 429 ? 429 : 502;
  return res.status(status).json({
    error: failure?.error || 'Le service IA est momentanément indisponible.',
    code: failure?.code || 'AI_PROVIDER_ERROR',
  });
});
