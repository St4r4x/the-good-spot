# Les lieux d'Île-de-France, publiés avec le site

## Le problème

`overpass-api.de` répond 406 à toutes nos demandes depuis Supabase, dès la première, alors
qu'elles suivent ses règles. Ce serveur public est saturé, et bloque ce qui n'est pas de la
cartographie. D'autres applications sur Supabase décrivent le même refus :
<https://github.com/drolbr/Overpass-API/issues/791>. Il y est demandé de ne pas contourner
un blocage, et de partir d'un extrait des données.

Sans lui, il ne reste que Geoapify : 500 lieux au plus par recherche, ni padel ni piscine, et
donc aucune distance fiable.

## La solution

`frontend/scripts/build-places.mjs` télécharge l'extrait d'Île-de-France de Geofabrik, n'en
garde que les types de lieux du site, et écrit un petit fichier par type dans
`frontend/public/places/`. Ils sont publiés avec le site. Le navigateur charge celui du
filtre choisi, une fois, et cherche dedans.

- **Quand** : à chaque publication, et les 2 et 16 de chaque mois (`web.yml`). Geofabrik
  refuse parfois la connexion, en une seconde : 2 fois sur 3 lors de la première mise en
  ligne. La seconde date rattrape la première.
- **Si l'extrait manque**, ou si un type est vide : les fichiers déjà en ligne sont gardés,
  avec un avertissement dans la tâche. S'il n'y en a pas, rien n'est publié.
- **Rien dans le dépôt** : les fichiers changent tous les mois.

Pas de base de données, de clé, ni de limite par personne : ce sont des données publiques.

### Les fichiers

- `index.json` : la date des données, et le contour de la région couverte (celui que
  Geofabrik a utilisé pour découper l'extrait).
- `<type>.json` : `[lat, lon, nom, sport]` pour chaque lieu. Un bâtiment ou un parc est
  réduit au centre du rectangle qui l'entoure, comme avant.

Un lieu de plusieurs types est dans plusieurs fichiers, au même point : il n'est dessiné
qu'une fois.

### Où chercher

| Zone commune | Source |
|---|---|
| entièrement dans la région | les fichiers |
| entièrement en dehors | `/pois`, donc Geoapify |
| à cheval | les fichiers, et un avertissement : ce qui dépasse n'a pas de lieux |

À cheval, interroger aussi Geoapify coûtait une recherche par filtre pour une liste qui
restait incomplète (500 résultats au plus) : une zone de 60 min autour de Paris dépasse
toujours un peu.

`/pois` ne demande plus rien à Overpass. Sa réponse est complète (`partial: false`) quand
Geoapify n'a pas atteint ses 500 résultats et sait reconnaître les types demandés. Sinon, le
site le dit, n'affiche pas de distance, et ne repose pas la question à chaque clic : la
réponse serait la même.

### La distance au plus proche

Elle est donnée quand aucun lieu inconnu ne peut être plus près : la distance au contour des
données (la région, ou le rectangle demandé à Geoapify) est la limite. Un logement au milieu
de la région a donc toujours une réponse, même loin de la zone commune. Près de la limite de
la région, le site se tait plutôt que de se tromper.

### Ce qui compte comme…

Les contributeurs décrivent un même lieu de plusieurs façons. En comparant avec les bases de
l'IGN :

- **padel** : `sport=padel`, mais aussi `sport=paddle_tennis` (un autre sport, qui n'est pas
  joué ici) et les lieux de sport qui ont « padel » dans leur nom ;
- **piscine** : un lieu où l'on nage (`sport=swimming`, `leisure=water_park`), un centre
  sportif nommé « Piscine… », et un bassin seulement s'il est indiqué comme public ;
- **épicerie** : pas la boutique d'une station-service.

### Beaucoup de lieux

Une zone de 60 min contient plus de 20 000 restaurants, et autant d'arrêts. La zone est faite
de centaines d'îlots : seuls ceux qui entourent un lieu sont examinés. Les repères sont posés
par paquets de 1 000, et la page répond entre deux.

## Ce qu'Overture Maps ajoute

Des clubs récents manquent dans OpenStreetMap, à l'IGN et chez le ministère des Sports, alors
qu'ils ont une page Facebook. [Overture Maps](https://overturemaps.org) publie chaque mois ces
fiches d'établissements : c'est gratuit, sans clé, et chaque fiche a une note de confiance.
`frontend/scripts/overture.mjs` n'en lit que l'Île-de-France, en une dizaine de secondes.

Mesuré sur les 794 000 fiches de la région :

- **Trois types seulement** : padel (+21), salle de sport (+270) et piscine (+24). Les crèches
  contiennent des mairies et des écoles, les marchés des paniers de producteurs.
- **Confiance d'au moins 0,8** : 87 % de ces piscines sont aussi dans OpenStreetMap, contre
  46 % de celles qui ont une note plus basse.
- **Le nom compte autant que la catégorie** : « Pompes Funèbres Alain Padel » n'est pas un club,
  et beaucoup de « gym » sont des gymnases ou des clubs de gymnastique. Un nom ambigu est
  refusé.
- **Pas de doublons** : un lieu du même type à moins de 200 m est le même, ou à moins de 1 km si
  un nom contient l'autre, car les adresses sont approximatives. OpenStreetMap a la priorité.
  Deux salles de sport voisines peuvent donc n'en faire qu'une.
- **Sans les fiches de Foursquare**, dont la licence (Apache 2.0) demande de joindre des
  mentions. Elles n'auraient ajouté qu'un club de padel, et aucune n'atteint 0,8.

Une des deux sources manque : les fichiers en ligne servent de base, et l'autre complète quand
c'est possible. Relancer l'ajout sur des fichiers qui l'ont déjà reçu n'ajoute rien.

Écarté : Google Maps, dont les conditions interdisent de montrer les lieux sur cette carte.

## Limites

- Un nouveau lieu met jusqu'à un mois à apparaître. La liste des filtres donne la date.
- GitHub suspend les tâches mensuelles d'un dépôt public resté 60 jours sans activité. Les
  lieux restent alors ceux de la dernière publication.
- Une fiche d'Overture peut être périmée (club fermé) ou placée à une adresse imprécise.
- Des lieux manquent dans OpenStreetMap : par exemple 7 des 13 terrains de padel et 19 des
  157 piscines que connaît l'IGN (dont des spas et des hôtels). L'inverse est vrai aussi.
- Les rares lieux décrits par une relation `type=site`, sans contour, sont perdus.
- Un seul extrait : ajouter une région, c'est en télécharger un autre et étendre le contour.
