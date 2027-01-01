# Guide d'explication et de préparation à l'oral — Rosée

Ce guide décrit le code présent dans le dépôt. Il explique l'architecture, les parcours fonctionnels et les notions qu'un professeur peut demander. Il ne remplace pas la lecture du code : utilise les chemins indiqués pour retrouver chaque partie.

## 1. Présenter le projet en moins d'une minute

> Rosée est une boutique web de produits de beauté organisée en deux univers, skincare et make-up. L'interface est une SPA construite avec React, Vite et React Router. Elle contient une boutique, un espace client et un back-office protégé par rôle. Les données de démonstration de la boutique viennent de fichiers JSON, puis ses modifications sont conservées dans le `localStorage` du navigateur. En parallèle, un serveur Node/Express expose deux API REST, pour le make-up et le skincare, et peut enregistrer les modifications API dans des fichiers JSON côté serveur. L'interface ajoute le multilingue français/arabe/anglais, le RTL arabe, des visualisations 3D avec Three.js, des imports de catalogues externes et une mise en cache hors ligne.

**Mots-clés à savoir définir :** SPA, composant, état React, hook, contexte, route, CRUD, API REST, JSON, persistance, `localStorage`, `IndexedDB`, middleware, rendu WebGL, PWA.

## 2. Architecture réelle : deux circuits de données

Il faut distinguer les deux stockages, car ils ne sont pas la même base de données.

### Circuit A — Boutique et back-office du navigateur

1. Les cinq fichiers sous [`public/data/`](public/data/) sont les données initiales (produits, catégories, marques, clients, commandes).
2. [`src/models/CrudRepository.js`](src/models/CrudRepository.js) charge et manipule une collection.
3. [`src/services/dataService.js`](src/services/dataService.js) crée les dépôts et les initialise.
4. Les pages React lisent/écrivent ces dépôts. Les collections sont conservées dans le `localStorage` du navigateur, sous des clés telles que `rosee_products`.
5. Le panier, les favoris, la langue, le thème et la session de démonstration ont aussi leurs propres clés `localStorage`.

Ces changements sont locaux à ce navigateur. Ils ne constituent pas une base centrale partagée entre clients et ne sont pas automatiquement synchronisés avec les fichiers du serveur.

### Circuit B — API REST du serveur

1. [`server.ts`](server.ts) démarre Express et monte les routes `/api/makeup` et `/api/skincare`.
2. [`server/beautyApi.ts`](server/beautyApi.ts) contient les règles de filtrage, validation, normalisation, lecture et écriture.
3. L'API lit les seeds dans `public/data/products.json`. Ses changements CRUD sont enregistrés à part dans `data/api_catalog.json` à la racine du projet.
4. Les données externes sont demandées par le serveur puis normalisées avant d'être envoyées au navigateur.

**À retenir à l'oral :** importer un produit de l'API dans le back-office crée un produit dans le circuit A (le `localStorage`). Les opérations REST d'écriture modifient le circuit B (`data/api_catalog.json`). Il s'agit de deux chemins d'écriture indépendants.

```text
Navigateur React ── CRUD boutique ──> localStorage
       │
       └── fetch /api/... ──> Express ──> seeds JSON ou data/api_catalog.json
                                  └──────> APIs externes (normalisées)
```

## 3. Démarrage de l'application et responsabilités des fichiers racine

### HTML et montage React

- [`index.html`](index.html) fournit la page HTML, les métadonnées, les polices et l'élément vide `<div id="root">`.
- [`src/main.jsx`](src/main.jsx) importe le CSS et les icônes, crée la racine React avec `createRoot`, puis monte `<App />` dans `StrictMode`.
- En production, `main.jsx` enregistre [`public/sw.js`](public/sw.js), s'il existe un Service Worker, après le chargement de la page.

**Pourquoi `StrictMode` ?** En développement, React peut répéter certains cycles pour aider à repérer les effets secondaires. Cela ne signifie pas que l'utilisateur voit deux interfaces.

### Serveur et Vite

- [`package.json`](package.json) donne les scripts et bibliothèques. `npm run dev` lance `tsx server.ts`; `npm run build` lance Vite; `npm run lint` exécute `tsc --noEmit`.
- [`server.ts`](server.ts) configure Express, le JSON entrant, les routes API, puis sert Vite en middleware en développement ou les fichiers construits de `dist/` en production.
- [`vite.config.ts`](vite.config.ts) configure les plugins React/Tailwind, les alias et l'optimisation React. Son plugin de build copie aussi les assets prévus dans le dossier `dist`.
- [`tsconfig.json`](tsconfig.json) configure le contrôle TypeScript. Le front est principalement en `.jsx`/`.js`, mais le serveur utilise également TypeScript (`server.ts`, `server/beautyApi.ts`).

### Coquille de l'application

[`src/App.jsx`](src/App.jsx) est le point d'orchestration côté React :

1. Les providers donnent les états globaux à leurs descendants : `I18nProvider`, `ThemeProvider`, `AuthProvider`, `ToastProvider`, `CartProvider`.
2. `AppShell` appelle `initializeStoreData()` au premier rendu, affiche le préchargeur pendant cette initialisation et empêche une mise à jour après démontage.
3. `AppRoutes` définit les URL et associe chaque chemin à une page.
4. `ProtectedRoute` enveloppe `/account` et les routes `/admin/*`.
5. `AnimatedPage` applique les transitions Motion en tenant compte de `prefers-reduced-motion`.
6. `LayoutChrome` affiche ou masque Navbar, panier et Footer selon que la route appartient à l'administration. Il remet aussi le scroll en haut et n'active Lenis que pour la boutique.

`BrowserRouter` permet de changer de vue sans recharger le document. `useLocation()` suit l'URL courante. `AnimatePresence` permet à Motion de jouer une animation de sortie quand une page est remplacée.

## 4. React : états, effets et Contextes

### Les hooks visibles dans le projet

- `useState` conserve une valeur qui change dans le temps et déclenche un nouveau rendu.
- `useEffect` synchronise React avec un effet extérieur : stockage, écouteur de scroll, chargement ou attribut HTML. Sa fonction de nettoyage retire l'écouteur ou annule la ressource créée.
- `useContext` lit une valeur globale fournie par un Provider.
- `useMemo` évite de recalculer certaines valeurs dérivées tant que leurs dépendances ne changent pas.
- `useCallback` stabilise une fonction utilisée comme dépendance ou transmise à un enfant.
- `useRef` garde une référence DOM ou une valeur mutable sans provoquer un rendu lorsqu'elle change.

Les hooks ne sont pas des variables globales : un composant qui utilise `useCart`, par exemple, doit se trouver sous `CartProvider`.

### Les cinq Contextes

- [`src/context/AuthContext.jsx`](src/context/AuthContext.jsx) : utilisateur connecté, rôle, connexion, déconnexion et mise à jour du profil. Les deux comptes sont codés dans `VALID_ACCOUNTS`; une version filtrée de l'utilisateur (sans mot de passe) est stockée sous `rosee_session`.
- [`src/context/CartContext.jsx`](src/context/CartContext.jsx) : panier et favoris persistés sous `rosee_cart` et `rosee_favorites`; quantité, sous-total, ouverture du tiroir, animation d'ajout et création d'une commande locale.
- [`src/context/I18nContext.jsx`](src/context/I18nContext.jsx) : langue, traduction `t(key, params)`, champs de contenu localisés, formatage MAD et attributs HTML `lang`/`dir`.
- [`src/context/ThemeContext.jsx`](src/context/ThemeContext.jsx) : univers visuel, thème sombre et préférence de mouvement réduit. Il met à jour `data-universe` et `.dark` sur `<html>`.
- [`src/context/ToastContext.jsx`](src/context/ToastContext.jsx) : notifications temporaires succès/erreur/information avec animation et région `aria-live`.

Les hooks exportés (`useAuth`, `useCart`, etc.) vérifient qu'ils sont utilisés dans le Provider approprié. En cas d'usage hors Provider, ils lèvent une erreur explicite.

### Connexion et sens du mot « session »

La session dans [`AuthContext.jsx`](src/context/AuthContext.jsx) est un objet utilisateur conservé dans le stockage du navigateur. Ce n'est pas une session serveur Express, il n'y a ni cookie d'authentification ni vérification du compte client dans une base de données. `ProtectedRoute` améliore la navigation de démonstration, mais **ne constitue pas une frontière de sécurité serveur**.

`LoginPage` valide les champs, appelle `login`, puis redirige vers l'URL demandée ou vers `/admin`/`/account` suivant le rôle. `ProtectedRoute` conserve la destination dans `location.state` pour revenir après la connexion. L'authentification des écritures de l'API Express est différente : elle utilise une clé côté serveur (voir section 8).

## 5. Données, modèles et persistance locale

### Les collections

- `products.json` : fiche produit, univers, prix, stock, références de marque/catégorie, images, modèle et nuances.
- `categories.json` : catégories et univers.
- `brands.json` : marques.
- `clients.json` : profil client.
- `orders.json` : commandes et lignes de produits commandés.

Les liens entre collections sont des identifiants : `product.brandId` référence une marque, `product.categoryId` une catégorie, `order.clientId` un client et `order.items[].productId` un produit. Il faut préserver ces liens lors d'une suppression.

### `CrudRepository`

[`CrudRepository.js`](src/models/CrudRepository.js) regroupe les opérations répétées d'une collection :

- `init()` réutilise un tableau valide dans `localStorage`; sinon, demande les données de départ avec `reset()`.
- `reset()` fait `fetch(seedUrl)`, vérifie la réponse HTTP et enregistre le JSON.
- `getAll()` et `getById(id)` lisent les éléments.
- `create(payload)` ajoute un objet en tête de collection et génère un ID s'il n'en a pas.
- `update(id, updates)` crée un nouvel objet fusionné au lieu de modifier directement l'objet existant.
- `delete(id)` filtre la collection et indique si un élément a été retiré.

`dataService.js` crée un repository par collection et lance les cinq `init()` avec `Promise.all`, donc en parallèle. `initializeStoreData` applique aussi une version de seed pour ajouter/synchroniser certains contenus sans remplacer toutes les modifications locales. `resetAllStoreData` recharge les fichiers initiaux.

**Limites à dire sans exagérer :** `localStorage` est propre à l'origine/au navigateur, synchrone et de capacité limitée. Ce n'est pas un serveur ni une base multi-utilisateur. Les fichiers `.glb` volumineux sont stockés dans IndexedDB à la place.

## 6. Les pages et le parcours client

- [`HomePage.jsx`](src/pages/HomePage.jsx) : accueil éditorial, données vedettes, marques, aperçu 3D et sélecteur de teinte. Une section surveillée au scroll fait basculer l'univers skincare/make-up.
- [`CatalogPage.jsx`](src/pages/CatalogPage.jsx) : lit les dépôts locaux, combine filtres (univers, catégorie, marque, prix), recherche avec délai de 300 ms et tri. `useMemo` calcule la liste; les paramètres d'URL peuvent préremplir certains filtres.
- [`ProductDetailPage.jsx`](src/pages/ProductDetailPage.jsx) : récupère le produit selon `:id`, sa marque/catégorie et des produits liés; gère nuances, photos/3D, description/ingrédients/usage, favoris et ajout panier.
- [`LoginPage.jsx`](src/pages/LoginPage.jsx) : formulaire de démonstration et redirection selon le rôle.
- [`AccountPage.jsx`](src/pages/AccountPage.jsx) : profil, historique de commandes, favoris, préférence de langue et mode sombre.

Les composants communs de boutique dans [`src/components/storefront/`](src/components/storefront/) évitent de répéter les cartes et traitements visuels : `ProductCard`, `BrandMarquee`, `ThemeProductImage`, `ApiProduct3DCard` et `SkinWeatherAdvice`.

### Parcours panier → commande

1. `ProductCard` ou la fiche produit appelle `addToCart`.
2. `CartContext` regroupe les lignes correspondant au même produit et à la même nuance; la quantité ne dépasse pas le stock mémorisé.
3. `CartDrawer` guide l'utilisateur : panier, coordonnées de livraison, confirmation.
4. `placeOrder` calcule le sous-total avec `reduce`, écrit une commande dans `ordersRepo`, puis décrémente les stocks de `productsRepo`.
5. Il vide le panier et retourne la commande pour que l'interface présente la référence.

Cette « transaction » est une suite de changements locaux, pas une transaction SQL atomique. Il n'y a pas de serveur de paiement dans ce code.

## 7. Back-office et composants génériques

Toutes les pages d'administration sont sous `/admin` et sont enveloppées par `ProtectedRoute requiredRole="admin"`.

- [`AdminLayout.jsx`](src/components/admin/AdminLayout.jsx) : navigation latérale responsive, barre de langue/thème, réinitialisation confirmée des données et cadre commun.
- [`DataTable.jsx`](src/components/admin/DataTable.jsx) : tableau paramétré par `columns` et `data`, recherche avec debounce, filtres configurables, tri, pagination, export et actions.
- [`EntityFormModal.jsx`](src/components/admin/EntityFormModal.jsx) : formulaire construit à partir d'une configuration de champs, validation, upload d'image et de modèle 3D, prévisualisation.
- [`EntityDetailView.jsx`](src/components/admin/EntityDetailView.jsx) : fiche détaillée et export PDF.
- [`KpiCard.jsx`](src/components/admin/KpiCard.jsx) : carte de statistique réutilisable.
- [`DummyJsonImportModal.jsx`](src/components/admin/DummyJsonImportModal.jsx) : consultation, sélection et import de produits externes.

Pages :

- [`AdminDashboardPage.jsx`](src/pages/admin/AdminDashboardPage.jsx) : indicateurs et graphiques calculés à partir des dépôts de démonstration; raccourcis opérationnels.
- [`ProductsAdminPage.jsx`](src/pages/admin/ProductsAdminPage.jsx) : CRUD produits, stock rapide, filtre, aperçu 3D et contrôle des références avant suppression.
- [`CategoriesAdminPage.jsx`](src/pages/admin/CategoriesAdminPage.jsx) et [`BrandsAdminPage.jsx`](src/pages/admin/BrandsAdminPage.jsx) : CRUD avec blocage d'une suppression si des produits pointent encore vers l'élément.
- [`ClientsAdminPage.jsx`](src/pages/admin/ClientsAdminPage.jsx) : CRUD client; empêche de rendre incohérentes les commandes liées.
- [`OrdersAdminPage.jsx`](src/pages/admin/OrdersAdminPage.jsx) : gestion des commandes et de leur statut.
- [`ApisAdminPage.jsx`](src/pages/admin/ApisAdminPage.jsx) : métadonnées, test des endpoints, aperçu JSON et import externe.

**Pourquoi des composants génériques ?** La table et la modale sont communes aux entités, alors que les pages déclarent les champs, colonnes, filtres et règles propres à leur domaine. Cela réduit la duplication tout en gardant les règles métier à proximité de la page concernée.

Les utilitaires [`confirmDialog.js`](src/utils/confirmDialog.js), [`csvExport.js`](src/utils/csvExport.js) et [`pdfExport.js`](src/utils/pdfExport.js) centralisent les confirmations et exports. L'export CSV protège les cellules (guillemets, séparateur, retours à la ligne) et ajoute un BOM UTF-8 utile dans Excel. Le PDF clone la fiche dans un support clair et conserve la direction RTL.

## 8. API Express et endpoints

### Mise en place dans `server.ts`

Express désactive l'en-tête `x-powered-by`, limite le corps JSON à 1 Mo et déclare notamment :

- `GET /api/health` : statut simple et chemins disponibles.
- `GET /api/admin-key/status` : état de configuration sans renvoyer le secret.
- `POST /api/admin-key/setup` : configuration initiale, une seule fois, d'une clé d'administration.
- `GET /api/image-proxy` : proxy d'images sur domaines autorisés avec limites de taille, timeout, cache et image de repli.
- `/api/makeup` et `/api/skincare` : routeurs dédiés créés par `createUniverseRouter`.
- un 404 JSON pour les autres chemins `/api/*`.

Le routeur d'univers contient :

| Méthode | Chemin | Rôle |
|---|---|---|
| GET | `/api/:univers/meta` | Métadonnées, catégories, marques et statistiques |
| GET | `/api/:univers/external` | Catalogue externe normalisé, avec option `refresh` |
| GET | `/api/:univers` | Liste filtrable, triable et paginée |
| GET | `/api/:univers/:id` | Recherche d'un produit dans cet univers uniquement |
| POST | `/api/:univers` | Création protégée |
| PUT | `/api/:univers/:id` | Mise à jour protégée |
| DELETE | `/api/:univers/:id` | Suppression protégée |

Le front appelle ces routes par les petits clients [`makeupApiService.js`](src/services/makeupApiService.js) et [`skincareApiService.js`](src/services/skincareApiService.js). Ils construisent les query strings, font `fetch`, contrôlent `res.ok` et délèguent l'import à `beautyImportHelper.js`.

### Dans `beautyApi.ts`

- Les types/interfaces décrivent la forme des produits et des textes localisés.
- La validation accepte un objet contrôlé, nettoie le texte, borne des longueurs et vérifie prix, stock, modèle, couleurs et images.
- La recherche filtre par univers, texte, catégorie, marque, prix, vedette et tri; elle limite aussi la pagination.
- Les écritures serveur utilisent `data/api_catalog.json`; sans ce fichier, le catalogue seed sert de repli.
- Les appels externes ont un timeout via `AbortController`, normalisent plusieurs fournisseurs et conservent un cache mémoire de cinq minutes.
- La conversion USD/MAD est une constante de démonstration (`10`), pas un taux de change actualisé.

### Sécurité à expliquer avec précision

- Les méthodes serveur qui modifient le catalogue passent par `requireApiAdminAuth`.
- La clé peut être fournie par `ROSEE_API_ADMIN_KEY`; sinon elle peut être configurée une fois via `/api/admin-key/setup`. Le serveur stocke sel et dérivé `scrypt`, pas la clé en clair.
- La comparaison de clé utilise `timingSafeEqual`. L'accès initial se fait avec `Bearer <clé>` ou `x-api-key`.
- Le proxy image accepte uniquement des hôtes listés, bloque les redirections, impose un timeout, une taille maximale et rejette les SVG.
- À l'inverse, les comptes de `AuthContext` sont des comptes de démo codés dans le front : ne pas les présenter comme une authentification sécurisée de production.
- Le back-office n'est pas un système de gestion de secrets. Ne jamais exposer la clé d'API dans le code du navigateur.

## 9. Import externe, image, météo et PWA

- [`beautyImportHelper.js`](src/services/beautyImportHelper.js) transforme les résultats externes en forme produit Rosée, déduit un `modelType`, trouve/crée la marque et catégorie, convertit le prix approximativement en MAD et évite les imports dupliqués grâce à un ID déterministe.
- Le serveur agrège Makeup API/DummyJSON pour le make-up, et DummyJSON/Open Beauty Facts pour les soins. Si les fournisseurs ne répondent pas, il peut retourner un catalogue de secours local.
- [`productImage.js`](src/utils/productImage.js) résout les URL et images de repli; le serveur fournit aussi un proxy contrôlé pour certaines images externes.
- [`weatherService.js`](src/services/weatherService.js) demande la météo à Open-Meteo selon une ville marocaine, met la réponse en cache 30 minutes et prépare deux recommandations beauté. `SkinWeatherAdvice.jsx` affiche les recommandations.
- [`mediaStorage.js`](src/services/mediaStorage.js) compresse une photo via Canvas puis la stocke sous forme de Data URL, et conserve les fichiers GLB/GLTF dans IndexedDB. Le produit garde une URI `idb-model://...`; `ProductModel` la résout vers une URL temporaire et la libère au démontage.
- [`sw.js`](public/sw.js) pré-cache la page et les seeds. Pour les requêtes GET de même origine, il essaie le réseau puis se replie sur Cache Storage; il ignore les routes API et les fournisseurs externes. Les POST ne sont pas interceptés.

## 10. 3D, style et internationalisation

### Chaîne de rendu 3D

[`Viewer.jsx`](src/components/three/Viewer.jsx) choisit l'affichage (scène 3D ou carte statique). Il délègue le rendu à `Scene` et `ProductModel`.

- [`Scene.jsx`](src/components/three/Scene.jsx) crée un `<Canvas>` React Three Fiber, utilise un `IntersectionObserver` pour différer son montage jusqu'à l'approche de l'écran et réduit le travail hors écran/aux appareils modestes.
- [`StudioLights.jsx`](src/components/three/StudioLights.jsx) configure l'éclairage de studio.
- [`ProductModel.jsx`](src/components/three/ProductModel.jsx) choisit un modèle GLB importé ou une forme procédurale, anime la rotation/teinte et projette les hotspots 3D vers des éléments HTML.
- [`fallbackModels.jsx`](src/components/three/fallbackModels.jsx) contient les modèles procéduraux (flacon, pot, rouge à lèvres, palette, etc.) construits avec des formes et matériaux Three.js.
- [`labelTexture.js`](src/components/three/labelTexture.js) produit des textures de texte pour les étiquettes; `Effects.jsx` configure le post-traitement quand les performances et les préférences le permettent.

**React Three Fiber** permet de décrire une scène Three.js avec des composants React; Three.js effectue le rendu WebGL. `OrbitControls` donne la rotation à la souris. Les modèles GLB sont des ressources externes/locales et peuvent nécessiter beaucoup de mémoire; des modèles de secours permettent de continuer l'affichage en cas d'échec.

### CSS, langues et RTL

- [`index.css`](src/index.css) centralise les variables de couleurs et les typographies. `data-universe` sélectionne la palette; `.dark` modifie le thème skincare sombre.
- Les dictionnaires [`fr.json`](src/i18n/fr.json), [`ar.json`](src/i18n/ar.json) et [`en.json`](src/i18n/en.json) portent les textes d'interface.
- `t('section.key', {param: value})` traduit une clé; `localize({fr, ar, en})` choisit le texte adapté.
- L'arabe positionne `dir="rtl"` sur `<html>`. Les classes logiques (début/fin, marge/padding inline) facilitent la mise en miroir; `Tajawal` sert à la typographie arabe.
- `prefers-reduced-motion` est respecté dans le CSS et dans les animations React/3D.

## 11. Dossier par dossier : quoi nommer si le professeur demande

| Emplacement | Responsabilité |
|---|---|
| `src/pages/` | Écrans boutique (accueil, catalogue, détail, connexion, compte) |
| `src/pages/admin/` | Écrans métier du tableau de bord et des entités |
| `src/components/layout/` | Navbar, footer, panier, préchargeur, curseur, protection de route |
| `src/components/storefront/` | Cartes et éléments visuels propres à la boutique |
| `src/components/admin/` | Table, formulaire, détail, KPI et import partagés |
| `src/components/ui/` | Briques visuelles réutilisables : bouton, input, badge, carte, loader, modal |
| `src/components/three/` | Scènes, modèles, éclairage, textures et effets 3D |
| `src/context/` | États transversaux partagés à travers l'arbre React |
| `src/services/` | Accès aux données, APIs, fichiers média et météo |
| `src/models/` | Abstraction CRUD générique des collections locales |
| `src/utils/` | Export, confirmations, gestion des images et détourage |
| `src/i18n/` | Dictionnaires de traduction |
| `public/data/` | Seeds JSON servis comme ressources initiales |
| `public/` | Fichiers accessibles directement, dont le Service Worker |
| `server/` | Logique et types des catalogues REST du serveur |

Les fichiers `start.bat`, `restart.bat`, `kill-port.js`, `kill3000.bat`, `clear-vite-cache.cjs`, `git-commit.bat` et `git-push.bat` sont des scripts utilitaires d'environnement/développement; ils ne sont pas le cœur métier. Examiner leur contenu avant d'expliquer précisément leur action.

## 12. Questions possibles du professeur

### Pourquoi React pour ce projet ?
React découpe l'interface en composants réutilisables. Les états et Contextes propagent les changements sans manipuler manuellement le DOM pour chaque interaction.

### Quelle différence entre state et props ?
Les props sont des données transmises par un parent à un enfant. Le state appartient au composant et évolue au fil des actions; React relance alors le rendu.

### Pourquoi `useEffect` ?
Pour synchroniser un composant avec quelque chose en dehors du rendu React, comme `localStorage`, un écouteur d'événement, le DOM global ou une requête. La fonction retournée sert au nettoyage.

### Comment un produit arrive-t-il dans le catalogue local ?
Une page admin appelle le service API, l'utilisateur sélectionne les résultats, puis `beautyImportHelper` transforme les données et les écrit avec `productsRepo` dans le `localStorage`. La marque et la catégorie sont associées ou créées si nécessaire.

### L'application utilise-t-elle une base de données ?
Pas de base relationnelle serveur dans la version présente. La boutique repose sur les seeds JSON et le stockage local du navigateur. L'API Express persiste son catalogue dans un fichier JSON côté serveur. IndexedDB sert aux fichiers 3D binaires.

### Comment éviter les suppressions qui cassent les références ?
Les pages d'administration vérifient d'abord si d'autres entités utilisent l'élément. Par exemple, une catégorie ou une marque liée à des produits ne peut pas être supprimée.

### Pourquoi séparer Make-up et Skincare en deux API ?
Chaque routeur fixe son univers. Cela simplifie la séparation des catalogues, des métadonnées et des endpoints, et réduit le risque qu'une recherche/modification d'un univers vise les produits de l'autre.

### À quoi sert le debounce ?
Il attend une courte pause après la dernière frappe avant de recalculer la recherche. Cela évite de filtrer à chaque événement clavier. Ici le délai est de 300 ms.

### Pourquoi ne pas stocker un GLB dans `localStorage` ?
Un modèle binaire peut être très volumineux et `localStorage` a un quota réduit. IndexedDB est adapté aux blobs; seul un identifiant est conservé dans la fiche produit.

### Est-ce prêt pour une boutique commerciale réelle ?
Non sans évolutions. Les comptes de connexion sont des identifiants de démonstration présents dans le front; les données boutique sont locales au navigateur; il n'y a ni base de données partagée, ni paiement, ni service de commande centralisé. La clé protège les écritures de l'API, mais le reste n'est pas une architecture complète de production.

## 13. Points importants à ne pas confondre

La documentation historique [`DOCUMENTATION_PROJET_ROSEE.md`](DOCUMENTATION_PROJET_ROSEE.md) annonce une application « sans serveur back-end » et une architecture exclusivement front-end. Cette description n'est plus exacte pour le dépôt actuel : il contient `server.ts`, `server/beautyApi.ts`, Express, des routes REST et un stockage de catalogue côté serveur. Le guide présent privilégie les sources de code actuelles.

Autres formulations à éviter :

- Ne pas dire que l'authentification locale est sécurisée comme un vrai backend.
- Ne pas appeler le `localStorage` une base de données distante ou partagée.
- Ne pas appeler la validation du panier une transaction SQL.
- Ne pas dire que le service worker met en cache toutes les APIs : les routes `/api/` et les domaines externes sont exclus.
- Le cours USD/MAD est fixe dans le code; ce n'est pas une conversion financière en temps réel.

## 14. Conseils de préparation

1. Savoir dessiner les deux circuits de données de la section 2.
2. Pouvoir suivre un clic « Ajouter au panier » jusqu'à `placeOrder` et au décrément du stock.
3. Expliquer une route protégée, puis préciser la limite de l'authentification démo côté navigateur.
4. Retrouver dans le code une page et son composant générique (par exemple `ProductsAdminPage` → `DataTable` + `EntityFormModal`).
5. Préparer un exemple de donnée JSON et expliquer ses identifiants de relation.
6. Dire clairement les limites de la version actuelle au lieu de présenter les données de démonstration comme une infrastructure de production.
