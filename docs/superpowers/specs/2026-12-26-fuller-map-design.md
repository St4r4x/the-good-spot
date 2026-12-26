# Design : une carte moins vide

Date : 2026-12-26 · Statut : approuvé

## Problème

À l'arrivée sur `/app`, la carte ne montre que les deux zones et les logements :
aucun lieu n'apparaît tant qu'un filtre n'est pas touché. Quand un filtre l'est,
la recherche porte sur les huit types de lieux à la fois : le plafond de
500 résultats de Geoapify se partage entre tous, et la requête OpenStreetMap,
très lourde, échoue sans que rien ne le dise.

## Lignes et gares d'Île-de-France

- Métro, RER, train, tram et câble : traits fins aux **couleurs officielles**,
  au-dessus des zones, dès l'ouverture. Alternative écartée : des lignes grises,
  plus discrètes mais illisibles dans Paris.
- Gares : points blancs cerclés d'encre, **dans la zone commune seulement**. Un
  appui donne le nom de la gare la plus proche du doigt et ses lignes, par mode
  (« Métro 3 12 13 »). Avant le zoom 12, seules les grandes correspondances.
- Le nom des gares apparaît en zoomant (grandes correspondances au zoom 13,
  toutes au zoom 14). Un nom qui en recouvrirait un autre n'est pas affiché.
- Les zones s'éclaircissent pour laisser voir les rues. Le bleu et le jaune
  restent des aplats réservés aux deux personnes ; les lignes, des traits.

Source : Île-de-France Mobilités, Licence Ouverte 2.0, mention sur la carte. Sur
mobile, le panneau cachait la mention des sources : elle passe au-dessus.
Le fichier `frontend/public/transit-idf.json` est généré par
`frontend/scripts/build-transit.mjs` et versionné : aucun appel d'API, aucune
clé, aucun quota. Les lignes changent une ou deux fois par an.

Les bus et les TER ne sont pas dessinés.

## Commerces et parcs en zoomant

- Sans filtre choisi : rien de plus dans la vue d'ensemble ; commerces et parcs
  apparaissent à partir du zoom 15. Alternative écartée : dès l'arrivée, où de
  gros compteurs cachent les lignes.
- Un filtre choisi s'affiche à toutes les échelles et remplace ce choix par
  défaut.
- Les lieux d'un type ne sont demandés qu'une fois par zone. Rien n'est demandé
  avant le premier zoom ou le premier filtre.

## `/pois`

- Ne cherche que les types demandés : les 500 résultats de Geoapify leur
  reviennent, et la requête OpenStreetMap s'allège. OpenStreetMap n'a pas de
  plafond.
- Grands parcs : les relations OpenStreetMap sont incluses.
- Réponse : `partial: true` quand OpenStreetMap n'a pas répondu. La page dit que
  la liste est incomplète, et redemande au prochain essai.
- Les doublons sont cherchés parmi les lieux voisins, pas dans toute la liste.
- Cache : une ligne par tuile **et par type** (migration `0005_poi_cache.sql`,
  qui remplace `poi_cache_tiles`). Sans cette migration, `/pois` fonctionne sans
  cache.

## Hors scope

Prix, DPE, risques, photos de rue (lot 2). Horaires et temps par ligne. Bouton
pour masquer les lignes.
