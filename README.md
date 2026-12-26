# The Good Spot

Trouve une zone de logement équitable pour un couple avec deux lieux de travail
différents, en se basant sur de vrais temps de trajet porte-à-porte (transport en
commun, marche, vélo ou voiture — pas une estimation à vol d'oiseau).

1. Renseigne les deux adresses de travail + un temps de trajet max (jusqu'à 60 min)
   + un ou plusieurs moyens de transport (transports en commun, marche, vélo,
   voiture) et, en transports, une heure d'arrivée. Ces réglages sont communs aux
   deux lieux, ou propres à chacun en cochant « Réglages différents pour chacun ».
2. L'app calcule la zone atteignable autour de chaque lieu pour chaque moyen de
   transport coché (d'après les horaires officiels en transports), les combine (union — atteignable par au moins
   un des moyens choisis), et affiche l'intersection des deux lieux sur la carte :
   c'est la zone où habiter satisfait les deux trajets.
3. Teste une adresse de logement candidate : l'app géocode l'adresse, calcule le
   meilleur trajet réel (parmi les moyens de transport choisis) vers chacun des
   deux lieux de travail, avec les lignes à prendre et les correspondances, et dit
   si les deux durées conviennent.
4. Suis tes recherches : chaque logement testé a une fiche facultative (statut,
   loyer ou prix, surface, lien de l'annonce, notes), et la liste se trie par
   trajet total, écart entre les deux trajets ou prix.

Un compte (email/mot de passe ou Google) est nécessaire pour utiliser l'app —
les lieux de travail et l'historique des logements testés sont synchronisés
entre appareils via Supabase.

## Stack

- **Backend** : FastAPI (`backend/`), un seul rôle : interroger les services
  cartographiques, dont Geoapify avec la clé API côté serveur, jamais exposée au
  navigateur.
- **Frontend** : Next.js 16 / React 19 / TypeScript / Tailwind v4 / shadcn/ui
  (`frontend/`), carte Leaflet + calculs géométriques Turf.js (intersection de
  polygones, test point-dans-polygone) faits côté client.
- **Temps de trajet**, sans clé :
  - transports : [Transitous](https://transitous.org/), horaires officiels. Réservé
    aux projets open source et non commerciaux, 720 requêtes par jour au plus sans
    leur accord (le backend s'arrête à 700) ;
  - marche et voiture : [IGN, Géoplateforme](https://geoservices.ign.fr/services-geoplateforme-itineraire).
- **Adresses, lieux et vélo** : [Geoapify](https://www.geoapify.com/) — plan gratuit
  (3000 crédits/jour, sans CB). Prend aussi le relais quand Transitous ou l'IGN ne
  répond pas ; ses zones sont alors annoncées comme limitées à 15 min sur ce plan.

## Lancer le projet

```bash
cp .env.example .env
# renseigner GEOAPIFY_API_KEY dans .env (clé gratuite sur myprojects.geoapify.com)
docker compose up --build
```

Ouvrir `http://localhost:3000` (ou le port défini via la variable d'env `PORT`)
— la page d'accueil présente le produit, l'app
carte est sur `/app` (redirige vers `/login` si aucun compte n'est connecté,
puis vers `/onboarding` en 2 étapes tant que le profil n'est pas complet).

Un compte Supabase est nécessaire pour utiliser l'app : renseigner
`SUPABASE_URL` dans `.env` (URL du projet Supabase — le backend vérifie les
JWT via l'endpoint JWKS `${SUPABASE_URL}/auth/v1/.well-known/jwks.json`), et
créer `frontend/.env.local` avec :

Le cache des points d'intérêt (réduit fortement la consommation du quota
Geoapify) est activé par défaut en local : `docker compose up --build`
démarre aussi un Postgres local (`db`), avec la migration
`supabase/migrations/0005_poi_cache.sql` appliquée automatiquement au premier
démarrage (sur une base locale plus ancienne, l'appliquer à la main ou repartir
d'un volume vide avec `docker compose down -v`). `DATABASE_URL` est déjà pointé dessus dans
`docker-compose.yml` — rien à configurer.

Pour peupler ce cache local avec les POI Overpass (OSM) de toute
l'Île-de-France, et développer `/pois` sans dépendre du réseau (Overpass,
Geoapify) ni du projet Supabase distant :

```bash
docker compose exec backend python seed_idf_pois.py
```

Hors Île-de-France, `/pois` continue de fonctionner normalement (fetch live
+ cache), sans changement. Le cache expire après 30 jours — relancer la
commande ci-dessus si besoin. La couverture peut être partielle sur une
exécution donnée selon la disponibilité réelle de l'API publique Overpass ;
relancer le script est sûr (idempotent) et remplit généralement plus de tuiles
sur les exécutions ultérieures.

Hors Docker (ex. déploiement prod), pointer `DATABASE_URL` vers un Postgres
distant (ex. le pooler Supabase, Project Settings → Database → Connection
string) après y avoir appliqué la même migration (`0005_poi_cache.sql`). Sans `DATABASE_URL`,
`/pois` continue de fonctionner sans cache (comportement précédent).

```
NEXT_PUBLIC_SUPABASE_URL=https://wgfcywjykimvxkwpgdob.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_Kqhf3XYt3o0uQNFe52mojQ_4Ev4NOxu
```

Les lignes et gares d'Île-de-France affichées sur la carte viennent de
`frontend/public/transit-idf.json`, généré depuis les données ouvertes
d'Île-de-France Mobilités (sans clé). À relancer à l'ouverture d'une ligne :

```bash
cd frontend && node scripts/build-transit.mjs
```

La connexion Google nécessite en plus des identifiants OAuth configurés
dans Supabase Auth → Providers → Google (à créer dans Google Cloud
Console).

## Structure

```
.
├── backend/           FastAPI : /zone, /housing (Transitous, IGN, Geoapify), /pois (Geoapify + Overpass, cache Postgres)
├── frontend/           Next.js : formulaire + carte
├── supabase/
│   └── migrations/     migrations SQL versionnées (appliquées à la main via le SQL editor Supabase)
├── docker-compose.yml
├── PRODUCT.md          contexte produit (register, users, brand personality)
├── DESIGN.md           système de design (couleurs, typo, composants)
└── TODO.md             prochaine phase : points d'intérêt
```

`PRODUCT.md` et `DESIGN.md` sont lus par le skill `impeccable` pour garder les
futures évolutions d'UI cohérentes avec le ton et la palette déjà choisis — à
mettre à jour si le positionnement ou le style visuel changent.

## API backend

- `GET /zone?address=...&minutes=1-60&mode=transit|walk|bicycle|drive&arrive_at=09:00` →
  géocode l'adresse, retourne la zone d'où on l'atteint en GeoJSON (`mode`
  optionnel, défaut `transit` ; `arrive_at` ne sert qu'aux transports, défaut
  09:00). `estimated: true` quand les horaires n'ont pas répondu.
- `GET /housing?address=...&work1_lat=...&work1_lon=...&work2_lat=...&work2_lon=...&modes1=transit,walk&modes2=drive&arrive_at1=09:00&arrive_at2=10:00`
  → géocode l'adresse candidate, retourne la durée du meilleur trajet vers chacun
  des deux points (`time_to_work1_minutes`) et son détail (`trip_to_work1` :
  moyen, heures, lignes ; `null` si seule la durée est connue).
- `GET /pois?bbox=lon1,lat1,lon2,lat2&groups=education,sport,commerce,health,parks,catering,public_transport,culture`
  → retourne les points d'intérêt dans le rectangle englobant, fusionnés
  depuis Geoapify et Overpass (OpenStreetMap) et dédupliqués, groupés par
  catégorie (`name` peut être `null`). Seuls les groupes demandés sont cherchés.
  `partial: true` quand Overpass n'a pas répondu : la liste est alors incomplète.
  Résultats mis en cache par tuile géographique (~1km) et par groupe, 30 jours,
  si `DATABASE_URL` est configuré — le quota Geoapify n'est décompté que
  lorsqu'au moins une tuile n'est pas en cache.
- `/zone`, `/housing`, `/pois` exigent un JWT Supabase valide en en-tête
  `Authorization: Bearer <token>` (401 sinon), et sont limités à 200 req/jour
  par compte, cumulés sur les trois endpoints.

## Tests e2e

`frontend/e2e/` contient un test Playwright du parcours critique (login →
zone commune → test d'un logement). Il tourne contre le frontend seul
(`npm run dev`) — pas de backend, pas de docker-compose : les appels
`/api/zone`, `/api/housing`, `/api/pois` sont mockés au niveau réseau
(`frontend/e2e/mocks.ts`).

**Setup, une seule fois** :
1. Créer un compte dans le projet Supabase du `.env.local` (signup normal
   via `/login` avec un email/mot de passe dédiés aux tests).
2. Compléter l'onboarding une fois à la main avec ce compte (le moyen de
   transport enregistré n'a pas d'importance : le test force lui-même
   « Transports » avant de remplir les adresses).
3. Créer `frontend/.env.test.local` :
   ```
   E2E_TEST_EMAIL=<email du compte de test>
   E2E_TEST_PASSWORD=<mot de passe du compte de test>
   ```

**Lancer le test** :
```bash
cd frontend
npx playwright install chromium   # une fois
npm run test:e2e
```

Sans `.env.test.local` (ou sans les deux variables), le test du parcours
critique est *skip* proprement — seul le test de fumée (chargement de la
page d'accueil) s'exécute.

Chaque exécution écrit une nouvelle ligne dans `housing_searches` pour ce
compte (le formulaire de test de logement insère à chaque soumission,
comme en usage normal) — sans conséquence sur le test lui-même, mais à
savoir si vous inspectez ce compte dans Supabase.

## Licence

Code sous [licence MIT](LICENSE). Les données ont leurs propres licences : ©
les contributeurs d'[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL),
[Île-de-France Mobilités](https://data.iledefrance-mobilites.fr) et
[IGN](https://geoservices.ign.fr) (Licence Ouverte 2.0), et les
[sources de Transitous](https://transitous.org/sources/), qui n'admettent pas
d'usage commercial du service.
