# Design : The Good Spot en web app

Date : 2026-12-26 · Statut : approuvé

## Pourquoi

Le site n'était en ligne nulle part : il fallait Docker et un ordinateur. Dartly et
Pawfolio, eux, s'ouvrent à une adresse et s'installent sur l'écran d'accueil. The Good
Spot suit le même modèle : GitHub Pages pour l'application, Supabase pour le reste.

## Décisions

- **Application** : export statique de Next.js, publié à
  `https://st4r4x.github.io/the-good-spot/` à chaque fusion dans `main`.
- **Installation** : un manifeste et des icônes. L'application installée s'ouvre sur la
  carte. Pas de mode hors ligne : sans réseau, ni carte ni calcul.
- **Calculs** : le serveur Python est réécrit en TypeScript dans une fonction Supabase,
  `api`, avec les mêmes adresses (`/zone`, `/housing`, `/pois`) et les mêmes réponses.
  Un seul serveur à maintenir : `backend/` et Docker disparaissent.
- **Connexion** : la fonction vérifie elle-même le jeton. Le contrôle de la plateforme
  accepte aussi la clé publique du projet, et ses refus n'ont pas les en-têtes CORS : le
  navigateur n'y verrait qu'une panne réseau.
- **Contour de la zone** : une grille de 50 m (distance au cercle le plus proche) puis sa
  courbe de niveau. L'union de milliers de cercles est trop lente en JavaScript, et une
  fonction Supabase a 2 s de calcul et 256 Mo.
- **Limites d'appels** : comptées dans la base (200 par personne et 700 chez Transitous,
  sur 24 h), car une fonction n'a pas de mémoire entre deux appels.
- **Zone déjà calculée** : gardée un jour par le navigateur (`Cache-Control: private`).
  Rien de plus n'est enregistré sur le serveur, et rouvrir l'application ne recalcule rien.
- **Points d'intérêt** : le cache `poi_cache` passe dans la base du projet, 30 jours.
- **Clé Geoapify** : secret de la fonction, jamais dans le dépôt ni dans la page.

## Hors périmètre

- Mode hors ligne, notifications, bouton d'installation dans la page.
- Fichier APK : l'application s'installe depuis le navigateur.
- Déploiement automatique de la fonction : il demande un jeton Supabase dans GitHub.
