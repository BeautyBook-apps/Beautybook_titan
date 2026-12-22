// ─── Proxy du service IA pour le chatbot (DeepSeek / xAI) ─────────────────────
import { getSalonServices, getAvailableSlots } from './_lib/salonData.js';
import { deepseekModel } from '../shared/deepseek.js';

function envValue(name) {
  return String(process.env[name] || '').trim().replace(/^['"]|['"]$/g, '');
}

function providers() {
  return [
    {
      name: 'DeepSeek',
      key: envValue('DEEPSEEK_API_KEY'),
      url: 'https://api.deepseek.com/chat/completions',
      model: deepseekModel(envValue('DEEPSEEK_MODEL')),
    },
    {
      name: 'xAI',
      key: envValue('XAI_API_KEY') || envValue('GROK_API_KEY'),
      url: 'https://api.x.ai/v1/chat/completions',
      model: envValue('XAI_CHAT_MODEL') || 'grok-4-1-fast-non-reasoning',
    },
  ].filter(provider => provider.key);
}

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
  const configuredProviders = providers();
  if (!configuredProviders.length) return res.status(503).json({error:'Configurez DEEPSEEK_API_KEY ou XAI_API_KEY dans les variables du serveur.',code:'AI_NOT_CONFIGURED'});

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

  let failure = null;
  for (const provider of configuredProviders) {
    try {
      const upstream = await fetch(provider.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${provider.key}`,
        },
        body: JSON.stringify({
          model: provider.model,
          messages: finalMessages,
          max_tokens: maxTokens,
          temperature: 0.7,
          ...(provider.name === 'DeepSeek' ? { thinking: { type: 'disabled' } } : {}),
        }),
        signal: AbortSignal.timeout(45000),
      });

      const data = await upstream.json().catch(() => ({}));
      if (!upstream.ok) {
        failure = { status: upstream.status, error: data?.error?.message || `Erreur ${provider.name} (${upstream.status})`, code: `${provider.name.toUpperCase()}_ERROR` };
        continue;
      }

      const content = data?.choices?.[0]?.message?.content || '';
      if (!content.trim()) {
        failure = { status: 502, error: `Réponse vide de ${provider.name}.`, code: 'AI_EMPTY_RESPONSE' };
        continue;
      }
      return res.status(200).json({ content, model: data?.model || provider.model, usage: data?.usage });
    } catch (e) {
      failure = { status: 502, error: e?.name === 'TimeoutError' ? `Délai dépassé avec ${provider.name}.` : `Impossible de joindre ${provider.name}.`, code: `${provider.name.toUpperCase()}_UNREACHABLE` };
    }
  }

  const status = failure?.status === 429 ? 429 : 502;
  return res.status(status).json({
    error: failure?.error || 'Le service IA est momentanément indisponible.',
    code: failure?.code || 'AI_PROVIDER_ERROR',
  });
}
