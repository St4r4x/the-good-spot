# Design : sous-filtre par sport précis dans le groupe POI "Sport"

Date : 2026-08-10 · Statut : approuvé par Arnaud (session brainstorm)

Complète `docs/superpowers/specs/2026-07-11-poi-map-design.md`, qui note
explicitement ce sous-filtre comme hors scope (section « Hors scope
explicite »). Reprend la piste correspondante de `TODO.md`.

## Périmètre

Affiner le groupe de POI « Sport » existant (8 groupes déjà en place) avec
des sous-filtres par sport précis (tennis, foot, padel, etc.), en s'appuyant
sur le tag OSM `sport=*` déjà présent dans les données Overpass
(`overpass.py`) et dans les réponses Geoapify
(`properties.datasource.raw.sport` sur la catégorie `sport.pitch`) mais
actuellement jeté avant de sortir de l'API `/pois`.

Le sous-filtre est **purement client** : aucun nouvel appel réseau. Il
filtre le tableau de POI « Sport » déjà chargé pour la zone commune
actuelle.

## Liste des sports : dynamique, pas figée

Contrairement à l'idée initiale du TODO (liste fixe tennis/padel/foot), les
chips de sous-filtre sont générées dynamiquement à partir des valeurs
`sport=*` réellement présentes parmi les POI Sport actuellement chargés
(zone + POI actuels). Une zone donnée peut donc afficher des chips
différentes (ex. « Escalade » si un mur d'escalade est dans la zone) —
décision utilisateur explicite, acceptée au prix d'une UI variable d'une
zone à l'autre.

Les POI du groupe Sport sans tag `sport` exploitable (salles de fitness,
centres sportifs génériques, clubs, centres équestres — catégories
`sport.fitness`, `sport.sports_centre`, `activity.sport_club`,
`sport.horse_riding`) sont regroupés sous une chip catch-all **« Autres
sports »**, au même titre que les valeurs `sport=multi` ou toute valeur non
traduite. Chaque POI du groupe tombe dans exactement une chip.

## Backend

- `_geoapify_feature_to_poi` (`backend/main.py`) lit déjà
  `raw = props.get("datasource", {}).get("raw", {})` pour `osm_id`/`osm_type`
  — ajoute `sport: raw.get("sport")` au dict POI retourné.
- `overpass.py` a déjà accès à `tags.get("sport")` (construction du groupe
  Sport) — même ajout du champ `sport` au dict POI Overpass.
- Le point de sortie de l'endpoint `/pois` (`main.py`, actuellement ne garde
  que `lat, lon, name, group`) garde aussi `sport` quand présent. Champ
  optionnel : `null`/absent pour tous les groupes hors Sport, et pour les
  POI Sport sans tag `sport`.
- Aucune traduction, regroupement ou logique métier côté backend — il
  transmet la valeur brute du tag OSM telle quelle (ex. `"soccer"`, pas
  `"football"` — attention, OSM tague le football avec la valeur `soccer`).
- Pas de nouveau paramètre de requête sur `/pois` : le sous-filtre ne change
  ni la requête Geoapify/Overpass ni le bbox, uniquement le post-traitement
  client des résultats déjà récupérés.

## Frontend — logique pure (`frontend/lib/pois.ts`)

- Type `Poi` (défini dans `frontend/lib/api.ts`) étendu avec
  `sport?: string | null`.
- `SPORT_LABELS: Record<string, string>` : table de traduction des valeurs
  OSM connues vers un libellé français (`tennis` → « Tennis », `soccer` →
  « Foot », `padel` → « Padel », `basketball` → « Basket », etc. — liste à
  compléter à l'implémentation contre les valeurs réellement observées,
  même pattern que `POI_GROUP_LABELS`). Toute valeur absente de la table, ou
  POI sans tag `sport`, tombe dans le libellé catch-all « Autres sports ».
- `sportLabel(poi: Poi): string` — retourne le libellé traduit ou « Autres
  sports ». Ne s'applique qu'aux POI du groupe `sport` ; comportement des
  autres groupes inchangé (fallback `DEFAULT_NAMES` existant).
- `sportsInZone(pois: Poi[]): string[]` — labels distincts présents parmi
  les POI Sport actuellement chargés, dans un ordre stable (alphabétique,
  « Autres sports » toujours en dernier) — sert à générer dynamiquement les
  chips de sous-filtre.
- `filterBySport(pois: Poi[], selectedLabels: string[]): Poi[]` — si
  `selectedLabels` est vide, retourne `pois` inchangé (pas de restriction) ;
  sinon ne garde que les POI du groupe Sport dont `sportLabel(poi)` est dans
  `selectedLabels` (les POI des 7 autres groupes ne sont jamais affectés par
  ce filtre).
- Testé dans `frontend/lib/pois.test.ts`, même pattern que l'existant (un
  `describe` par fonction).

## UI (`frontend/components/poi-filters.tsx`)

- Nouvelle rangée de chips secondaires, affichée uniquement quand la chip
  « Sport » est cochée, générée à partir de `sportsInZone(pois)` (donc
  vide/absente s'il n'y a aucun POI Sport chargé pour l'instant).
- Multi-sélection, même pattern que les chips de groupes existantes et que
  `TRAVEL_MODES` dans `workplace-form.tsx` (state local `useState<string[]>`,
  `toggle` par inclusion/exclusion, classes Tailwind identiques
  `border-primary bg-primary/10` sélectionné / `border-border ...
  hover:bg-muted` non sélectionné).
- Aucune chip de sous-filtre cochée = aucune restriction supplémentaire
  (comportement actuel du groupe Sport inchangé par défaut) — confirmé
  explicitement, différent du pattern des 8 groupes principaux (où rien
  coché = rien affiché).
- Décocher la chip « Sport » réinitialise la sélection de sous-filtre à
  vide.
- Props `PoiFilters` étendues en conséquence (sélection de sous-filtre +
  callback), le composant reste stateless comme aujourd'hui (state dans le
  parent).

## Carte / popup (`frontend/components/map/isochrone-map.tsx`)

- Le clustering applique `filterBySport` sur les POI Sport avant de
  construire le `markerClusterGroup` (même effet de rebuild complet
  existant à chaque changement de `pois`/filtre — pas de nouvelle
  optimisation incrémentale, cohérent avec le choix déjà fait pour les
  groupes principaux).
- Icône marqueur : inchangée, une seule icône générique « Sport »
  (`POI_GROUP_ICONS.sport`) — pas d'icône distincte par sport dans cette
  version.
- Popup : `sportLabel(poi)` remplace `POI_GROUP_LABELS[poi.group]` pour les
  POI du groupe Sport (ex. « Tennis » au lieu de « Lieu de sport »),
  inchangé pour les 7 autres groupes.

## Erreurs & cas vides

- Aucun état d'erreur nouveau : le sous-filtre ne fait aucun appel réseau,
  il ne peut pas échouer indépendamment de l'appel `/pois` existant.
- Si un sous-filtre coché ne correspond plus à aucun POI (ex. la zone a
  changé et n'a plus de court de tennis) : la chip disparaît de la liste
  dynamique (elle n'est plus dans `sportsInZone`) et sa valeur est retirée
  silencieusement de la sélection courante — pas de chip orpheline affichée
  comme cochée sans exister dans la liste, pas d'erreur.

## Tests

- Backend : `backend/tests/test_main.py` — étend le test `/pois` existant
  (`test_pois_happy_path`) pour vérifier que le champ `sport` est bien
  transmis pour un POI `sport.pitch` taggé, absent/`null` pour un POI sans
  tag et pour les autres groupes. `test_overpass.py` étendu de la même façon
  pour la source Overpass.
- Frontend : `frontend/lib/pois.test.ts` — nouveaux tests pour
  `sportLabel`, `sportsInZone`, `filterBySport` (cas : valeur connue, valeur
  inconnue, tag absent, groupe non-Sport ignoré, sélection vide = pas de
  restriction).
- Suites existantes (Vitest frontend, pytest backend) doivent rester
  vertes.

## Hors scope (explicite)

- Icônes de marqueur distinctes par sport.
- Filtrage côté serveur par sport (impossible nativement via l'API
  Geoapify Places, déjà noté dans
  `docs/superpowers/specs/2026-07-11-poi-map-design.md`).
- Distance/temps de trajet réel vers un POI (piste séparée du TODO, non
  traitée ici).
- Badge « école la plus proche » dans le popup d'un logement testé (piste
  séparée du TODO, non traitée ici).
- Mise à jour de `DESIGN.md` : pas de nouvelle couleur/icône fonctionnelle
  introduite, rien à documenter côté design system.
