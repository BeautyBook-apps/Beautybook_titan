export async function requestMariaChat(body, fetchImpl = globalThis.fetch) {
  // On Netlify, call the function directly first. Some deployments can serve
  // the SPA fallback for a rewrite under /api; that response must not prevent
  // Maria from reaching the actual DeepSeek serverless function. The /api
  // aliases remain useful for local Vite/backend and older deployments.
  const endpoints = import.meta.env?.PROD
    ? ['/.netlify/functions/deepseek-chat', '/api/xai-chat', '/api/deepseek-chat']
    : ['/api/xai-chat', '/api/deepseek-chat', '/.netlify/functions/deepseek-chat'];

  // A real provider error must not send the same paid request twice through
  // two aliases. We only continue when the route itself is missing.
  for (const endpoint of endpoints) {
    let response;
    try {
      response = await fetchImpl(endpoint, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body), signal: AbortSignal.timeout(55000),
      });
    } catch {
      throw Object.assign(new Error('Impossible de joindre Maria. Vérifiez votre connexion puis réessayez.'), { code: 'AI_UNREACHABLE' });
    }
    const data = await response.json().catch(() => null);
    if ([404, 405].includes(response.status) || !data) continue;
    if (!response.ok) {
      throw Object.assign(new Error(data.error || 'Maria est momentanément indisponible.'), {
        status: response.status, code: data.code || 'AI_PROVIDER_ERROR',
      });
    }
    if (typeof data.content !== 'string' || !data.content.trim()) {
      throw Object.assign(new Error('Maria n’a pas reçu de réponse. Réessayez.'), { code: 'AI_EMPTY_RESPONSE' });
    }
    return data;
  }
  throw Object.assign(new Error('Maria n’est pas disponible sur cette version du site.'), { code: 'AI_ENDPOINT_UNAVAILABLE' });
}

export function mariaChatErrorMessage(error) {
  if (error?.code === 'AI_NOT_CONFIGURED' || error?.code === 'AI_ENDPOINT_UNAVAILABLE') {
    return 'Maria n’est pas encore disponible sur ce site. La configuration du service doit être complétée.';
  }
  if (error?.code === 'AI_RATE_LIMIT' || error?.status === 429) return 'Maria reçoit beaucoup de demandes. Réessayez dans quelques instants.';
  if (error?.code === 'AI_UNREACHABLE') return 'Impossible de joindre Maria. Vérifiez votre connexion puis réessayez.';
  if (error?.code === 'AI_EMPTY_RESPONSE') return 'Maria n’a pas reçu de réponse. Réessayez.';
  // Provider authentication (the server's API key) is unrelated to the
  // customer's account. Never tell them to sign out to repair an AI outage.
  return 'Maria rencontre un problème de service. Il n’est pas nécessaire de vous reconnecter ; réessayez plus tard.';
}
