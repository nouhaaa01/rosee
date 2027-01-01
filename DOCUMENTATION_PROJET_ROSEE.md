# Documentation Technique Complète — Projet **Rosée**

> **Boutique de Luxe Skincare & Make-up avec Expérience 3D Interactive et Atelier d'Administration**  
> Cette documentation décrit principalement l'architecture front-end initiale. Le dépôt actuel comprend aussi un serveur Express (`server.ts`, `server/beautyApi.ts`) et deux API REST. La boutique conserve ses données dans `localStorage`/`IndexedDB`; les écritures du catalogue API sont persistées séparément côté serveur en JSON.
>
> **Note de version :** certaines sections ci-dessous décrivent une version antérieure. Pour les commandes, les routes API et les limites actuelles, consulter aussi le [README](README.md) et le [guide d'oral](GUIDE_EXAMEN_ORAL_ROSEE.md).

---

## Table des matières

1. [Présentation générale & Objectifs du projet](#1-présentation-générale--objectifs-du-projet)
2. [Choix technologiques & Bibliothèques utilisées](#2-choix-technologiques--bibliothèques-utilisées)
3. [Arborescence complète des fichiers](#3-arborescence-complète-des-fichiers)
4. [Design System, Univers Dynamiques & Mode Sombre](#4-design-system-univers-dynamiques--mode-sombre)
5. [Couche Données, Modèle Relationnel & Persistance](#5-couche-données-modèle-relationnel--persistance)
6. [Gestion des Médias PC : Photos & Modèles 3D `.glb` / `.gltf`](#6-gestion-des-médias-pc--photos--modèles-3d-glb--gltf)
7. [Authentification, Sessions & Routes Protégées](#7-authentification-sessions--routes-protégées)
8. [Internationalisation (i18n) & Support RTL Arabe](#8-internationalisation-i18n--support-rtl-arabe)
9. [Expérience Boutique (Storefront) & Parcours d'Achat](#9-expérience-boutique-storefront--parcours-dachats)
10. [Moteur 3D React Three Fiber & Qualité d'Affichage](#10-moteur-3d-react-three-fiber--qualité-daffichage)
11. [Atelier d'Administration (Back-Office Interactif)](#11-atelier-dadministration-back-office-interactif)
12. [Performance, Accessibilité & Mode Hors-Ligne (PWA)](#12-performance-accessibilité--mode-hors-ligne-pwa)
13. [Guide de Soutenance : Questions & Réponses Clés](#13-guide-de-soutenance--questions--réponses-clés)

---

## 1. Présentation générale & Objectifs du projet

**Rosée** est une application web monopage (SPA) simulant une maison de beauté marocaine contemporaine spécialisée dans deux univers complémentaires :
- **Skincare** (*Soin Botanique*) : esthétique claire et organique (crème `#FBF5F1`, rose poudré `#E8C4C0`, vert sauge `#A9BCA8`).
- **Make-up** (*Haute Couleur*) : esthétique nocturne et veloutée (prune noire `#1C0F14`, rouge carmin `#B3123F`, or champagne `#D9B68C`).

### Architecture actuelle
- **Front-end React** principalement en JavaScript ES6+ (`.js` / `.jsx`), avec TypeScript pour le serveur Express (`server.ts`, `server/beautyApi.ts`).
- **API Node/Express** pour les catalogues Make-up et Skincare, avec appels aux fournisseurs externes et persistance JSON distincte.
- **Données initiales en JSON** chargées via `fetch()` et `async/await`; les collections de la boutique sont ensuite persistées dans `localStorage` et les fichiers `.glb` dans `IndexedDB`.
- **HTML5 sémantique** (`<header>`, `<nav>`, `<main>`, `<section>`, `<aside>`, `<footer>`) et **CSS3** basé sur des variables personnalisées (`:root`), Flexbox et CSS Grid, enrichi avec Tailwind CSS v4.

---

## 2. Choix technologiques & Bibliothèques utilisées

| Bibliothèque | Rôle exact dans le projet |
| :--- | :--- |
| **`react` & `react-dom` (v19)** | Construction de l'interface déclarative par composants fonctionnels et hooks (`useState`, `useEffect`, `useMemo`, `useCallback`, `useRef`, `useContext`). |
| **`react-router-dom`** | Routage côté client sans rechargement de page : routes boutique (`/`, `/catalog`, `/product/:id`, `/login`, `/account`) et routes admin (`/admin`, `/admin/:entity`, `/admin/:entity/:id`). |
| **`three`, `@react-three/fiber`, `@react-three/drei`, `@react-three/postprocessing`** | Rendu WebGL 3D temps réel des flacons, tubes, poudriers, palettes et modèles `.glb`/`.gltf` importés, avec éclairage studio, contrôle orbital, étiquettes HD et post-traitement léger. |
| **`motion`** | Animations fluides d'apparition au défilement (`whileInView`), révélation typographique ligne par ligne, cartes inclinables en 3D et transitions de pages. |
| **`lenis`** | Défilement inertiel soyeux sur la boutique publique (automatiquement désactivé dans `/admin/*` et dans les modales pour garder un scroll natif irréprochable). |
| **`chart.js` & `react-chartjs-2`** | Visualisation analytique du tableau de bord administrateur (Courbe mensuelle, Doughnut des statuts, Barres par catégorie et top produits, Aire polaire des villes clients). |
| **`html2pdf.js`** | Génération côté client de fiches produit et factures de commande au format PDF A4 avec préservation du rendu arabe RTL. |
| **`sweetalert2`** | Boîtes de dialogue élégantes pour confirmer les suppressions, bloquer la suppression d'entités référencées ailleurs et confirmer la réinitialisation globale. |
| **`dayjs`** | Calculs de dates légers : filtrage par période (`30 jours`, `90 jours`, `12 mois`), agrégation mensuelle du chiffre d'affaires et horodatage des nouvelles commandes. |
| **`bootstrap-icons`** | Iconographie vectorielle uniforme et légère dans la barre de navigation, les boutons d'action, le panneau panier et l'administration. |

---

## 3. Arborescence complète des fichiers

```text
├── index.html                           # Point d'entrée HTML5 (polices Google Fonts, métadonnées)
├── package.json                         # Dépendances et scripts Vite
├── DOCUMENTATION_PROJET_ROSEE.md        # Présente documentation technique complète
├── public/
│   ├── sw.js                            # Service Worker (pré-cache puis réseau avec repli local)
│   └── data/                            # Données JSON initiales (seed)
│       ├── products.json                # 30+ produits reliés aux marques et catégories
│       ├── categories.json              # Catégories Skincare & Make-up
│       ├── brands.json                  # Marques partenaires avec pays et statut
│       ├── clients.json                 # 30+ clientes avec ville et type de peau
│       └── orders.json                  # 60+ commandes réparties sur 12 mois
├── server.ts                            # Serveur Express, routes REST et intégration Vite
├── server/
│   └── beautyApi.ts                     # Validation, filtrage, catalogue et normalisation externe
└── src/
    ├── main.jsx                         # Montage React + enregistrement du Service Worker
    ├── App.jsx                          # Routeur principal, Context Providers, gestion Lenis & Chrome
    ├── index.css                        # Design System CSS (variables des 2 univers, dark mode, RTL)
    ├── models/
    │   └── CrudRepository.js            # Classe ES6 générique de persistance localStorage
    ├── services/
    │   ├── dataService.js               # Instances des 5 dépôts + init() parallèle + resetAllStoreData()
    │   └── mediaStorage.js              # Compression photos PC (Canvas) + stockage 3D .glb (IndexedDB)
    ├── context/
    │   ├── AuthContext.jsx              # Session utilisateur, rôles admin/user, login/logout
    │   ├── CartContext.jsx              # Panier, favoris, animation de vol et validation de commande
    │   ├── I18nContext.jsx              # Traduction FR/AR/EN, bascule dir="rtl", formatage MAD
    │   ├── ThemeContext.jsx             # Univers actif (skincare/makeup), mode sombre, reducedMotion
    │   └── ToastContext.jsx             # Notifications toast non intrusives
    ├── i18n/
    │   ├── fr.json                      # Dictionnaire Français (défaut)
    │   ├── ar.json                      # Dictionnaire Arabe (RTL)
    │   └── en.json                      # Dictionnaire Anglais
    ├── utils/
    │   ├── confirmDialog.js             # Wrapper SweetAlert2 (confirmAction, showBlockedAlert)
    │   ├── csvExport.js                 # Export CSV avec BOM UTF-8 (\uFEFF) pour Excel
    │   └── pdfExport.js                 # Export PDF A4 via html2pdf.js (support arabe/RTL)
    ├── components/
    │   ├── ui/                          # Composants génériques atomiques réutilisables
    │   │   ├── Badge.jsx, Button.jsx, Card.jsx, Input.jsx, Loader.jsx, Modal.jsx
    │   ├── layout/                      # Structure globale et couches transversales
    │   │   ├── Navbar.jsx, Footer.jsx, CartDrawer.jsx, FlyToCartLayer.jsx
    │   │   ├── CustomCursor.jsx, Preloader.jsx, ProtectedRoute.jsx
    │   ├── storefront/                  # Composants de la boutique
    │   │   ├── BrandMarquee.jsx, ProductCard.jsx
    │   ├── three/                       # Architecture 3D WebGL
    │   │   ├── Viewer.jsx, Scene.jsx, ProductModel.jsx, StudioLights.jsx
    │   │   ├── Effects.jsx, fallbackModels.jsx, labelTexture.js
    │   └── admin/                       # Composants génériques du back-office
    │       ├── AdminLayout.jsx, DataTable.jsx, EntityFormModal.jsx
    │       ├── EntityDetailView.jsx, KpiCard.jsx
    └── pages/
        ├── HomePage.jsx                 # Accueil éditorial + bascule auto d'univers au scroll
        ├── CatalogPage.jsx              # Catalogue filtrable, recherche debounce, tri, aperçu
        ├── ProductDetailPage.jsx        # Fiche produit, visionneuse 3D + hotspots + teintes
        ├── LoginPage.jsx                # Connexion avec validation + comptes de démonstration
        ├── AccountPage.jsx              # Espace client : profil, commandes, favoris
        └── admin/
            ├── AdminDashboardPage.jsx   # 6 KPI + 5 graphiques + suivi commandes + réassort
            ├── ProductsAdminPage.jsx    # CRUD Produits + Upload photo/GLB + steppers stock
            ├── CategoriesAdminPage.jsx  # CRUD Catégories + blocage si produits liés
            ├── BrandsAdminPage.jsx      # CRUD Marques + blocage si produits liés
            ├── ClientsAdminPage.jsx     # CRUD Clients + blocage si commandes liées
            └── OrdersAdminPage.jsx      # CRUD Commandes + changement de statut en ligne
```

---

## 4. Design System, Univers Dynamiques & Mode Sombre

Le fichier `src/index.css` centralise l'identité visuelle via des variables CSS custom (`--color-*`) pilotées par deux attributs posés sur `<html>` :
1. **`data-universe="skincare" | "makeup"`** géré par `ThemeContext.jsx`
2. **`.dark`** ajouté ou retiré sur `document.documentElement` et persisté sous la clé `rosee_dark_mode`

### Variables CSS principales

| Variable | Skincare (Clair) | Skincare (Sombre) | Make-up |
| :--- | :--- | :--- | :--- |
| `--color-bg` | `#FBF5F1` (Crème) | `#171413` | `#1C0F14` (Prune noire) |
| `--color-surface` | `#F4EAE4` | `#211C1B` | `#27151C` |
| `--color-accent` | `#A9BCA8` (Sauge) | `#A9BCA8` | `#B3123F` (Rouge velours) |
| `--color-secondary` | `#E8C4C0` (Rose poudré) | `#E8C4C0` | `#D9B68C` (Champagne) |

### Détection automatique d'univers (sans bouton manuel)
Conformément à la direction artistique choisie, **aucun bouton manuel** n'interrompt la navigation sur la boutique :
- Sur **`HomePage.jsx`**, un écouteur `scroll` observe la position de la section Make-up (`makeupTriggerRef`). Dès qu'elle atteint `62 %` de la hauteur de fenêtre (`rect.top < window.innerHeight * 0.62`), `setUniverse('makeup')` bascule toute la palette CSS avec une transition douce de `800ms cubic-bezier(0.22, 1, 0.36, 1)`.
- Sur **`CatalogPage.jsx`**, l'univers s'aligne sur le filtre choisi (par défaut `skincare`, puis `makeup` si l'utilisateur filtre sur Make-up).
- Sur **`ProductDetailPage.jsx`**, l'univers adopte automatiquement celui du produit consulté (`product.universe`).

### Typographie éditoriale
- **`--font-display`** : `Fraunces` (serif expressif avec italiques éditoriales pour les titres jusqu'à `clamp(2.75rem, 7.5vw, 6.8rem)`).
- **`--font-body`** : `Manrope` (linéale géométrique lisible pour l'interface et les chiffres tabulaires `.tabular-nums`).
- **`--font-arabic`** : `Tajawal` (activée automatiquement quand `html[dir="rtl"]`).

---

## 5. Couche Données, Modèle Relationnel & Persistance

### Modèle relationnel des 5 collections JSON (`public/data/`)
Les 5 entités sont reliées par des clés étrangères (`id`) :
- **`brands.json`** (`id`, `name`, `country`, `status`, `description`)
- **`categories.json`** (`id`, `name {fr, ar, en}`, `universe`, `status`)
- **`products.json`** (`id`, `name {fr, ar, en}`, `brandId → brands.id`, `categoryId → categories.id`, `universe`, `price` en MAD, `stock`, `volume`, `modelType`, `glbUrl`, `glbFileName`, `posterImage`, `hoverImage`, `shades[]`, `description {fr, ar, en}`, `benefits {fr, ar, en}`)
- **`clients.json`** (`id`, `name`, `email`, `phone`, `city`, `skinType`)
- **`orders.json`** (`id`, `reference`, `clientId → clients.id`, `date`, `status`, `universe`, `city`, `items[]` avec `productId → products.id`, `total`)

### La classe ES6 `CrudRepository` (`src/models/CrudRepository.js`)
Chaque entité instancie un objet `new CrudRepository(storageKey, seedUrl)` :
- **`init()`** : vérifie si `localStorage.getItem(this.storageKey)` contient déjà un tableau JSON valide. Sinon, appelle `reset()`.
- **`reset()`** : exécute `fetch(this.seedUrl)` avec `async/await`, valide `response.ok`, parse le JSON et appelle `saveAll(data)`.
- **`getAll()` / `getById(id)`** : lit et désérialise les données depuis `localStorage` avec protection `try/catch`.
- **`create(payload)`** : génère un identifiant unique si absent, insère l'élément en tête de liste (`[created, ...items]`) et sauvegarde.
- **`update(id, updates)`** : parcourt la liste avec `.map()`, fusionne `{ ...item, ...updates, id }` pour garantir l'immutabilité de la clé primaire, puis sauvegarde.
- **`delete(id)`** : filtre la collection (`items.filter(item => item.id !== id)`), sauvegarde et retourne un booléen confirmant la suppression.

### Orchestration dans `dataService.js`
- `initializeStoreData()` exécute `Promise.all([...])` sur les 5 dépôts au démarrage de l'application (`App.jsx`), et synchronise automatiquement `modelType` et les visuels si `CURRENT_SEED_VERSION` évolue sans écraser les ajouts/commandes de l'utilisateur.
- `resetAllStoreData()` réinitialise les 5 dépôts en parallèle depuis les JSON d'origine. `AdminLayout.jsx` déclenche ensuite l'événement `rosee:data-reset`, écouté par les pages admin.

---

## 6. Gestion des Médias PC : Photos & Modèles 3D `.glb` / `.gltf`

Dans `src/services/mediaStorage.js`, la gestion des fichiers importés depuis l'ordinateur résout une contrainte technique majeure des navigateurs : **`localStorage` est limité à environ 5 Mo**.

### A. Photos Produit (`fileToOptimizedDataUrl`)
1. L'administrateur glisse-dépose ou sélectionne un fichier image (`.jpg`, `.png`, `.webp`) depuis son PC dans `EntityFormModal.jsx`.
2. `fileToOptimizedDataUrl(file, maxWidth = 900, quality = 0.85)` lit le fichier via `FileReader`, le dessine sur un `<canvas>` redimensionné proportionnellement (max 900 px) et l'encode en **DataURL compressée** (JPEG/WebP).
3. L'image ainsi allégée est stockée directement dans `rosee_products` (`localStorage`) sans risquer de saturer le quota.
4. Un bouton **Télécharger** permet à tout moment de récupérer l'image sur son disque (`downloadMediaAsset`).

### B. Modèles 3D `.glb` / `.gltf` (`IndexedDB`)
1. Un fichier `.glb` contenant géométrie et textures pèse souvent plusieurs mégaoctets : le sérialiser en Base64 dans `localStorage` provoquerait une `QuotaExceededError`.
2. **`saveModel3dFile(file)`** ouvre une base **IndexedDB** locale (`rosee_media_db`, object store `models_3d`), stocke le `Blob` binaire natif avec un horodatage et renvoie un identifiant léger sous forme d'URI virtuelle : **`idb-model://<id>`**.
3. Dans `localStorage`, le produit ne conserve que `glbUrl: "idb-model://..."` et `glbFileName: "mon-flacon.glb"`.
4. Au rendu 3D (`ProductModel.jsx`), le hook `useResolvedGlbUrl(glbUrl)` détecte le préfixe `idb-model://`, lit le `Blob` depuis IndexedDB, crée une URL temporaire `URL.createObjectURL(blob)` pour le chargeur `GLTFLoader` / `useGLTF` de Three.js, puis libère proprement la mémoire via `URL.revokeObjectURL()` au démontage du composant.
5. Les boutons de la modale produit permettent également de **télécharger le modèle `.glb`** sur le PC ou de **revenir au modèle 3D procédural Rosée**.

---

## 7. Authentification, Sessions & Routes Protégées

`src/context/AuthContext.jsx` gère la connexion et les droits d'accès :

- **Comptes configurés (`VALID_ACCOUNTS`)** :
  - **Administrateur** : `admin@app.com` / `admin123` (`role: 'admin'`)
  - **Cliente** : `user@app.com` / `user123` (`role: 'user'`, liée à `clientId: 'cli-01'`)
- **Persistance** : la session nettoyée (sans mot de passe) est sauvegardée dans `localStorage` sous `rosee_session`.
- **Sécurité des routes (`ProtectedRoute.jsx`)** :
  - Si `!isAuthenticated` → redirection vers `/login` avec sauvegarde de la destination.
  - Si `requiredRole === 'admin'` et `!isAdmin` → redirection vers `/` pour empêcher un compte client standard d'accéder au back-office.
- **Validation côté formulaire (`LoginPage.jsx`)** : vérification du format email par expression régulière, longueur minimale du mot de passe, messages d'erreur localisés et boutons de remplissage rapide pour les démonstrations.

---

## 8. Internationalisation (i18n) & Support RTL Arabe

`src/context/I18nContext.jsx` gère 3 langues complètes (`fr.json`, `ar.json`, `en.json`) :

1. **Attributs HTML dynamiques** : à chaque changement de langue, un `useEffect` met à jour `document.documentElement.lang` (`fr` / `ar` / `en`) et `document.documentElement.dir` (`rtl` pour l'arabe, `ltr` sinon), puis sauvegarde le choix sous `rosee_lang`.
2. **Fonction `t(key, params)`** : parcourt les objets JSON imbriqués (ex: `'admin.dialogs.confirmDeleteText'`) et remplace dynamiquement les variables `{name}`, `{count}`, etc.
3. **Fonction `localize(field)`** : lit les champs multilingues des données métier (`{ fr, ar, en }`) en retombant proprement sur le français si une traduction manque.
4. **Fonction `formatPrice(amount)`** : formate les montants en dirhams marocains (`MAD` en FR/EN, `د.م` en arabe) via `toLocaleString`.
5. **CSS logique RTL** : utilisation systématique de classes CSS logiques Tailwind (`ps-*`, `pe-*`, `ms-*`, `me-*`, `text-start`, `text-end`, `start-0`, `end-0`) et inversion de direction de la bande de marques (`html[dir="rtl"] .marquee-track { animation-direction: reverse; }`).

---

## 9. Expérience Boutique (Storefront) & Parcours d'Achat

### Page d'accueil (`HomePage.jsx`)
- **Hero asymétrique** avec révélation de titre ligne par ligne (`overflow-hidden` + `motion.span`).
- **Visionneuse 3D Hero** synchronisée avec le scroll (`useScroll` + `useMotionValueEvent`) et reliée à l'**essayeur de teintes interactif** qui recolore le sérum ou le rouge à lèvres en direct.
- **Bande de marques infinie (`BrandMarquee.jsx`)** avec pause au survol.
- **Cartes produits inclinables en 3D (`ProductCard.jsx`)** : rotation perspective suivant la souris, échange fluide entre photo principale et photo de texture au survol, ajout aux favoris et bouton d'ajout rapide au panier.

### Catalogue (`CatalogPage.jsx`)
- Filtres combinés : **Univers** (tous / Skincare / Make-up), **Marque**, **Plage de prix** et **Recherche avec debounce (300 ms)** pour éviter les recalculs à chaque frappe.
- **Tri dynamique** : vedettes, prix croissant/décroissant, nouveautés.

### Fiche Produit (`ProductDetailPage.jsx`)
- **Visionneuse 3D dédiée** avec **hotspots cliquables** (Formule, Flacon/Étui, Teinte active) projetés de l'espace 3D vers l'écran 2D.
- **Sélecteur de teintes** recolorant instantanément le modèle 3D (procédural ou `.glb` importé).
- **Bouton Ajouter au panier** déclenchant une **animation de vol (`FlyToCartLayer.jsx`)** calculée entre les coordonnées du bouton (`getBoundingClientRect()`) et l'icône panier de la Navbar.

### Panier & Validation de Commande (`CartContext.jsx` + `CartDrawer.jsx`)
- Tiroir latéral persistant (`rosee_cart`) en **3 étapes** :
  1. Récapitulatif & ajustement des quantités (borné par `maxStock`).
  2. Formulaire de livraison validé (nom, téléphone marocain, adresse, ville).
  3. Confirmation avec numéro de référence `ROS-XXXX`.
- À la validation (`placeOrder`), l'application exécute une transaction locale :
  - Crée une nouvelle commande dans `ordersRepo` (visible immédiatement dans le Dashboard et Commandes admin).
  - Décrémente automatiquement le stock de chaque produit commandé dans `productsRepo`.

---

## 10. Moteur 3D React Three Fiber & Qualité d'Affichage

L'architecture 3D dans `src/components/three/` a été conçue pour fonctionner de manière fluide, stable avec React 19, et sans dépendre d'API externes :

1. **Chargement paresseux (`React.lazy` + `Suspense`)** : `Viewer.jsx` n'est téléchargé que lorsque la scène devient nécessaire, avec une image éditoriale de secours (`fallbackImage`) pendant le chargement ou si WebGL est désactivé.
2. **15 modèles procéduraux sur mesure (`fallbackModels.jsx`)** fidèles aux familles de produits : `serum`, `cream`, `pump`, `elixir`, `lipstick`, `palette`, `mascara`, `pencil`, `brush`, `tube`, `mist`, `guasha`, `perfume`, `compact` et `nailpolish`.
3. **Support universel `.glb` / `.gltf` (`CustomGlbModel`)** :
   - Protégé par une `ModelErrorBoundary` avec `resetKey` sur l'URL résolue.
   - Normalise automatiquement l'échelle et centre le modèle importé grâce à `<Center>` / `Box3`.
   - Applique la teinte choisie sur les matériaux nommés `shade`, `liquid`, `lipstick`, `pigment` ou `tint` lorsque le modèle en possède.
4. **Correction nette des étiquettes 3D (`labelTexture.js`)** :
   - Chaque étiquette produit est générée sur un `<canvas>` haute résolution (**1024×1024 px**) avec `anisotropy = 8` et `LinearFilter` pour rester parfaitement nette même lors de rotations rapides.
   - `polygonOffset` activé et placement géométrique décalé vers l'extérieur (`radius + 0.006`) pour éliminer tout scintillement (*Z-fighting*) ou effet de double texte flou pendant le mouvement.
5. **Stabilité React 19 & Scroll** :
   - Aucune recréation de `<Canvas>` inutile, nettoyage propre des géométries/textures/ObjectURLs, et prop `disableWheelZoom` activée dans les modales admin afin que la molette scrolle la modale au lieu de zoomer accidentellement dans le canvas.

---

## 11. Atelier d'Administration (Back-Office Interactif)

Accessible uniquement aux comptes `admin` via `/admin`.

### A. Tableau de bord analytique (`AdminDashboardPage.jsx`)
- **Bandeau d'actions rapides** : `+ Nouveau produit` (`/admin/products?action=new`), `+ Nouvelle commande` (`/admin/orders?action=new`), `Voir la boutique` (`/catalog`).
- **6 Cartes KPI cliquables (`KpiCard.jsx`)** avec animation au survol et mini courbe de tendance : Produits, Clients, Commandes, Chiffre d'affaires (MAD), Ruptures de stock, Panier moyen.
- **2 Modules opérationnels en direct** :
  - *Suivi des dernières commandes* : menu déroulant pour changer le statut d'une commande en un clic.
  - *Alertes stock faible* (`stock <= 10`) : boutons `+5` et `+10` pour réapprovisionner immédiatement.
- **5 Graphiques Chart.js dynamiques** recalculés automatiquement par `map`, `filter`, `reduce` et `sort` selon les filtres **Période** (`Tout`, `30j`, `90j`, `365j`) et **Univers** (`Tous`, `Skincare`, `Make-up`) :
  1. Courbe du chiffre d'affaires mensuel (12 mois).
  2. Doughnut des commandes par statut.
  3. Barres du chiffre d'affaires par catégorie.
  4. Barres horizontales du Top 5 des produits vendus.
  5. PolarArea de répartition des clientes par ville.

### B. Composants génériques réutilisables (`src/components/admin/`)
- **`DataTable.jsx`** :
  - Recherche temps réel avec **debounce de 300 ms**.
  - Filtres déroulants configurables + bouton réinitialiser.
  - Tri ascendant/descendant sur toutes les colonnes.
  - Pagination `10 / 25 / 50` lignes par page.
  - Export **CSV UTF-8 avec BOM (`\uFEFF`)** pour que les accents français et caractères arabes s'ouvrent correctement dans Excel.
- **`EntityFormModal.jsx`** :
  - Architecture en **2 colonnes fixes (`flexLayout`)** : en-tête et pied de page figés, colonne gauche dédiée au formulaire à défilement fluide (`overflow-y-auto overscroll-contain data-lenis-prevent`), et colonne droite fixe affichant un **aperçu 3D interactif en direct** ou la **photo produit**.
  - Validation complète en temps réel avec retour visuel par champ.
  - Champs spécialisés : `section` (séparateurs éditoriaux), `imageUpload` (glisser-déposer + compression PC + téléchargement) et `model3dUpload` (import `.glb`/`.gltf` + IndexedDB + téléchargement).
- **`EntityDetailView.jsx`** :
  - Affichage complet d'une fiche (Produit, Catégorie, Marque, Client ou Commande) avec export **PDF via `html2pdf.js`** préservant `dir="rtl"` pour l'arabe.

### C. Intégrité référentielle & Interactivité des 5 CRUD
- **Produits (`/admin/products`)** : steppers `-1` / `+1` de stock en ligne dans le tableau, clic sur la vignette pour inspecter le produit en 3D, bouton de téléchargement de photo et lien direct vers la fiche boutique.
- **Commandes (`/admin/orders`)** : changement du statut directement dans le tableau sans ouvrir de modale, et table détaillée des articles sur la vue `/admin/orders/:id`.
- **Protection contre la suppression orpheline** :
  - Impossible de supprimer une **Catégorie** ou une **Marque** si des produits lui sont encore rattachés (`showBlockedAlert` SweetAlert2).
  - Impossible de supprimer un **Client** qui possède des commandes existantes.

---

## 12. Performance, Accessibilité & Mode Hors-Ligne (PWA)

- **Accessibilité** : attributs `aria-label`, `aria-expanded`, gestion du focus clavier (`:focus-visible`), fermeture des modales via `Escape`, et écoute stricte de `prefers-reduced-motion: reduce` (dans CSS et `ThemeContext.jsx`) pour désactiver Lenis, la rotation continue et les transitions lourdes si demandé par le système.
- **Version allégée mobile** : `Scene.jsx` réduit la densité lumineuse et le post-traitement sur petits écrans ou appareils à faible DPR.
- **Service Worker (`public/sw.js`)** enregistré dans `src/main.jsx` :
  - Pré-cache la page et les JSON initiaux; pour les requêtes GET de même origine, tente le réseau puis utilise le cache en cas d'échec.
  - Ignore les routes `/api/` et les fournisseurs externes; seules les ressources déjà en cache peuvent donc rester accessibles hors connexion.
  - Les modifications boutique restent sauvegardées dans `localStorage` et les modèles 3D dans `IndexedDB`.

---

## 13. Guide de Soutenance : Questions & Réponses Clés

### 1. « Comment persiste-t-on les données sans serveur ni base de données SQL ? »
> Au premier lancement, `initializeStoreData()` appelle `CrudRepository.init()` pour chacun des 5 dépôts (`products`, `categories`, `brands`, `clients`, `orders`). Si `localStorage` est vide, `fetch()` charge les fichiers JSON statiques depuis `/public/data/` et les sauvegarde sous forme de chaînes JSON dans `localStorage`. Toutes les opérations CRUD (`create`, `update`, `delete`) modifient ensuite ce stockage navigateur. Pour les modèles 3D `.glb` volumineux qui dépasseraient les 5 Mo du `localStorage`, `mediaStorage.js` utilise **IndexedDB** via une URI `idb-model://`.

### 2. « Comment évitez-vous la duplication de code dans les 5 pages CRUD ? »
> Toute la logique d'interface répétitive a été factorisée dans trois composants génériques paramétrés par configuration : `DataTable.jsx` (recherche debouncée, tri, pagination, export CSV), `EntityFormModal.jsx` (validation, rendu dynamique des champs, upload médias) et `EntityDetailView.jsx` (fiche détaillée + export PDF). Chaque page admin (`ProductsAdminPage`, `CategoriesAdminPage`, etc.) déclare simplement ses colonnes, ses filtres et ses champs.

### 3. « Comment fonctionne la bascule automatique entre Skincare et Make-up ? »
> `ThemeContext.jsx` expose l'état `universe` et le synchronise avec l'attribut HTML `data-universe`. Sur `HomePage.jsx`, un écouteur de scroll mesure `makeupTriggerRef.current.getBoundingClientRect().top` : lorsque la section Make-up entre dans le viewport, `data-universe` passe à `"makeup"`. En CSS (`index.css`), cela redéfinit instantanément les variables `--color-bg`, `--color-surface`, `--color-accent` et `--color-secondary`, animées sur `800ms`.

### 4. « Pourquoi les textes arabes et les tableaux s'affichent-ils correctement dans les deux sens ? »
> `I18nContext.jsx` bascule `dir="rtl"` sur `<html>` lorsque `lang === 'ar'`. Toutes les marges, bordures et alignements utilisent des propriétés CSS logiques (`ps-*`, `pe-*`, `ms-*`, `text-start`, `text-end`), et l'export CSV ajoute le caractère BOM UTF-8 (`\uFEFF`) tandis que `pdfExport.js` conserve l'attribut `dir` et la police `Tajawal` lors de la capture PDF.

### 5. « Pourquoi le formulaire Produit avait-il un problème de scroll et comment a-t-il été réglé ? »
> Deux causes se cumulaient : la bibliothèque de scroll doux `Lenis` interceptait les événements molette globalement jusque dans l'administration, et la visionneuse 3D partageait le même conteneur scrollable. Nous avons désactivé `Lenis` sur les routes `/admin/*` (`App.jsx`), ajouté `data-lenis-prevent` + blocage du scroll du `body` dans `Modal.jsx`, désactivé le zoom molette sur la prévisualisation 3D (`disableWheelZoom`), et structuré `EntityFormModal.jsx` en deux colonnes dont la gauche scrolle indépendamment avec un en-tête et un bouton Enregistrer toujours visibles.
