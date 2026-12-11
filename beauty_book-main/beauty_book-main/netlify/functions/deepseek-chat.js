// ─── Netlify Function : DeepSeek AI Proxy ──────────────────────────────────
import { toNetlify } from './_adapter.js';

const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY;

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

  if (!DEEPSEEK_KEY) {
    return res.status(503).json({
      error: 'Le service IA est momentanément indisponible.',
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
  const payload = {
    // `deepseek-flash` is not consistently available on the public
    // DeepSeek chat endpoint. `deepseek-chat` is the stable chat model.
    model: process.env.DEEPSEEK_MODEL || 'deepseek-chat',
    messages,
    max_tokens: maxTokens,
    temperature: 0.7,
  };

  try {
    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_KEY}`,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(40000),
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const msg = data?.error?.message || `Erreur DeepSeek (${upstream.status})`;
      return res.status(upstream.status).json({ error: msg, code: 'DEEPSEEK_ERROR' });
    }

    const content = data?.choices?.[0]?.message?.content || '';
    return res.status(200).json({
      content,
      model: data?.model || 'deepseek-chat',
      usage: data?.usage,
    });
  } catch (err) {
    return res.status(502).json({
      error: err?.message || 'Impossible de joindre DeepSeek.',
      code: 'DEEPSEEK_UNREACHABLE',
    });
  }
});
