# Design : gestion des tags OSM sport composés dans le sous-filtre par sport

Date : 2026-08-10 · Statut : approuvé par Arnaud (session brainstorm)

Corrige un gap trouvé lors d'une vérification manuelle de
`docs/superpowers/specs/2026-08-10-poi-sport-subfilter-design.md` (déjà
mergée) : les valeurs de tag `sport=*` composées ne sont pas prises en
charge.

## Périmètre

L'API Geoapify Places tague les terrains multi-sports avec des valeurs
`sport=*` composées, séparées par des points-virgules (convention OSM), ex.
`sport=soccer;basketball` ou `sport=tennis;fitness;swimming;soccer;
rugby_union;boules`. Confirmé en interrogeant Geoapify en direct sur une
bbox parisienne réelle (500 features) : sur 451 POI avec un tag `sport`,
plusieurs dizaines ont des valeurs composées de ce type.

Le code actuel (`frontend/lib/pois.ts`) traite `poi.sport` comme une valeur
opaque unique : `SPORT_LABELS["soccer;basketball"]` échoue et le POI tombe
entièrement dans le bucket générique « Autres sports », alors qu'il devrait
apparaître sous les chips « Foot » et « Basket ».

## Principe : un POI a un ensemble de labels, pas un label unique

Un POI tagué `sport=a;b;c` appartient à **tous** les groupes de chips
correspondant à ses segments reconnus, plus « Autres sports » si **au
moins un** segment n'est pas reconnu (décision explicite : le cas
`tennis;xyz` doit apparaître à la fois sous « Tennis » et sous « Autres
sports », pas seulement sous « Tennis »). Ce traitement rend « Autres
sports » symétrique aux vrais labels : c'est juste ce que produit le
mapping d'un segment non reconnu, agrégé comme les autres.

Segments vides issus d'un point-virgule parasite (`"tennis;"` →
`["tennis", ""]` après split) sont filtrés avant le mapping — ils ne
doivent pas générer un faux « Autres sports ». Un tag absent (`poi.sport`
null/undefined) reste équivalent à un unique segment non reconnu :
`["Autres sports"]`.

## Frontend — logique pure (`frontend/lib/pois.ts`)

Une nouvelle fonction, deux fonctions existantes ajustées. Aucun autre
fichier ne change.

- **Nouveau** `sportLabels(poi: Poi): string[]` — découpe `poi.sport` sur
  `;`, filtre les segments vides, mappe chaque segment via `SPORT_LABELS`
  (retombant sur `"Autres sports"` par segment non reconnu), déduplique
  (`Set`), retourne le tableau. Tag absent ou entièrement vide après
  filtrage → `["Autres sports"]`. Ne s'applique qu'aux POI du groupe
  `sport` (les appelants ne l'invoquent que dans ce cas — voir
  `sportLabel` ci-dessous).
- **Modifié** `sportLabel(poi: Poi): string` — signature et rôle
  inchangés (toujours une string, toujours le point d'entrée pour
  l'affichage popup). Pour les POI hors groupe `sport`, comportement
  identique (délègue à `poiLabel`). Pour les POI du groupe `sport`,
  retourne désormais `sportLabels(poi).join(", ")` au lieu du lookup
  direct. Cas simple inchangé (`"tennis"` → `"Tennis"`, comme avant) ;
  cas composé nouveau (`"soccer;basketball"` → `"Foot, Basket"`).
- **Modifié** `sportsInZone(pois: Poi[]): string[] `— agrège désormais sur
  `sportLabels(p)` (`flatMap`) au lieu du label unique par POI, pour
  qu'un POI composé contribue à chaque chip pertinente. Tri alphabétique
  inchangé, `"Autres sports"` toujours en dernier si présent.
- **Modifié** `filterBySport(pois: Poi[], selectedSports: string[]): Poi[]`
  — garde un POI du groupe `sport` si **au moins un** de ses
  `sportLabels(p)` est dans `selectedSports` (logique OR), au lieu d'une
  correspondance exacte sur le label unique. Comportement `selectedSports`
  vide inchangé (aucune restriction).

## Pourquoi aucun autre fichier ne change

`isochrone-map.tsx` (popup carte), `poi-filters.tsx` (chips) et
`isochrone-app.tsx` (état `selectedSports`) consomment `sportLabel`,
`sportsInZone` et `filterBySport` uniquement par leur nom et leur contrat
(signatures inchangées) — aucun ne dépend de la façon dont un label unique
est calculé en interne. Le popup carte affiche donc automatiquement
`"Foot, Basket"` pour un POI composé sans modification de
`isochrone-map.tsx`.

## Erreurs & cas vides

Aucun changement : ni nouvel appel réseau, ni nouvel état d'erreur.
`sportLabels` est une fonction pure, jamais susceptible d'échouer sur une
entrée malformée (segments vides filtrés, tag absent géré explicitement).

## Tests

`frontend/lib/pois.test.ts`, mêmes conventions que l'existant :

- `sportLabels` : valeur unique reconnue ; valeurs composées toutes
  reconnues (ordre des segments préservé, dédupliqué) ; valeurs composées
  mixtes reconnues/inconnues (inclut `"Autres sports"` en plus des labels
  reconnus) ; valeurs composées toutes inconnues (une seule entrée
  `"Autres sports"`, pas répétée) ; tag absent ; point-virgule parasite
  (`"tennis;"` → `["Tennis"]` seul, pas de `"Autres sports"` fantôme).
- `sportLabel` : cas simple inchangé (regression) ; cas composé
  (`"soccer;basketball"` → `"Foot, Basket"`).
- `sportsInZone` : un POI composé contribue à plusieurs chips distinctes
  dans le résultat agrégé.
- `filterBySport` : sélectionner un seul sport reconnu garde un POI
  composé qui le contient parmi d'autres ; sélectionner `"Autres sports"`
  garde un POI mixte reconnu/inconnu.
- Suites existantes (Vitest frontend, pytest backend) doivent rester
  vertes — aucune n'est censée changer, le backend n'est pas touché par ce
  fix.

## Hors scope (explicite)

- Icônes de marqueur distinctes par sport (déjà hors scope de la feature
  d'origine).
- Trim des espaces autour des segments (`"tennis; basketball"`) — non
  observé dans les données réelles testées, pas géré tant qu'un cas réel
  ne le justifie pas.
- Tout changement backend : `sport` reste transmis tel quel, brut, sans
  interprétation côté serveur (cohérent avec le design d'origine).
