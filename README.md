# Rosée — Boutique de beauté interactive

Rosée est une application web de démonstration d'une boutique de soins et de maquillage. Elle propose une boutique en ligne, un espace client et un back-office d'administration, avec une interface trilingue (français, anglais et arabe), des expériences 3D et des catalogues externes.

> Projet réalisé par **Hanae Chaiboub** et **Nouhaila Bouanan**.

## Fonctionnalités principales

- Accueil éditorial et catalogue filtrable par univers, catégorie, marque, prix et recherche.
- Fiches produits avec teintes, favoris, visuels 3D procéduraux ou modèles GLB/GLTF importés.
- Panier, formulaire de livraison et création locale de commandes de démonstration.
- Tableau de bord et CRUD pour les produits, catégories, marques, clients et commandes.
- Import de produits depuis des API beauté externes.
- Français, anglais et arabe avec mise en page RTL; thème sombre et animations adaptées aux préférences système.
- Recommandations de soins selon la météo d'une ville marocaine.
- Service Worker pour la mise en cache des ressources locales.

## Technologies

- React 19, React Router et Vite
- JavaScript ES modules et JSX pour l'interface; TypeScript pour le serveur Express
- Tailwind CSS, Motion et Lenis
- Three.js, React Three Fiber et Drei
- Express pour les API REST
- `localStorage` pour les collections et préférences locales; IndexedDB pour les modèles 3D binaires

## Installation et lancement

Prérequis : Node.js et npm.

```bash
npm install
npm run dev
```

Le serveur de développement démarre sur `http://localhost:3000` par défaut. La variable `PORT` permet de modifier le port.

Commandes utiles :

```bash
npm run build   # construit l'application dans dist/
npm run preview # prévisualise le build Vite
npm run lint    # vérifie les types et diagnostics avec TypeScript
```

Le script `dev` utilise `tsx` pour exécuter `server.ts` et sert Vite via le middleware Express. En production, le serveur Express sert le build de `dist/`.

## Variables d'environnement

Copier `.env.example` vers `.env` si une configuration locale est nécessaire. Les écritures de l'API peuvent être protégées avec une clé définie côté serveur :

```env
ROSEE_API_ADMIN_KEY=une-cle-de-serveur
```

Ne jamais publier une vraie clé dans le dépôt, dans le navigateur ou dans un fichier versionné. En l'absence de cette variable, l'interface API permet une configuration initiale à usage unique; le serveur conserve un dérivé `scrypt` de la clé.

## Architecture du projet

```text
.
├── public/
│   ├── data/                 # Seeds JSON de la boutique
│   └── sw.js                 # Service Worker
├── server.ts                 # Démarrage Express, routes et serveur Vite/production
├── server/
│   └── beautyApi.ts          # Logique REST, validation, stockage et fournisseurs externes
└── src/
    ├── App.jsx               # Providers, routes et mise en page générale
    ├── main.jsx              # Point de montage React
    ├── context/              # Auth, panier, langue, thème et notifications
    ├── components/
    │   ├── admin/             # Composants réutilisés du back-office
    │   ├── layout/            # Navigation, panier, footer et structure générale
    │   ├── storefront/        # Composants de la boutique
    │   ├── three/             # Scènes et modèles 3D
    │   └── ui/                # Composants d'interface génériques
    ├── i18n/                  # Dictionnaires FR, AR et EN
    ├── models/                # Repository CRUD local
    ├── pages/                 # Pages client et pages admin
    ├── services/              # Données, import, APIs, médias et météo
    └── utils/                 # Images, confirmations et exports
```

Pour une explication détaillée des modules et des parcours, consulter le [guide de préparation à l'oral](GUIDE_EXAMEN_ORAL_ROSEE.md). La [documentation technique historique](DOCUMENTATION_PROJET_ROSEE.md) conserve des détails de conception, mais certaines sections décrivent une version antérieure.

## Données et API

### Données de la boutique

Les fichiers `public/data/*.json` fournissent les données initiales. `src/services/dataService.js` initialise les dépôts via `CrudRepository`; les créations, modifications et suppressions de la boutique sont enregistrées dans le `localStorage` du navigateur. Ce stockage est local à l'appareil et au navigateur, il n'est pas partagé entre les visiteurs.

Les modèles 3D importés sont stockés comme blobs dans IndexedDB. La fiche produit n'en conserve que l'identifiant interne.

### API Express

Les routes principales sont :

| Méthode | Endpoint | Fonction |
|---|---|---|
| GET | `/api/health` | Vérification du serveur |
| GET | `/api/makeup` et `/api/skincare` | Liste filtrable et paginée |
| GET | `/api/{univers}/:id` | Détail d'un produit |
| GET | `/api/{univers}/meta` | Métadonnées et statistiques |
| GET | `/api/{univers}/external` | Produits externes normalisés |
| POST, PUT, DELETE | `/api/{univers}` | Écritures protégées par clé API |
| GET | `/api/image-proxy` | Chargement contrôlé d'images de domaines autorisés |

Les écritures du catalogue API sont séparées des données de la boutique locale et sont conservées dans `data/api_catalog.json`. Les fournisseurs externes nécessitent une connexion réseau; leurs résultats sont mis en cache temporairement par le serveur.

## Limites de la version de démonstration

- Les comptes client et administrateur de `AuthContext` sont des comptes de démonstration côté navigateur; ce mécanisme ne remplace pas une authentification serveur.
- Les commandes et stocks du parcours boutique sont stockés localement dans le navigateur. Aucun paiement réel ni traitement de commande centralisé n'est configuré.
- Le taux USD/MAD utilisé pour normaliser certains catalogues externes est fixe et indicatif.
- La météo et les fournisseurs de produits dépendent de services réseau externes.

## Aide à la compréhension

Les commentaires dans les fichiers source sont réservés aux décisions, étapes de traitement et règles métier qui ne sont pas immédiatement évidentes. Les fichiers JSON restent sans commentaires afin de conserver un format valide.
