# The Good Spot

**[Ouvrir The Good Spot](https://st4r4x.github.io/the-good-spot/)**

Trouve une zone de logement équitable pour un couple avec deux lieux de travail
différents, en se basant sur de vrais temps de trajet porte-à-porte (transport en
commun, marche, vélo ou voiture — pas une estimation à vol d'oiseau).

1. Réponds à quatre questions : acheter ou louer, les deux adresses de travail, un temps de
   trajet max (jusqu'à 60 min) avec un ou plusieurs moyens de transport (transports en commun,
   marche, vélo, voiture) et, en transports, une heure d'arrivée, puis ce qui compte autour.
   Les trajets se règlent pour les deux, ou pour chacun (« Réglages différents pour chacun »).
2. L'app calcule la zone atteignable autour de chaque lieu pour chaque moyen de
   transport coché (d'après les horaires officiels en transports), les combine
   (union — atteignable par au moins un des moyens choisis), et affiche
   l'intersection des deux lieux sur la carte : c'est la zone où habiter satisfait
   les deux trajets.
3. Teste un logement (« Tester ») : colle le lien d'une annonce Bien'ici, dont le prix, la
   surface et le lieu approximatif se remplissent, ou donne une adresse. Si l'annonce ne dit que
   la ville, cherche la rue, le métro ou l'école dont elle parle, ou montre l'endroit sur une
   carte. L'app calcule le meilleur trajet réel (parmi les moyens de transport choisis) vers
   chacun des deux lieux de travail, avec les lignes à prendre et les correspondances, et dit
   si les deux durées conviennent. Touche un logement sur la carte pour y voir ses
   deux trajets, ou appuie longtemps n'importe où (clic droit sur ordinateur) pour savoir à qui
   l'endroit convient et le tester.
4. Suis tes recherches dans « Logements » : la liste se trie par trajet total, écart
   entre les deux trajets ou prix, et la fiche de chacun donne l'essentiel sur chaque
   sujet (trajets, prix, aides, écoles, lieux autour, annonce et notes), le détail à un
   geste. Ce qui vaut pour tous est dans « Notre projet ». Sur un téléphone, glisse un logement
   vers la droite pour passer à l'étape suivante, vers la gauche pour l'écarter ; un appui long
   ouvre ses actions, dont « Partager ».
5. Choisis les lieux qui comptent (école, parc, marché, épicerie, padel, sport…) :
   ils s'affichent sur la carte, avec leurs horaires, leur téléphone et leur site quand ils
   sont connus, et chaque logement testé indique le plus proche de chaque type, à vol
   d'oiseau. Depuis sa fiche, touche un lieu pour le voir sur la carte.
6. Ajoute tes propres lieux (un club, une crèche, des proches), cinq au plus, en les
   cherchant par nom, par type ou par adresse : chaque logement testé donne le temps pour y
   aller, à pied jusqu'à 20 min de marche, au plus rapide entre la marche et les transports
   au-delà.
7. Vois dans quelles écoles iraient tes enfants : la fiche d'un logement en Île-de-France
   donne le collège public de son secteur, et la maternelle et l'élémentaire dans les villes
   qui publient les leurs (les plus proches ailleurs). Chaque école a sa fiche : élèves par
   classe, résultats, cantine, contact.
8. Vois si un appartement à vendre est au bon prix : avec son prix et sa surface, la fiche
   le compare aux ventes voisines (en Île-de-France), et retrouve les étiquettes énergie
   connues à son adresse. Un appartement neuf est comparé au neuf, avec le prix de l'ancien à
   côté. Un repère, pas une estimation : l'étage, l'état ou une terrasse n'y sont pas comptés.
9. Trouve vos aides à l'achat : quelques questions, posées une à la fois dès qu'un prix est connu,
   donnent pour chaque logement le prêt à taux zéro et ses mensualités, le prêt Action
   Logement, les frais de notaire réduits, la TVA à 5,5 % ou le bail réel solidaire, et la
   raison de chaque refus.

Si vous louez, la fiche donne le loyer au m² à la place des points 8 et 9, et garde les étiquettes
énergie. « Acheter », « Louer » ou « Les deux » se change dans « Notre projet ».

Un compte (email/mot de passe ou Google) est nécessaire pour utiliser l'app —
les lieux de travail, l'historique des logements testés et les lieux ajoutés sont
synchronisés entre appareils via Supabase.

## Installer l'application

C'est une web app : rien à télécharger d'un store, et elle est toujours à jour.

- **Android (Chrome)** : menu ⋮, puis « Ajouter à l'écran d'accueil ».
- **iPhone (Safari)** : bouton Partager, puis « Sur l'écran d'accueil ».
- **Ordinateur (Chrome, Edge)** : icône d'installation dans la barre d'adresse.

Elle s'ouvre alors sur la carte, en plein écran. Elle a besoin du réseau. Sur Android, elle est
aussi dans la liste « Partager » : une annonce partagée est testée directement.

## Stack

- **Application** : Next.js 16 / React 19 / TypeScript / Tailwind v4 / shadcn/ui
  (`frontend/`), exportée en fichiers statiques et servie par GitHub Pages. Carte
  Leaflet et calculs géométriques Turf.js (intersection de polygones, test
  point-dans-polygone) dans le navigateur.
- **Calculs** : une Edge Function Supabase en TypeScript (`supabase/functions/api`).
  Elle interroge les services cartographiques, dont Geoapify avec une clé qui
  n'arrive jamais dans le navigateur, et dessine les zones en transports.
- **Comptes et données** : Supabase (Auth et Postgres).
- **Temps de trajet**, sans clé :
  - transports : [Transitous](https://transitous.org/), horaires officiels. Réservé
    aux projets open source et non commerciaux, 720 requêtes par jour au plus sans
    leur accord (l'app s'arrête à 700) ;
  - marche et voiture : [IGN, Géoplateforme](https://geoservices.ign.fr/services-geoplateforme-itineraire).
- **Lieux d'Île-de-France** : un extrait mensuel d'OpenStreetMap, préparé par
  [Geofabrik](https://download.geofabrik.de/europe/france/ile-de-france.html), publié avec
  l'application et lu par le navigateur. [Overture Maps](https://overturemaps.org) y ajoute
  les padels, salles de sport et piscines qui manquent, et des téléphones et sites.
- **Écoles d'Île-de-France** : [ministère de l'Éducation nationale](https://data.education.gouv.fr)
  (Licence Ouverte), publiées de la même façon. Secteurs des maternelles et élémentaires :
  villes de [Paris](https://data.iledefrance.fr/explore/dataset/secteurs-scolaires/) (ODbL),
  Argenteuil, Clichy, Meudon et Sèvres (Licence Ouverte).
- **Prix des appartements d'Île-de-France** :
  [demandes de valeurs foncières géolocalisées](https://www.data.gouv.fr/datasets/demandes-de-valeurs-foncieres-geolocalisees/)
  de la DGFiP et d'Etalab (Licence Ouverte), mises à jour en avril et en octobre. L'application
  publie des prix par carré de 200 m (400 m pour le neuf), jamais une vente.
- **Aides à l'achat** : les règles sont écrites dans `frontend/lib/aids.ts`, avec leurs sources
  et leur date. **À vérifier chaque mois de janvier**, quand la plupart des plafonds changent.
  La [zone de chaque commune](https://www.data.gouv.fr/datasets/liste-des-communes-selon-le-zonage-abc/)
  (ministère du Logement) et les
  [quartiers prioritaires](https://data.iledefrance.fr/explore/dataset/qp-politiquedelaville-shp/)
  (Région Île-de-France), en Licence Ouverte, sont publiés avec l'application. Le calcul est
  fait dans le navigateur ; les réponses, dont les revenus, sont dans le compte de la personne,
  qui peut les effacer. Avant la dernière question, elles ne sont que dans l'onglet ouvert.
- **Étiquettes énergie** : [ADEME](https://data.ademe.fr/datasets/dpe03existant) (Licence
  Ouverte). Ouvrir une fiche envoie l'adresse du logement à l'IGN, qui en donne le numéro, puis
  ce numéro à l'ADEME.
- **Annonces** : [Bien'ici](https://www.bienici.com/), une seule à la fois, lue par le navigateur
  quand la personne donne son lien. Seuls le prix, la surface, le neuf ou l'ancien et la position
  approximative sont gardés, avec le lien ; l'IGN donne l'adresse la plus proche. Ce n'est pas un
  service officiel, et leurs conditions demandent un accord pour réutiliser leur contenu : la
  lecture peut s'arrêter à tout moment, et l'app demande alors de montrer l'endroit.
- **Adresses et lieux proposés pendant la saisie** : [IGN, Géoplateforme](https://geoservices.ign.fr)
  (Base Adresse Nationale et BD TOPO), à qui le navigateur envoie les lettres tapées. Pour dire où
  est un logement, il envoie aussi la ville où chercher et le point montré sur la carte ; le contour
  de la ville vient d'ADMIN EXPRESS. Pour « Nos lieux », il envoie la position des lieux proposés, pour
  avoir leur adresse.
- **Adresses, vélo et lieux des autres régions** : [Geoapify](https://www.geoapify.com/) — plan gratuit
  (3000 crédits/jour, sans CB). Prend aussi le relais quand Transitous ou l'IGN ne
  répond pas ; ses zones sont alors annoncées comme limitées à 15 min sur ce plan.

## Développer

```bash
cd frontend
npm ci
npm run dev
```

avec, dans `frontend/.env.local`, l'adresse et la clé publique du projet Supabase :

```
NEXT_PUBLIC_SUPABASE_URL=https://wgfcywjykimvxkwpgdob.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_Kqhf3XYt3o0uQNFe52mojQ_4Ev4NOxu
```

`http://localhost:3000` présente le produit ; la carte est sur `/app/` (redirige vers
`/login/` sans compte connecté, puis vers `/onboarding/` tant que le profil n'est pas
complet). Les calculs viennent de la fonction en ligne.

Pour travailler sur la fonction elle-même, avec [Deno](https://deno.com) :

```bash
cp supabase/functions/.env.example supabase/functions/.env   # puis le remplir
cd supabase/functions/api
deno task dev
```

et ajouter `NEXT_PUBLIC_API_URL=http://localhost:8000` à `frontend/.env.local`.

Les lignes et gares d'Île-de-France affichées sur la carte viennent de
`frontend/public/transit-idf.json`, généré depuis les données ouvertes
d'Île-de-France Mobilités (sans clé). À relancer à l'ouverture d'une ligne :

```bash
cd frontend && node scripts/build-transit.mjs
```

Les lieux, les écoles et les prix d'Île-de-France sont dans `frontend/public/places/`, hors du dépôt. Sans
eux, l'app demande les lieux à Geoapify, qui n'en donne qu'une partie, et ne sait rien des écoles ni des prix. Pour les avoir en développement,
avec [osmium-tool](https://osmcode.org/osmium-tool/) installé :

```bash
cd frontend && node scripts/build-places.mjs
```

## Mettre en ligne

- **L'application** : `.github/workflows/web.yml` la publie à chaque fusion dans `main`, et
  le 2 et le 16 de chaque mois pour mettre à jour les lieux, les écoles et les prix. Si une
  source ne répond pas, ou met plus de 3 minutes, ce qui est en ligne est gardé, et la tâche
  affiche un avertissement avec la raison.
  GitHub suspend ces mises à jour après 60 jours sans activité dans le dépôt.
- **La base et la fonction** : à la main, avant de fusionner ce qui en dépend. Passer
  la nouvelle migration dans l'éditeur SQL de Supabase, puis
  `supabase functions deploy api`.

Réglages à faire une seule fois :

1. GitHub, Settings → Pages : Source « GitHub Actions ».
2. Supabase, Edge Functions → Secrets : `GEOAPIFY_API_KEY` (clé gratuite sur
   [myprojects.geoapify.com](https://myprojects.geoapify.com)).
3. Supabase, Authentication → URL Configuration : Site URL
   `https://st4r4x.github.io/the-good-spot/`, et Redirect URLs
   `https://st4r4x.github.io/the-good-spot/**` et `http://localhost:3000/**`. Sans cela,
   Google et les emails ne ramènent pas à l'app.
4. Pour la connexion Google : des identifiants OAuth (Google Cloud Console), à mettre
   dans Authentication → Providers → Google. Côté Google, l'adresse à ajouter aux « URI de
   redirection autorisés » est `https://wgfcywjykimvxkwpgdob.supabase.co/auth/v1/callback`.

## Structure

```
.
├── frontend/           l'application (Next.js) : formulaires, carte, comptes
├── supabase/
│   ├── functions/api/  les calculs : /zone, /housing et /trips (Transitous, IGN, Geoapify), /place et /pois (Geoapify)
│   └── migrations/     le schéma de la base, dans l'ordre
├── PRODUCT.md          contexte produit (register, users, brand personality)
├── DESIGN.md           système de design (couleurs, typo, composants)
└── TODO.md             pistes sur les points d'intérêt
```

`PRODUCT.md` et `DESIGN.md` sont lus par le skill `impeccable` pour garder les
futures évolutions d'UI cohérentes avec le ton et la palette déjà choisis — à
mettre à jour si le positionnement ou le style visuel changent.

## API

À l'adresse `https://wgfcywjykimvxkwpgdob.supabase.co/functions/v1/api`.

- `GET /zone?address=...&minutes=1-60&mode=transit|walk|bicycle|drive&arrive_at=09:00` →
  géocode l'adresse, retourne la zone d'où on l'atteint en GeoJSON (`mode`
  optionnel, défaut `transit` ; `arrive_at` ne sert qu'aux transports, défaut
  09:00). `estimated: true` quand les horaires n'ont pas répondu.
- `GET /housing?address=...&work1_lat=...&work1_lon=...&work2_lat=...&work2_lon=...&modes1=transit,walk&modes2=drive&arrive_at1=09:00&arrive_at2=10:00`
  → géocode l'adresse candidate, retourne la durée du meilleur trajet vers chacun
  des deux points (`time_to_work1_minutes`) et son détail (`trip_to_work1` :
  moyen, heures, lignes ; `null` si seule la durée est connue). `path` est le tracé, de
  chaque étape en transports ou du trajet entier sinon, dans
  l'[encodage de Google](https://developers.google.com/maps/documentation/utilities/polylinealgorithm)
  à `precision` décimales (`null` s'il n'existe pas).
- `GET /pois?bbox=lon1,lat1,lon2,lat2&groups=school,parks,market`
  → retourne les points d'intérêt de Geoapify dans le rectangle englobant (`name` peut
  être `null`). L'app ne s'en sert que hors d'Île-de-France. Seuls les groupes demandés sont cherchés, et un
  lieu est renvoyé une fois par groupe auquel il appartient. Groupes : `school`,
  `childcare`, `playground`, `parks`, `market`, `grocery`, `supermarket`, `bakery`,
  `food_shop`, `padel`, `gym`, `pool`, `sport`, `health`, `catering`, `public_transport`,
  `culture` (définis dans `supabase/functions/api/groups.ts`).
  `partial: true` quand la liste est incomplète : plus de 500 lieux, ou un groupe que
  Geoapify ne connaît pas (`padel`, `pool`).
  Résultats complets gardés 30 jours dans la table `poi_cache`, par tuile (~1 km) et par
  groupe : la limite par compte ne compte que les recherches nouvelles.
- `GET /place?address=...` → géocode l'adresse : `resolved_address`, `lat`, `lon`.
- `GET /trips?homes=lat,lon;lat,lon&places=lat,lon` → le temps de chaque logement vers chaque
  lieu, 20 trajets au plus : `{"trips": [{"home": 0, "place": 0, "trip": {"minutes": 12,
  "mode": "walk"}}]}`. `home` et `place` sont les rangs dans les listes, `mode` vaut `walk` ou
  `transit`, pour arriver à 19 h, et `trip` vaut `null` sans itinéraire. Un trajet qu'aucun
  service n'a pu calculer est absent. Compte pour un calcul par tranche de deux trajets.
- Toutes les routes exigent un JWT Supabase valide en en-tête
  `Authorization: Bearer <token>` (401 sinon), et sont limitées à 200 calculs
  par compte et par 24 h au total.

## Tests e2e

`frontend/e2e/` contient un test Playwright du parcours critique (login →
zone commune → test d'un logement). Il tourne contre le frontend seul
(`npm run dev`) : les appels à la fonction sont simulés au niveau réseau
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
[IGN](https://geoservices.ign.fr), DGFiP, ADEME, ministère du Logement et Région
Île-de-France (Licence Ouverte 2.0),
[Overture Maps Foundation](https://overturemaps.org)
([CDLA Permissive 2.0](https://cdla.dev/permissive-2-0/)), et les
[sources de Transitous](https://transitous.org/sources/), qui n'admettent pas
d'usage commercial du service. Les fichiers de lieux publiés avec le site mélangent
OpenStreetMap et Overture Maps : ils sont sous ODbL.
