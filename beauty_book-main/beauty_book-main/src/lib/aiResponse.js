/**
 * Outils communs pour les réponses structurées de Maria/Global.
 * Les modèles peuvent entourer une action JSON de Markdown malgré le prompt.
 * On extrait donc l'action côté application et on ne montre jamais ce protocole
 * interne à l'utilisateur.
 */

function parseCandidate(candidate) {
  if (typeof candidate !== "string") return null;
  const value = candidate.trim().replace(/^```(?:json|action)?\s*/i, "").replace(/\s*```$/i, "");
  if (!value) return null;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function balancedJsonCandidates(source) {
  const result = [];
  let start = -1;
  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let index = 0; index < source.length; index += 1) {
    const char = source[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === '"') inString = false;
      continue;
    }
    if (char === '"') {
      inString = true;
      continue;
    }
    if (char === "{") {
      if (depth === 0) start = index;
      depth += 1;
    } else if (char === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0 && start >= 0) {
        result.push(source.slice(start, index + 1));
        start = -1;
      }
    }
  }
  return result;
}

export function parseStructuredPayload(text, predicate = () => true) {
  const source = String(text || "");
  const candidates = [];
  const fenced = /```(?:json|action)?\s*([\s\S]*?)\s*```/gi;
  let match;
  while ((match = fenced.exec(source))) candidates.push(match[1]);
  candidates.push(...balancedJsonCandidates(source));

  for (const candidate of candidates) {
    const parsed = parseCandidate(candidate);
    if (parsed && predicate(parsed)) return parsed;
  }
  return null;
}

export function parseActionPayload(text, isKnownAction = () => true) {
  return parseStructuredPayload(text, (payload) => (
    typeof payload?.type === "string" && isKnownAction(payload.type)
  ));
}

export function cleanAssistantReply(text) {
  let cleaned = String(text || "");
  const fenced = /```([a-z0-9_-]+)?\s*([\s\S]*?)\s*```/gi;
  cleaned = cleaned.replace(fenced, (whole, language, body) => {
    const payload = parseCandidate(body);
    // JSON/action est un protocole interne, même si le modèle renvoie une
    // action inconnue ou un objet imparfait. Les graphiques ```chart restent
    // disponibles pour MariaMessage et ne passent pas dans cette branche.
    if (/^(json|action)$/i.test(language || "")) return "";
    return language?.toLowerCase() !== "chart" && payload && typeof payload.type === "string" ? "" : whole;
  });

  for (const candidate of balancedJsonCandidates(cleaned)) {
    const payload = parseCandidate(candidate);
    if (payload && typeof payload.type === "string") cleaned = cleaned.replace(candidate, "");
  }

  return cleaned
    .replace(/^\s*```(?:json|action)?\s*```\s*$/i, "")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function actionFallbackReply(action) {
  if (!action?.type) return "Je suis prête à vous aider.";
  if (action.type === "NAVIGATE") return "Je vous ouvre la page demandée.";
  if (action.type === "SEARCH_PRODUCTS") return `Je lance la recherche${action.query ? ` pour « ${action.query} »` : ""}.`;
  if (action.type === "SERVICE_RECAP") return "Voici le récapitulatif de votre réservation.";
  if (action.type === "SERVICE_FORM") return "Je prépare le formulaire de création du service.";
  return "Je m'occupe de votre demande.";
}
