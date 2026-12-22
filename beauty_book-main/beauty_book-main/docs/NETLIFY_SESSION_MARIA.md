# Vérification du déploiement Netlify

Le dépôt doit construire `beauty_book-main/beauty_book-main` avec `npm run build`
et publier `dist`. Le `netlify.toml` à la racine contient ces paramètres.
Un push réussi ne prouve pas que le site du téléphone a reçu le déploiement.
Le HTML publié contient maintenant une balise `meta name="beautybook-build"`
dont la valeur est le commit Netlify (`COMMIT_REF`). En local, elle vaut `local`.

## Maria / DeepSeek

Configurer `DEEPSEEK_API_KEY` dans les variables Netlify, contexte Production,
portée Functions. Configurer `DEEPSEEK_MODEL=deepseek-flash` ou laisser le
modèle vide pour utiliser ce défaut. `XAI_API_KEY` est un repli facultatif.
Les fichiers `.env` locaux ne sont pas un mécanisme de configuration Netlify.
Ne jamais mettre une clé fournisseur dans une variable `VITE_*`.
Redéployer après une modification des variables et vérifier le commit publié.

La route `/api/xai-chat` et la route `/api/deepseek-chat` pointent vers
`/.netlify/functions/deepseek-chat`. L'appel utilise Chat Completions avec la
réflexion désactivée pour que le budget de réponse soit utilisé pour le texte
visible. Une réponse vide tente le fournisseur de repli configuré.

Codes à consulter dans les réponses et journaux (aucune clé n'est journalisée) :

- `AI_NOT_CONFIGURED` : aucune clé serveur disponible dans la fonction.
- `AI_PROVIDER_AUTH` : clé refusée par le fournisseur ; ce n'est pas la session client.
- `AI_PROVIDER_QUOTA` : crédit fournisseur insuffisant.
- `AI_RATE_LIMIT` : limite temporaire du fournisseur.
- `AI_MODEL_UNAVAILABLE` : modèle ou endpoint refusé.
- `AI_UNREACHABLE` : délai réseau ou fournisseur inaccessible.
- `AI_EMPTY_RESPONSE` : réponse sans texte exploitable.

Documentation : https://api-docs.deepseek.com/quick_start/pricing/
et https://api-docs.deepseek.com/quick_start/error_codes/

## Persistance de connexion

Le navigateur conserve la session Supabase dans IndexedDB et localStorage.
Une écriture doit réussir sur au moins un support durable avant de terminer
la connexion. Les enregistrements versionnés permettent de retrouver le jeton
renouvelé le plus récent ; une déconnexion écrit un marqueur de suppression
qui évite de restaurer une vieille copie. Les sessions existantes sont migrées.
Les erreurs transitoires entraînent une nouvelle tentative au retour du réseau.
Les jetons révoqués par le serveur restent révoqués.

Validation sur le téléphone, avec la même URL : connexion, fermeture complète,
réouverture, passage dans une autre application, retour, puis déconnexion
manuelle et réouverture. Vérifier également un redémarrage après expiration du
jeton d'accès. Les données de site effacées par le navigateur, un changement
de domaine ou un stockage totalement interdit nécessitent un diagnostic de
l'appareil et ne peuvent pas être réparés en réutilisant des jetons invalides.
