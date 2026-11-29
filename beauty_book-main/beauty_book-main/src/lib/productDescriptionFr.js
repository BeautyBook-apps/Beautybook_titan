const COLOR_FR = Object.freeze({
  black: 'Noir', 'wine red': 'Rouge bordeaux', orange: 'Orange',
  'dark brown': 'Marron foncé', 'light brown': 'Marron clair',
  'light gold': 'Blond doré clair', 'light yellow': 'Jaune clair',
  'deep yellow': 'Jaune soutenu', pink: 'Rose', 'off-white': 'Blanc cassé',
});

const FIELD_TRANSLATIONS = Object.freeze({
  material: 'Matière', 'cap construction': 'Construction du bonnet',
  'cap size': 'Dimensions de la base', 'length options': 'Longueurs proposées',
  processing: 'Fabrication', 'color variations': 'Coloris proposés',
  size: 'Dimensions', options: 'Options', variations: 'Variantes',
});

function normalizeText(value) {
  return String(value || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li|h[1-6])\s*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[\uFFFD]+/g, ' ')
    .replace(/\?{2,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function translateColors(value) {
  return String(value || '').split(',').map(part => {
    const clean = part.trim();
    return COLOR_FR[clean.toLowerCase()] || clean;
  }).filter(Boolean).join(', ');
}

function frenchValue(value) {
  return translateColors(String(value || '')
    .replace(/High-temperature synthetic fiber/gi, 'Fibre synthétique résistante aux hautes températures')
    .replace(/glossy high-temperature silk/gi, 'fibre brillante résistante aux hautes températures')
    .replace(/Semi-hand-tied lace front mechanism cap/gi, 'Bonnet lace front semi-noué à la main')
    .replace(/realistic scalp base/gi, 'base effet cuir chevelu réaliste')
    .replace(/Machine-made wig with pre-plucked hairline/gi, 'Perruque fabriquée à la machine avec ligne frontale pré-épilée')
    .replace(/detailed weight increments per length/gi, 'poids progressif selon la longueur')
    .replace(/(\d+)\s*inch/gi, '$1 pouces')
    .replace(/\s+to\s+/gi, ' à ')
    .replace(/(\d+)\s*\*\s*(\d+)\s*cm/gi, '$1 × $2 cm'));
}

function optionValues(product, matcher) {
  const option = (product?.options || []).find(item => matcher.test(String(item?.name || '')));
  return (option?.values || []).map(value => frenchValue(value));
}

function capture(source, label, nextLabels) {
  const boundary = nextLabels.map(item => item.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const end = boundary
    ? `(?=\\s+(?:${boundary})\\s*:|\\s+Packing List|$)`
    : '(?=\\s+Packing List|$)';
  const pattern = new RegExp(`${label}\\s*:\\s*(.+?)${end}`, 'i');
  return normalizeText(source.match(pattern)?.[1] || '');
}

export function buildFrenchProductDescription(rawDescription, product = {}) {
  const source = normalizeText(rawDescription).replace(/Packing List[\s\S]*$/i, '').trim();
  const title = String(product.title || product.name || '').toLowerCase();
  const isWig = /wig|perruque|lace|hair/.test(`${title} ${source.toLowerCase()}`);
  const details = [];
  const labels = ['Material', 'Cap Construction', 'Cap Size', 'Length Options', 'Processing', 'Color Variations'];
  labels.forEach((label, index) => {
    const value = capture(source, label, labels.slice(index + 1));
    if (value) details.push({ label: FIELD_TRANSLATIONS[label.toLowerCase()] || label, value: frenchValue(value) });
  });

  const colors = optionValues(product, /color$|couleur/i);
  const lengths = optionValues(product, /classification|length|longueur|taille/i);
  if (colors.length && !details.some(item => item.label === 'Coloris proposés')) {
    details.push({ label: 'Coloris proposés', value: colors.join(', ') });
  }
  if (lengths.length && !details.some(item => item.label === 'Longueurs proposées')) {
    details.push({ label: 'Longueurs proposées', value: lengths.join(', ') });
  }

  const highlights = [];
  if (/Natural Look/i.test(source)) highlights.push({ title: 'Rendu naturel', text: 'Texture souple, volumineuse et réaliste, adaptée à un usage quotidien.' });
  if (/Heat-Resistant Fiber/i.test(source)) highlights.push({ title: 'Fibre résistante', text: 'La fibre synthétique haute température aide la coiffure à conserver sa forme.' });
  if (/Versatile Styling/i.test(source)) highlights.push({ title: 'Coiffage polyvalent', text: 'Coupe longue et lisse avec raie au milieu et frange ajustable.' });
  if (/Multiple Color Options/i.test(source) || colors.length) highlights.push({ title: 'Plusieurs coloris', text: colors.length ? colors.join(', ') : 'Disponible dans plusieurs nuances.' });

  const packageMatch = normalizeText(rawDescription).match(/Packing List\s+(.+?)(?=[\uFFFD?]{2,}|$)/i);
  const packageContents = [];
  if (/wig\s*\*\s*1/i.test(packageMatch?.[1] || '')) packageContents.push('1 perruque');
  if (/OPP bag\s*\*\s*1/i.test(packageMatch?.[1] || '')) packageContents.push('1 sachet de protection OPP');

  let summary;
  if (isWig) {
    const capSize = details.find(item => item.label === 'Dimensions de la base')?.value;
    summary = `Une perruque synthétique longue et lisse pensée pour offrir un rendu naturel au quotidien. Sa lace front avec ligne pré-épilée améliore l’effet au niveau du front${capSize ? `, tandis que sa base ${capSize.toLowerCase()} facilite une pose réaliste` : ''}.`;
  } else {
    summary = 'Ce produit a été sélectionné pour répondre à vos besoins beauté. Retrouvez ci-dessous ses caractéristiques, les variantes proposées et les informations utiles communiquées par le vendeur avant de choisir votre modèle.';
  }

  const notes = [];
  if (/synthetic/i.test(source)) notes.push('Il s’agit d’une fibre synthétique.');
  if (/Heat-Resistant|high-temperature/i.test(source)) notes.push('La fibre est annoncée comme résistante à la chaleur, mais aucune température maximale n’est indiquée.');
  if (colors.length || lengths.length) notes.push('Sélectionnez soigneusement le coloris et la longueur avant l’achat.');

  return { summary, highlights, details, packageContents, notes };
}
