# Design : « Mes lieux »

Date : 2026-12-26 · Statut : approuvé (maquette sur téléphone)

## Problème

Les filtres montrent le lieu le plus proche d'un type. Or on tient souvent à un lieu
précis : son club, une crèche, des proches. Et aucune base ouverte n'a tous les lieux : un
club récent peut manquer dans OpenStreetMap comme chez le ministère des Sports.

## Périmètre

La personne ajoute elle-même jusqu'à 5 lieux, avec un nom et une adresse. Chaque logement
testé donne le temps pour y aller.

## Interface

- « Lieux » s'ouvre sur « Mes lieux » : la liste, avec modifier et supprimer, et le
  formulaire. Pas de bouton de plus sur la carte.
- Sur la carte : une pastille à l'encre avec une étoile et le nom, comme les lieux de
  travail. Ni bleu ni jaune, qui désignent les personnes, ni vert, qui veut dire « ça
  convient ». Sa bulle montre l'adresse comprise, à vérifier, et les deux actions.
- Dans la liste des logements, sous les trajets : « Piscine : 12 min à pied ». La fiche
  ouverte ajoute la distance.
- Ces lieux sont toujours affichés : pas de filtre à cocher pour cinq lieux au plus.

## Temps pour y aller

- À pied jusqu'à 20 min de marche. Au-delà, le plus rapide entre la marche et les
  transports, pour arriver à 19 h un mardi ordinaire.
- Alternatives écartées : la distance à vol d'oiseau seule (2,9 km ne disent pas que le
  trajet prend 25 min), et un moyen de transport à choisir par lieu (un réglage de plus,
  pour un cas dont personne n'a encore eu besoin).
- Le logement s'affiche sans attendre ces temps. Tant qu'un temps manque, la distance à vol
  d'oiseau le remplace : « Piscine à 610 m ».
- Les temps manquants sont demandés à l'ouverture de la page, après l'ajout d'un lieu et
  après le test d'un logement. Un même calcul sert aux trois cas, et répare donc un
  échec passager à la visite suivante.

## Données (migration 0008)

- `my_places` : nom, adresse comprise, coordonnées. Chacun ne lit et n'écrit que les siens.
- `housing_searches.place_trips` : les temps, rangés par coordonnées du lieu
  (`{"48.9,2.3": {"minutes": 12, "mode": "walk"}}`, `null` sans itinéraire). Changer
  l'adresse d'un lieu périme donc ses temps sans rien effacer, changer son nom les garde.
  Alternative écartée : une table de plus, une ligne par lieu et par logement, avec des
  règles d'accès à vérifier sur les deux côtés.

## Serveur

- `GET /place?address=...` géocode. `GET /trips?homes=lat,lon;...&places=lat,lon;...` donne
  les temps de chaque logement vers chaque lieu, 20 trajets au plus par appel.
- Un trajet qu'aucun service n'a pu calculer est absent de la réponse, au lieu de la faire
  échouer. Il sera redemandé.
- Limite par compte : un appel compte pour un calcul par tranche de deux trajets, comme
  `/housing`. Transitous n'est interrogé qu'au-delà de 20 min de marche.

## Hors scope

Tri des logements par temps vers un lieu. Heure d'arrivée réglable par lieu. Lignes à
prendre vers un lieu. Partage de lieux entre comptes.
