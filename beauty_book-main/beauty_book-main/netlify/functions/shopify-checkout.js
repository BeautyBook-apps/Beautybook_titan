const API_VERSION = String(process.env.SHOPIFY_API_VERSION || process.env.VITE_SHOPIFY_API_VERSION || '2026-07').trim();

function json(statusCode, body, isWebRequest = false) {
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  };
  if (isWebRequest) return new Response(JSON.stringify(body), { status: statusCode, headers });
  return { statusCode, headers, body: JSON.stringify(body) };
}

function getConfig() {
  const domain = String(process.env.SHOPIFY_DOMAIN || process.env.VITE_SHOPIFY_DOMAIN || '')
    .trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  const token = String(process.env.SHOPIFY_STOREFRONT_TOKEN || process.env.VITE_SHOPIFY_STOREFRONT_TOKEN || '').trim();
  return { domain, token };
}

function requestMeta(eventOrRequest) {
  const isWebRequest = typeof eventOrRequest?.headers?.get === 'function';
  const method = isWebRequest ? eventOrRequest.method : eventOrRequest.httpMethod;
  const forwardedFor = isWebRequest
    ? (eventOrRequest.headers.get('x-nf-client-connection-ip') || eventOrRequest.headers.get('x-forwarded-for') || '')
    : (eventOrRequest.headers?.['x-nf-client-connection-ip'] || eventOrRequest.headers?.['x-forwarded-for'] || eventOrRequest.requestContext?.identity?.sourceIp || '');
  return { isWebRequest, method: String(method || 'GET').toUpperCase(), buyerIp: String(forwardedFor).split(',')[0].trim() };
}

async function readBody(eventOrRequest, isWebRequest) {
  if (isWebRequest) return eventOrRequest.json().catch(() => null);
  try { return JSON.parse(eventOrRequest.body || '{}'); } catch { return null; }
}

export default async function handler(eventOrRequest) {
  const { isWebRequest, method, buyerIp } = requestMeta(eventOrRequest);
  if (method !== 'POST') return json(405, { success: false, code: 'METHOD_NOT_ALLOWED', error: 'Méthode non autorisée.' }, isWebRequest);

  const { domain, token } = getConfig();
  if (!domain || !token) {
    return json(503, { success: false, code: 'SHOPIFY_NOT_CONFIGURED', error: 'Le paiement Shopify n’est pas configuré sur ce déploiement.' }, isWebRequest);
  }

  const body = await readBody(eventOrRequest, isWebRequest);
  const rawLines = Array.isArray(body?.items) && body.items.length
    ? body.items
    : [{ variantId: body?.variantId, quantity: body?.quantity }];
  const groupedLines = new Map();
  for (const rawLine of rawLines) {
    const variantId = String(rawLine?.variantId || rawLine?.variant_id || '').trim();
    const quantity = Math.min(Math.max(Number.parseInt(rawLine?.quantity || '1', 10) || 1, 1), 25);
    if (!/^gid:\/\/shopify\/ProductVariant\/\d+$/.test(variantId)) {
      return json(400, { success: false, code: 'INVALID_VARIANT', error: 'Variante Shopify invalide.' }, isWebRequest);
    }
    groupedLines.set(variantId, (groupedLines.get(variantId) || 0) + quantity);
  }
  const lines = [...groupedLines.entries()].map(([variantId, quantity]) => ({ variantId, quantity }));
  if (!lines.length || lines.length > 25 || lines.some(line => line.quantity > 25)) {
    return json(400, { success: false, code: 'INVALID_VARIANT', error: 'Variante Shopify invalide.' }, isWebRequest);
  }

  const address = body?.address && typeof body.address === 'object' ? body.address : {};
  const countryCode = /^[A-Z]{2}$/.test(String(body?.countryCode || '').toUpperCase())
    ? String(body.countryCode).toUpperCase()
    : 'FR';
  const input = {
    lines: lines.map(line => ({ merchandiseId: line.variantId, quantity: line.quantity })),
    ...(body?.email || address.phone ? {
      buyerIdentity: {
        ...(body?.email ? { email: String(body.email).trim().slice(0, 254) } : {}),
        ...(address.phone ? { phone: String(address.phone).trim().slice(0, 40) } : {}),
        countryCode,
      },
    } : {}),
    attributes: Object.entries({
      'Prénom': address.firstName,
      'Nom': address.lastName,
      Adresse: address.address1,
      'Complément': address.address2,
      Ville: address.city,
      'Code postal': address.zip,
      Pays: countryCode,
    }).filter(([, value]) => String(value || '').trim()).map(([key, value]) => ({ key, value: String(value).trim().slice(0, 255) })),
  };

  const query = `mutation CreateCart($input: CartInput!) {
    cartCreate(input: $input) {
      cart {
        id checkoutUrl
        lines(first: 25) { nodes { quantity merchandise { ... on ProductVariant { id availableForSale } } } }
      }
      userErrors { field message code }
    }
  }`;

  try {
    const response = await fetch(`https://${domain}/api/${API_VERSION}/graphql.json`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Storefront-Access-Token': token,
        ...(buyerIp ? { 'Shopify-Storefront-Buyer-IP': buyerIp } : {}),
      },
      body: JSON.stringify({ query, variables: { input } }),
      signal: AbortSignal.timeout(15000),
    });
    const payload = await response.json().catch(() => ({}));
    const result = payload.data?.cartCreate;
    const message = payload.errors?.[0]?.message || result?.userErrors?.[0]?.message;
    const returnedLines = result?.cart?.lines?.nodes || [];
    const validLines = lines.every(expected => returnedLines.some(line => line?.quantity === expected.quantity && line?.merchandise?.id === expected.variantId));
    if (!response.ok || message || !result?.cart?.checkoutUrl || !validLines) {
      return json(502, { success: false, code: 'SHOPIFY_CHECKOUT_FAILED', error: message || `Shopify a répondu avec le statut ${response.status}.` }, isWebRequest);
    }
    if (returnedLines.some(line => line?.merchandise?.availableForSale === false)) {
      return json(409, { success: false, code: 'VARIANT_UNAVAILABLE', error: 'Cette variante n’est plus disponible.' }, isWebRequest);
    }

    const checkoutUrl = new URL(result.cart.checkoutUrl);
    if (checkoutUrl.protocol !== 'https:' || !checkoutUrl.hostname.endsWith('.myshopify.com')) {
      return json(502, { success: false, code: 'INVALID_CHECKOUT_URL', error: 'Shopify a renvoyé une adresse de paiement invalide.' }, isWebRequest);
    }
    return json(200, { success: true, checkoutUrl: checkoutUrl.href }, isWebRequest);
  } catch (error) {
    return json(502, { success: false, code: 'SHOPIFY_CHECKOUT_FAILED', error: error?.message || 'Shopify est temporairement indisponible.' }, isWebRequest);
  }
}
