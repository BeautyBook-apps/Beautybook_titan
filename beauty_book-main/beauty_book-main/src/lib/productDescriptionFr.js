const COLOR_FR = Object.freeze({
  black: 'Noir', 'wine red': 'Rouge bordeaux', orange: 'Orange',
  'dark brown': 'Marron foncé', 'light brown': 'Marron clair',
  'light gold': 'Blond doré clair', 'light yellow': 'Jaune clair',
  'deep yellow': 'Jaune soutenu', pink: 'Rose', 'off-white': 'Blanc cassé',
  white: 'Blanc', grey: 'Gris', gray: 'Gris', red: 'Rouge', blue: 'Bleu',
  green: 'Vert', purple: 'Violet', beige: 'Beige', brown: 'Marron',
  nude: 'Nude', gold: 'Doré', silver: 'Argenté',
});

const FIELD_TRANSLATIONS = Object.freeze({
  material: 'Matière', 'cap construction': 'Construction du bonnet',
  'cap size': 'Dimensions de la base', 'length options': 'Longueurs proposées',
  processing: 'Fabrication', 'color variations': 'Coloris proposés',
  size: 'Dimensions / Taille', options: 'Options', variations: 'Variantes',
  brand: 'Marque', volume: 'Contenance', capacity: 'Contenance',
  ingredients: 'Ingrédients clés', formula: 'Formulation',
  skin_type: 'Type de peau', hair_type: 'Type de cheveux',
  weight: 'Poids', origin: 'Origine', model: 'Modèle',
  power: 'Puissance', voltage: 'Tension', warranty: 'Garantie',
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
    .replace(/High-temperature synthetic fiber/gi, 'Fibre synthétique haute température')
    .replace(/glossy high-temperature silk/gi, 'Fibre soyeuse résistante aux hautes températures')
    .replace(/Semi-hand-tied lace front mechanism cap/gi, 'Bonnet lace front semi-noué à la main')
    .replace(/realistic scalp base/gi, 'Base effet cuir chevelu réaliste')
    .replace(/Machine-made wig with pre-plucked hairline/gi, 'Perruque confectionnée machine avec ligne frontale pré-épilée')
    .replace(/detailed weight increments per length/gi, 'Poids progressif selon la longueur')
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

/**
 * Détecte la catégorie principale et le profil du produit
 */
export function detectProductCategory(product = {}, text = '') {
  const haystack = `${product.title || product.name || ''} ${product.category || ''} ${product.sub_category || ''} ${product.productType || ''} ${(product.tags || []).join(' ')} ${text}`.toLowerCase();

  if (/wig|perruque|lace|closure|frontal|tissage|extensions?|mèches?|postiche|topper|synthetic hair|fibre synthétique|cheveux naturels|cheveux humains/i.test(haystack)) {
    return 'wigs_hair';
  }
  if (/sérum|serum|crème|creme|hydrat|anti-âge|anti-rides|contour des yeux|acide hyaluronique|vitamine c|niacinamide|rétinol|peeling|lotion|nettoyant visage|masque visage|exfoliant|gommage visage|spf|solaire|dermato/i.test(haystack)) {
    return 'skincare';
  }
  if (/rouge à lèvres|lipstick|mascara|fond de teint|foundation|fard|palette|gloss|eyeliner|blush|poudre libre|anticernes|correcteur|highlighter|sourcils|vernis|faux-cils|maquillag/i.test(haystack)) {
    return 'makeup';
  }
  if (/shampoing|shampoo|après-shampoing|conditioner|masque capillaire|huile cheveux|botox capillaire|lissage|kératine|keratine|cuir chevelu|antipelliculaire|démêlant|soin capillaire/i.test(haystack)) {
    return 'haircare';
  }
  if (/parfum|eau de parfum|eau de toilette|fragrance|brume|musc|oud|cologne/i.test(haystack)) {
    return 'perfume';
  }
  if (/lisseur|fer à lisser|fer à boucler|boucleur|sèche-cheveux|seche-cheveux|brosse lissante|brosse soufflante|tondeuse|épilateur|lampe uv|appareil|chauffe/i.test(haystack)) {
    return 'electrical_tools';
  }
  if (/robe|jupe|combinaison|lingerie|soutien-gorge|culotte|chemisier|blouse|top femme|débardeur/i.test(haystack)) {
    return 'clothing_women';
  }
  if (/chemise homme|costume|polo|jean homme|caleçon|boxer/i.test(haystack)) {
    return 'clothing_men';
  }
  if (/vêtement|pantalon|pull|veste|manteau|t-shirt|tshirt|short|legging|peignoir|pyjama/i.test(haystack)) {
    return 'clothing_general';
  }
  if (/chaussure|basket|sneaker|escarpin|talon|botte|bottine|sandale|sac à main|pochette|cabas|maroquinerie|portefeuille/i.test(haystack)) {
    return 'shoes_bags';
  }
  if (/collier|bracelet|boucles? d'oreilles?|bague|pendentif|montre|bijou|parure|foulard|écharpe|ceinture|lunettes/i.test(haystack)) {
    return 'jewelry_accessories';
  }
  if (/bébé|baby|enfant|kid|naissance|layette|pyjama bébé|body bébé|gigoteuse|puériculture|jouet|doudou|bavoir|biberon/i.test(haystack)) {
    return 'baby_child';
  }
  if (/grossiste|lot de|pack|conditionnement|carton/i.test(haystack)) {
    return 'grossiste';
  }
  return 'general_beauty';
}

/**
 * Génère les normes et consignes de sécurité européennes officielles applicables
 */
export function getCategorySafetyStandards(categoryKey, product = {}) {
  const brand = product.brand || product.vendor || 'Boutique BeautyBook';

  switch (categoryKey) {
    case 'skincare':
    case 'makeup':
    case 'haircare':
    case 'perfume':
      return {
        categoryLabel: 'Produits cosmétiques & Soins de beauté',
        badges: [
          'Conforme CE',
          'Règlement (CE) n° 1223/2009',
          'Norme ISO 22716 (BPF)',
          'Conformité REACH',
          'Déclaration CPNP',
          'Sans tests sur animaux',
        ],
        standards: [
          {
            title: 'Règlement Européen (CE) n° 1223/2009',
            description: 'Produit cosmétique soumis à une évaluation toxicologique approfondie de la sécurité humaine (Dossier d’Information Produit - DIP) et enregistré au portail européen CPNP.',
          },
          {
            title: 'Norme Internationale ISO 22716:2007 (BPF)',
            description: 'Confectionné selon les Bonnes Pratiques de Fabrication garantissant une hygiène irréprochable, une pureté microbiologique et une traçabilité intégrale de chaque lot.',
          },
          {
            title: 'Règlement REACH (CE) n° 1907/2006',
            description: 'Garantie d’absence de substances cancérogènes, mutagènes ou toxiques pour la reproduction (CMR), ainsi que de métaux lourds prohibés.',
          },
          {
            title: 'Étiquetage INCI & PAO Certifié',
            description: 'Composition détaillée en nomenclature internationale avec allergènes déclarés. Mention claire de la Période Après Ouverture (PAO) sur l’emballage.',
          },
        ],
        precautions: [
          'Effectuez un test de tolérance cutanée dans le pli du coude 24h avant la première utilisation.',
          'Usage externe uniquement. Évitez tout contact direct avec les yeux et les muqueuses.',
          'Conservez le flacon bien fermé, à l’abri de la chaleur, de l’humidité et de la lumière directe.',
          'Ne pas appliquer sur une peau irritée, lésée ou immédiatement après un peeling fort.',
          'Tenir hors de portée des jeunes enfants.',
        ],
        legalNotice: `Commercialisé en conformité avec les réglementations de l’ANSM et de la Commission européenne. Distribué sous la traçabilité de ${brand}.`,
      };

    case 'wigs_hair':
      return {
        categoryLabel: 'Perruques, Lace Front & Fibres capillaires',
        badges: [
          'Conforme GPSR (UE 2023/988)',
          'Fibre Haute Température',
          'Contact Cutané Hypoallergénique',
          'Sans Solvants Toxiques',
          'Traçabilité Contrôlée',
        ],
        standards: [
          {
            title: 'Règlement Sécurité Générale des Produits (GPSR - Règlement UE 2023/988)',
            description: 'Validation de l’innocuité mécanique et chimique des matières pour un contact prolongé et quotidien avec le cuir chevelu.',
          },
          {
            title: 'Sécurité Thermique & Résistance à la Flamme',
            description: 'Fibre synthétique ignifugée haute performance conçue pour limiter les risques de fusion thermique et supporter le coiffage modéré.',
          },
          {
            title: 'Tulle & Bonnets Respirants Hypoallergéniques',
            description: 'Matériaux de bonnet conçus sans formaldéhyde résiduel, sans colles caustiques et limitant les frottements sur les zones sensibles de la racine.',
          },
        ],
        precautions: [
          'Éloignez impérativement la fibre des flammes ouvertes, briquets, bougies et braises.',
          'N’utilisez un appareil chauffant (fer) que dans la limite maximale conseillée (150°C à 180°C max selon modèle). Effectuez toujours un test sur une mèche discrète.',
          'Nettoyez avec de l’eau tiède et un shampoing doux sans frotter vigoureusement, puis laissez sécher à l’air libre.',
          'Vérifiez la tension des attaches et peignes de maintien pour préserver le confort de votre cuir chevelu.',
          'Conservez sur un porte-perruque propre et à l’abri de la poussière.',
        ],
        legalNotice: `Conforme aux exigences européennes de sécurité des articles textiles et capillaires en contact prolongé avec la peau.`,
      };

    case 'electrical_tools':
      return {
        categoryLabel: 'Appareils électriques & Outils chauffants',
        badges: [
          'Marquage CE Obligatoire',
          'Directive Basse Tension 2014/35/UE',
          'Directive CEM 2014/30/UE',
          'Norme NF EN 60335-2-23',
          'Protection Anti-surchauffe',
          'RoHS & DEEE Conforme',
        ],
        standards: [
          {
            title: 'Marquage CE & Directive Basse Tension (DBT 2014/35/UE)',
            description: 'Appareil électrique testé en laboratoire certifié pour garantir une isolation électrique absolue (classe II) contre tout risque d’électrocution.',
          },
          {
            title: 'Directive Compatibilité Électromagnétique (CEM 2014/30/UE)',
            description: 'Ne perturbe aucun réseau domestique et présente une immunité élevée contre les interférences électriques.',
          },
          {
            title: 'Norme NF EN 60335-1 et NF EN 60335-2-23',
            description: 'Exigences strictes de sécurité pour appareils électriques destinés aux soins de la peau et des cheveux, incluant la régulation thermique.',
          },
          {
            title: 'Protection Thermique & Coupure Automatique',
            description: 'Équipé de thermistances de sécurité qui coupent automatiquement l’alimentation en cas de surchauffe anormale.',
          },
        ],
        precautions: [
          'Ne jamais utiliser ni poser l’appareil à proximité immédiate d’une baignoire, douche ou lavabo rempli d’eau (danger de mort par électrocution).',
          'Débranchez systématiquement l’appareil après utilisation et laissez-le refroidir sur une surface thermorésistante.',
          'Ne pas enrouler le cordon électrique autour de l’appareil chaud pour éviter d’endommager l’isolant.',
          'Gardez hors de portée des enfants lorsque l’appareil est chaud ou branché.',
          'En cas de câble endommagé ou d’appareil tombé dans l’eau, ne plus l’utiliser.',
        ],
        legalNotice: `Conforme aux directives européennes d’équipements basse tension et soumis à la filière de recyclage DEEE.`,
      };

    case 'clothing_women':
    case 'clothing_men':
    case 'clothing_general':
      return {
        categoryLabel: 'Prêt-à-porter & Articles textiles',
        badges: [
          'Norme Oeko-Tex Standard 100',
          'Règlement UE n° 1007/2011',
          'Conformité REACH',
          'GPSR (UE 2023/988)',
          'Teintures sans substances azoïques',
        ],
        standards: [
          {
            title: 'Contrôle Oeko-Tex Standard 100 & REACH',
            description: 'Fibres et teintures rigoureusement contrôlées pour exclure les substances chimiques nocives, métaux lourds, formaldéhydes et pesticides.',
          },
          {
            title: 'Règlement UE n° 1007/2011 sur l’étiquetage textile',
            description: 'Composition détaillée des fibres et instructions d’entretien conformes aux symboles normalisés COFREET.',
          },
          {
            title: 'Sécurité Générale des Produits (GPSR UE 2023/988)',
            description: 'Résistance des coutures, tenue des teintures au lavage et absence de pièces coupantes.',
          },
        ],
        precautions: [
          'Il est recommandé de laver le vêtement avant la première utilisation.',
          'Respectez scrupuleusement les consignes de température et de repassage inscrites sur l’étiquette intérieure.',
          'Séparez les couleurs claires et foncées lors des premiers lavages.',
          'Pour les pièces avec élastiques ou dentelles délicates, privilégiez un filet de lavage.',
        ],
        legalNotice: `Article textile certifié conforme aux normes d’innocuité cutanée de l’Union Européenne.`,
      };

    case 'baby_child':
      return {
        categoryLabel: 'Articles de puériculture & Enfants',
        badges: [
          'Marquage CE & Normes EN 71',
          'Décret Puériculture 91-1292',
          'Garanti Sans Bisphénol A (BPA)',
          'Sans Phtalates',
          'Norme Cordons NF EN 14682',
        ],
        standards: [
          {
            title: 'Norme Européenne EN 71 (parties 1, 2, 3)',
            description: 'Sécurité mécanique (aucun petit élément détachable risquant l’étouffement), ininflammabilité et neutralité chimique totale.',
          },
          {
            title: 'Décret Français Puériculture n° 91-1292',
            description: 'Exigences de sécurité strictes garantissant une protection maximale pour la santé et le bien-être des nourrissons.',
          },
          {
            title: 'Exclusion totale des perturbateurs endocriniens',
            description: 'Matériaux certifiés 100% sans Bisphénol A (BPA), sans phtalates et sans métaux lourds.',
          },
        ],
        precautions: [
          'Vérifiez systématiquement l’intégrité du produit avant de le confier à un enfant.',
          'Retirez l’ensemble des emballages plastiques et étiquettes pour prévenir tout risque d’étouffement.',
          'Lavez soigneusement à l’eau chaude ou selon les conseils d’entretien avant premier usage.',
          'Ne laissez jamais un bébé sans surveillance d’un adulte.',
        ],
        legalNotice: `Conforme aux exigences rigoureuses du décret français relatif à la sécurité des articles de puériculture.`,
      };

    case 'jewelry_accessories':
      return {
        categoryLabel: 'Bijoux, Montres & Accessoires de mode',
        badges: [
          'Norme Anti-allergie NF EN 1811',
          'Règlement REACH Annexe XVII',
          'Sans Nickel toxique',
          'Sans Plomb (< 0,05%)',
          'Sans Cadmium (< 0,01%)',
        ],
        standards: [
          {
            title: 'Norme NF EN 1811 (Règlement REACH)',
            description: 'Taux de libération de nickel rigoureusement inférieur aux seuils légaux afin d’empêcher les allergies de contact et dermatites.',
          },
          {
            title: 'Contrôle des Métaux Lourds (Plomb & Cadmium)',
            description: 'Alliages contrôlés et certifiés exempts de métaux lourds toxiques conformément aux directives européennes.',
          },
        ],
        precautions: [
          'Évitez le contact direct avec le parfum, l’eau de javel, le chlore de piscine et les solvants ménagers.',
          'Retirez vos bijoux avant le bain, le sport ou le coucher pour préserver l’éclat de la finition.',
          'Nettoyez délicatement avec une chamoisine douce et sèche.',
          'Conserver dans un écrin individuel pour éviter les rayures.',
        ],
        legalNotice: `Article conforme à l’annexe XVII du règlement REACH relatif à la limitation des substances chimiques.`,
      };

    case 'shoes_bags':
      return {
        categoryLabel: 'Chaussures & Maroquinerie',
        badges: [
          'Directive Européenne 94/11/CE',
          'Règlement REACH',
          'GPSR (UE 2023/988)',
          'Sans Chrome VI toxique',
          'Semelles Adhérentes Testées',
        ],
        standards: [
          {
            title: 'Directive Européenne 94/11/CE (Étiquetage Chaussures)',
            description: 'Indication réglementaire des matériaux composant la tige, la doublure et la semelle extérieure (cuir, textile ou synthétique).',
          },
          {
            title: 'Conformité REACH & Contrôle du Chrome VI',
            description: 'Cuirs tannés sans résidus de Chrome VI oxydé, prévenant les allergies cutanées.',
          },
        ],
        precautions: [
          'Imperméabilisez régulièrement les matières sensibles (cuir, daim, nubuck) avant sortie sous la pluie.',
          'Laissez sécher à l’air libre loin d’une source de chaleur directe (radiateur).',
          'Utilisez un chausse-pied pour préserver la forme du contrefort arrière.',
        ],
        legalNotice: `Conforme aux directives d’innocuité et d’étiquetage des matières premières en vigueur dans l’Union européenne.`,
      };

    case 'grossiste':
    case 'general_beauty':
    default:
      return {
        categoryLabel: 'Produits de consommation & Beauté',
        badges: [
          'Conformité CE',
          'GPSR (Règlement UE 2023/988)',
          'Traçabilité Contrôlée',
          'Conformité REACH',
          'Garantie Légale de Conformité',
        ],
        standards: [
          {
            title: 'Règlement Sécurité Générale des Produits (GPSR UE 2023/988)',
            description: 'Obligation légale de mise sur le marché d’articles sûrs, traçables et disposant de notices explicatives en langue française.',
          },
          {
            title: 'Traçabilité et Conformité Marchande Européenne',
            description: 'Identification vérifiée du fournisseur, présence des références de lot et contrôle à l’importation.',
          },
        ],
        precautions: [
          'Lisez attentivement la notice et l’emballage avant la première utilisation.',
          'Respectez scrupuleusement la destination du produit et les conseils d’entretien.',
          'Conservez le produit dans un endroit sec, tempéré et hors de portée des jeunes enfants.',
          'En cas de défaut visible ou d’inconfort, cessez l’utilisation et contactez le support.',
        ],
        legalNotice: `Bénéficie de la garantie légale de conformité de 2 ans et des engagements de sécurité BeautyBook.`,
      };
  }
}

/**
 * Génère un résumé sur mesure et valorisant lorsque la description brute est sommaire
 */
function buildAdaptiveSummary(categoryKey, product = {}, cleanedSource = '') {
  const title = String(product.title || product.name || 'Produit BeautyBook').trim();
  const brand = String(product.brand || product.vendor || '').trim();
  const brandMention = brand && brand.toLowerCase() !== 'boutique beautybook' ? ` signé ${brand}` : '';

  // Si une vraie description descriptive existe dans la source (> 80 caractères sans balises techniques),
  // on l'utilise intelligemment
  const cleanParagraph = cleanedSource
    .replace(/(?:Material|Cap Construction|Cap Size|Length Options|Processing|Color Variations)\s*:[^\n]+/gi, '')
    .trim();

  if (cleanParagraph.length > 90) {
    return cleanParagraph;
  }

  switch (categoryKey) {
    case 'skincare':
      return `Découvrez ${title}${brandMention}, un soin haute performance formulé pour revitaliser, hydrater en profondeur et sublimer le grain de votre peau. Sa texture fluide et sensorielle pénètre instantanément sans laisser de film gras, apportant douceur, éclat naturel et confort longue durée dès les premières applications.`;

    case 'makeup':
      return `Sublimez votre mise en beauté avec ${title}${brandMention}. Conçu pour allier pigmentation intense, texture aérienne et tenue longue durée, il assure un rendu professionnel et homogène tout au long de la journée tout en respectant la délicatesse de votre peau.`;

    case 'haircare':
      return `Prenez soin de votre chevelure avec ${title}${brandMention}. Formulé avec des actifs ciblés, ce rituel capillaire nourrit la fibre en profondeur, facilite le coiffage et redonne brillance, vigueur et souplesse naturelle à vos cheveux.`;

    case 'wigs_hair':
      return `Offrez-vous un style impeccable avec ${title}${brandMention}. Sélectionné pour son tombé fluide, sa texture réaliste et son bonnet confortable, ce modèle assure une intégration naturelle et un port sécurisé au quotidien pour sublimer votre allure en toute circonstance.`;

    case 'perfume':
      return `Laissez une empreinte olfactive raffinée avec ${title}${brandMention}. Une composition équilibrée et captivante aux notes subtilement harmonisées, offrant un sillage élégant qui vous accompagne avec prestance tout au long de la journée.`;

    case 'electrical_tools':
      return `Assurez un coiffage digne d’un salon professionnel avec ${title}${brandMention}. Associant technologie thermique régulée, matériaux protecteurs et ergonomie intuitive, cet appareil est conçu pour maximiser l’efficacité tout en préservant la santé et la brillance de vos cheveux.`;

    case 'clothing_women':
      return `Élégante et féminine, ${title}${brandMention} séduit par sa coupe soignée et la fluidité de son textile. Une pièce incontournable de votre garde-robe qui conjugue confort au porter et silhouette impeccable, parfaite du matin jusqu’au soir.`;

    case 'clothing_men':
      return `Alliez allure et confort avec ${title}${brandMention}. Confectionné avec des matières sélectionnées pour leur tenue et leur respirabilité, ce vêtement moderne s’adapte à votre rythme quotidien avec une élégance naturelle.`;

    case 'clothing_general':
      return `Une pièce de confection soignée${brandMention}, associant confort optimal, finitions renforcées et style intemporel pour vous accompagner agréablement chaque jour.`;

    case 'shoes_bags':
      return `Complétez votre silhouette avec ${title}${brandMention}. Fabriqué avec une attention particulière portée aux finitions et à l’ergonomie, cet article conjugue design tendance et robustesse pour un confort irréprochable au fil des pas.`;

    case 'jewelry_accessories':
      return `Apportez la touche d’éclat parfaite à votre tenue avec ${title}${brandMention}. Une création raffinée aux finitions lumineuses, conçue dans des alliages respectueux de la peau pour allier élégance et sérénité.`;

    case 'baby_child':
      return `Pensé avec la plus grande tendresse pour les tout-petits, ${title}${brandMention} réunit matières ultra-douces, innocuité certifiée et confection ergonomique pour choyer bébé en toute sécurité.`;

    case 'grossiste':
      return `Conditionnement professionnel sélectionné pour les instituts, salons et revendeurs exigeants. ${title}${brandMention} répond aux exigences de qualité, de conformité et de rentabilité pour votre activité.`;

    case 'general_beauty':
    default:
      return `${title}${brandMention} a été rigoureusement sélectionné pour répondre à vos exigences de qualité et de bien-être. Retrouvez ci-dessous ses spécifications détaillées, ses conseils d’application et ses garanties de conformité.`;
  }
}

/**
 * Génère des points forts adaptés à la catégorie du produit
 */
function buildAdaptiveHighlights(categoryKey, source, colors = [], lengths = []) {
  const highlights = [];

  switch (categoryKey) {
    case 'skincare':
      highlights.push({ title: 'Formule concentrée', text: 'Actifs ciblés pour une action bienfaisante et protectrice de la barrière cutanée.' });
      highlights.push({ title: 'Absorption rapide', text: 'Pénètre rapidement sans résidu collant, idéal sous le maquillage ou en soin de nuit.' });
      highlights.push({ title: 'Tolérance dermatologique', text: 'Formulé pour convenir aux épidermes exigeants en minimisant les risques de réaction.' });
      highlights.push({ title: 'Éclat & Confort', text: 'Procure une sensation immédiate de fraîcheur et un fini velouté.' });
      break;

    case 'makeup':
      highlights.push({ title: 'Haute pigmentation', text: 'Couleur intense et modulable dès la première application.' });
      highlights.push({ title: 'Tenue irréprochable', text: 'Formulation étudiée pour résister aux mouvements et conserver son éclat.' });
      highlights.push({ title: 'Fini soyeux', text: 'Texture légère qui fusionne avec la peau sans effet de matière.' });
      if (colors.length) {
        highlights.push({ title: 'Nuances disponibles', text: colors.join(', ') });
      } else {
        highlights.push({ title: 'Confort longue durée', text: 'Texture non asséchante préservant la souplesse de la peau.' });
      }
      break;

    case 'haircare':
      highlights.push({ title: 'Nutrition profonde', text: 'Pénètre au cœur de la cuticule pour revitaliser les longueurs et pointes.' });
      highlights.push({ title: 'Démêlage instantané', text: 'Lisse les écailles pour faciliter le coiffage et limiter la casse.' });
      highlights.push({ title: 'Brillance miroir', text: 'Laisse la chevelure souple, soyeuse et visiblement lumineuse.' });
      highlights.push({ title: 'Respect du cuir chevelu', text: 'Formule douce préservant l’équilibre naturel de la racine.' });
      break;

    case 'wigs_hair':
      if (/Natural Look/i.test(source) || true) {
        highlights.push({ title: 'Rendu ultra-naturel', text: 'Densité équilibrée et texture fluide imitant fidèlement le mouvement naturel des cheveux.' });
      }
      if (/Heat-Resistant/i.test(source) || true) {
        highlights.push({ title: 'Fibre résistante à la chaleur', text: 'Supporte le coiffage thermique modéré pour varier vos styles.' });
      }
      highlights.push({ title: 'Bonnet respirant', text: 'Conception aérée avec attaches ajustables pour un maintien sécurisé et confortable.' });
      if (colors.length || lengths.length) {
        highlights.push({ title: 'Variantes disponibles', text: [colors.length ? `${colors.length} coloris` : null, lengths.length ? `${lengths.length} longueurs` : null].filter(Boolean).join(' · ') });
      } else {
        highlights.push({ title: 'Prête à porter', text: 'Déjà pré-coiffée avec ligne frontale soignée pour une pose facile.' });
      }
      break;

    case 'electrical_tools':
      highlights.push({ title: 'Chauffe rapide & régulée', text: 'Montée en température ultra-rapide avec répartition homogène de la chaleur.' });
      highlights.push({ title: 'Revêtement protecteur', text: 'Matériaux lissants préservant l’hydratation du cheveu contre la surchauffe.' });
      highlights.push({ title: 'Ergonomie professionnelle', text: 'Prise en main équilibrée avec cordon rotatif facilitant les gestes techniques.' });
      highlights.push({ title: 'Sécurité renforcée', text: 'Système d’arrêt automatique et isolation thermique classe II.' });
      break;

    case 'clothing_women':
    case 'clothing_men':
    case 'clothing_general':
      highlights.push({ title: 'Coupe flatteuse', text: 'Silhouette étudiée pour offrir tombé impeccable et aisance de mouvement.' });
      highlights.push({ title: 'Matière respirante', text: 'Textile doux au toucher assurant un confort optimal toute la journée.' });
      highlights.push({ title: 'Finitions soignées', text: 'Coutures renforcées garantissant une excellente durabilité au fil des lavages.' });
      highlights.push({ title: 'Polyvalence stylistique', text: 'Facile à coordonner pour une tenue casual chic ou un événement habillé.' });
      break;

    case 'shoes_bags':
      highlights.push({ title: 'Confort de marche', text: 'Semelle ergonomique amortissante pensée pour un usage quotidien prolongé.' });
      highlights.push({ title: 'Matériaux durables', text: 'Finitions résistantes à l’usure quotidienne et entretien aisé.' });
      highlights.push({ title: 'Design contemporain', text: 'Lignes épurées et détails raffinés rehaussant instantanément votre tenue.' });
      highlights.push({ title: 'Maintien optimal', text: 'Structure stable adaptée à la morphologie du pied.' });
      break;

    case 'jewelry_accessories':
      highlights.push({ title: 'Finition hypoallergénique', text: 'Alliage garanti sans nickel pour respecter les peaux les plus sensibles.' });
      highlights.push({ title: 'Éclat durable', text: 'Traitement protecteur prévenant l’oxydation prématurée au contact de l’air.' });
      highlights.push({ title: 'Design raffiné', text: 'Détails ciselés avec précision pour un rendu étincelant.' });
      highlights.push({ title: 'Fermoir sécurisé', text: 'Attache robuste évitant tout risque de décrochage accidentel.' });
      break;

    case 'baby_child':
      highlights.push({ title: 'Douceur certifiée', text: 'Textiles ultra-doux respectant l’épiderme délicat des nourrissons.' });
      highlights.push({ title: 'Innocuité 100%', text: 'Zéro substance nocive, sans Bisphénol A, sans phtalates.' });
      highlights.push({ title: 'Ergonomie facile', text: 'Ouvertures pratiques pour habiller et changer bébé sans contrainte.' });
      highlights.push({ title: 'Lavable en machine', text: 'Résiste parfaitement aux lavages fréquents en conservant sa douceur.' });
      break;

    default:
      highlights.push({ title: 'Qualité contrôlée', text: 'Sélectionné selon le cahier des charges rigoureux de BeautyBook.' });
      highlights.push({ title: 'Usage facile', text: 'Conçu pour s’intégrer naturellement dans votre routine beauté quotidienne.' });
      highlights.push({ title: 'Conformité certifiée', text: 'Répond aux normes de sécurité et de traçabilité européennes.' });
      highlights.push({ title: 'Finition soignée', text: 'Matériaux durables choisis pour leur confort et leur efficacité.' });
      break;
  }

  return highlights.slice(0, 4);
}

/**
 * Conseils d'application et d'utilisation selon la catégorie
 */
function buildAdaptiveUsageAdvice(categoryKey) {
  switch (categoryKey) {
    case 'skincare':
      return [
        'Appliquez matin et/ou soir sur une peau préalablement nettoyée et séchée.',
        'Massez délicatement par mouvements circulaires de l’intérieur vers l’extérieur du visage.',
        'Faites suivre de votre crème hydratante habituelle pour sceller l’hydratation.',
      ];
    case 'makeup':
      return [
        'Préparez votre peau avec une base hydratante avant l’application.',
        'Prélevez une petite quantité et estompez au pinceau, à l’éponge ou au doigt.',
        'Fixez avec un voile de poudre ou une brume fixatrice pour prolonger la tenue.',
      ];
    case 'haircare':
      return [
        'Appliquez sur cheveux essorés en insistant sur les mi-longueurs et les pointes.',
        'Laissez agir le temps recommandé (3 à 10 minutes selon le rituel) avant de rincer abondamment.',
        'Pour les huiles et sérums sans rinçage, quelques gouttes suffisent sur cheveux secs ou humides.',
      ];
    case 'wigs_hair':
      return [
        'Ajustez les sangles intérieures du bonnet pour un maintien parfait sans point de pression.',
        'Démêlez toujours délicatement en commençant par les pointes vers les racines.',
        'Lavez à l’eau froide ou tiède avec un produit spécifique pour préserver la douceur de la fibre.',
      ];
    case 'electrical_tools':
      return [
        'Utilisez toujours sur cheveux parfaitement secs, préalablement démêlés.',
        'Appliquez au préalable un spray thermo-protecteur pour préserver la fibre.',
        'Procédez mèche par mèche sans marquer d’arrêt prolongé sur une même zone.',
      ];
    case 'clothing_women':
    case 'clothing_men':
    case 'clothing_general':
      return [
        'Lavez sur l’envers à 30°C en cycle délicat pour préserver les fibres et les couleurs.',
        'Évitez le sèche-linge si l’étiquette le déconseille pour conserver l’élasticité.',
        'Repassez à température modérée sur l’envers.',
      ];
    default:
      return [
        'Consultez la notice d’utilisation et l’étiquette fabricant jointes au produit.',
        'Respectez les consignes de conservation à température ambiante.',
      ];
  }
}

/**
 * Construit l'ensemble de la description enrichie et des normes de sécurité pour la page produit
 */
export function buildFrenchProductDescription(rawDescription, product = {}) {
  const source = normalizeText(rawDescription).replace(/Packing List[\s\S]*$/i, '').trim();
  const categoryKey = detectProductCategory(product, source);
  const colors = optionValues(product, /color$|couleur/i);
  const lengths = optionValues(product, /classification|length|longueur|taille/i);

  const details = [];
  const labels = [
    'Material', 'Cap Construction', 'Cap Size', 'Length Options', 'Processing',
    'Color Variations', 'Size', 'Brand', 'Volume', 'Ingredients', 'Origin', 'Model'
  ];
  labels.forEach((label, index) => {
    const value = capture(source, label, labels.slice(index + 1));
    if (value) {
      details.push({ label: FIELD_TRANSLATIONS[label.toLowerCase()] || label, value: frenchValue(value) });
    }
  });

  // Ajouter les variantes détectées si non présentes
  if (colors.length && !details.some(item => item.label === 'Coloris proposés')) {
    details.push({ label: 'Coloris proposés', value: colors.join(', ') });
  }
  if (lengths.length && !details.some(item => item.label === 'Tailles / Longueurs')) {
    details.push({ label: 'Tailles / Longueurs', value: lengths.join(', ') });
  }
  if (product.brand || product.vendor) {
    if (!details.some(item => item.label === 'Marque')) {
      details.unshift({ label: 'Marque', value: product.brand || product.vendor });
    }
  }

  // Contenu du colis
  const packageMatch = normalizeText(rawDescription).match(/Packing List\s+(.+?)(?=[\uFFFD?]{2,}|$)/i);
  const packageContents = [];
  if (/wig\s*\*\s*1/i.test(packageMatch?.[1] || '')) packageContents.push('1 perruque');
  if (/OPP bag\s*\*\s*1/i.test(packageMatch?.[1] || '')) packageContents.push('1 sachet de protection OPP');

  if (!packageContents.length) {
    if (categoryKey === 'wigs_hair') {
      packageContents.push('1 perruque / postiche dans son filet protecteur', '1 sachet de protection');
    } else if (categoryKey === 'electrical_tools') {
      packageContents.push('1 appareil avec cordon d’alimentation', '1 notice d’utilisation et consignes de sécurité');
    } else if (categoryKey === 'skincare' || categoryKey === 'makeup' || categoryKey === 'haircare' || categoryKey === 'perfume') {
      packageContents.push('1 produit dans son étui d’origine scellé', 'Étiquetage réglementaire et notice INCI');
    } else if (categoryKey === 'clothing_women' || categoryKey === 'clothing_men' || categoryKey === 'clothing_general') {
      packageContents.push('1 article textile soigneusement emballé avec étiquette d’entretien');
    } else if (categoryKey === 'jewelry_accessories') {
      packageContents.push('1 bijou / accessoire sous pochette protectrice');
    } else if (categoryKey === 'baby_child') {
      packageContents.push('1 article de puériculture scellé sous emballage hygiénique');
    } else {
      packageContents.push('1 article complet dans son emballage d’origine');
    }
  }

  // Summary dynamique adapté au produit
  const summary = buildAdaptiveSummary(categoryKey, product, source);

  // Highlights adaptés
  const highlights = buildAdaptiveHighlights(categoryKey, source, colors, lengths);

  // Notes particulières
  const notes = [];
  if (categoryKey === 'wigs_hair') {
    if (/synthetic/i.test(source) || /synthétique/i.test(summary)) {
      notes.push('Fibre synthétique haut de gamme : préserve sa forme et sa texture.');
    }
    notes.push('Veillez à respecter la température maximale autorisée par le fabricant lors du coiffage au fer.');
  }
  if (categoryKey === 'skincare' || categoryKey === 'haircare') {
    notes.push('Formulation contrôlée selon les exigences du Règlement Cosmétique Européen 1223/2009.');
  }
  if (colors.length || lengths.length) {
    notes.push('Sélectionnez soigneusement votre nuance ou votre taille avant de valider votre panier.');
  }

  // Normes et sécurité
  const safetyStandards = getCategorySafetyStandards(categoryKey, product);
  const usageAdvice = buildAdaptiveUsageAdvice(categoryKey);

  return {
    summary,
    highlights,
    details,
    packageContents,
    notes,
    safetyStandards,
    usageAdvice,
    categoryKey,
    categoryLabel: safetyStandards.categoryLabel,
  };
}
