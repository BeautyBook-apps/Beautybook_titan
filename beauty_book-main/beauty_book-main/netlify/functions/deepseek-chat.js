// ─── Netlify Function : DeepSeek AI Proxy ──────────────────────────────────
import { toNetlify } from './_adapter.js';

const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY || 'sk-8943d0f4ce254f0fa9b92bd0121a3474';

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
      if (typeof m.content === 'string') content = m.content;
      else if (Array.isArray(m.content)) {
        content = m.content
          .filter(p => p && (p.type === 'text' || typeof p.text === 'string'))
          .map(p => p.text || '')
          .join('\n');
      } else if (m.content != null) {
        content = String(m.content);
      }
      if (content.trim()) {
        result.push({ role, content: content.slice(0, 4000) });
      }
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
    model: 'deepseek-chat',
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
