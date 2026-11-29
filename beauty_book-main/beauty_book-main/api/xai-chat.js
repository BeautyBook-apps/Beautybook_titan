// ─── Proxy du service IA pour le chatbot (DeepSeek / xAI) ─────────────────────
import { getSalonServices, getAvailableSlots } from './_lib/salonData.js';

const DEEPSEEK_KEY = process.env.DEEPSEEK_API_KEY;

function cleanMessages(messages) {
  if (!Array.isArray(messages)) return [];
  return messages
    .slice(-16)
    .map((m) => {
      const role = m && (m.role === 'assistant' || m.role === 'system') ? m.role : 'user';
      let content = '';
      if (typeof m?.content === 'string') content = m.content;
      else if (Array.isArray(m?.content)) {
        content = m.content
          .filter((p) => p && p.type === 'text' && typeof p.text === 'string')
          .map((p) => p.text)
          .join('\n');
      }
      return { role, content: content.slice(0, 4000) };
    })
    .filter((m) => m.content.trim().length > 0);
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');

  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Méthode non autorisée.' });
  if (!DEEPSEEK_KEY) return res.status(503).json({error:'Le service IA est momentanément indisponible.',code:'AI_NOT_CONFIGURED'});

  let body = req.body;
  if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = {}; } }
  body = body && typeof body === 'object' ? body : {};

  const messages = cleanMessages(body.messages);
  if (messages.length === 0) return res.status(400).json({ error: 'Aucun message à traiter.' });

  const maxTokens = Math.min(Math.max(parseInt(body.max_tokens, 10) || 800, 50), 2000);
  let systemText = (typeof body.system === 'string' && body.system.trim())
    ? body.system.slice(0, 8000)
    : '';

  const finalMessages = systemText
    ? [{ role: 'system', content: systemText }, ...messages]
    : messages;

  try {
    const upstream = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${DEEPSEEK_KEY}`,
      },
      body: JSON.stringify({
        model: 'deepseek-chat',
        messages: finalMessages,
        max_tokens: maxTokens,
        temperature: 0.7,
      }),
      signal: AbortSignal.timeout(45000),
    });

    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      const msg = data?.error?.message || `Erreur DeepSeek (${upstream.status})`;
      return res.status(upstream.status).json({ error: msg, code: 'DEEPSEEK_ERROR' });
    }

    const content = data?.choices?.[0]?.message?.content || '';
    return res.status(200).json({ content, model: data?.model || 'deepseek-chat', usage: data?.usage });
  } catch (e) {
    return res.status(502).json({
      error: e?.message || 'Impossible de joindre le service IA.',
      code: 'IA_UNREACHABLE',
    });
  }
}
