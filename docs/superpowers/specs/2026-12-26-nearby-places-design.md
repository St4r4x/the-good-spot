# Design : des lieux précis, et le plus proche de chaque logement

Date : 2026-12-26 · Statut : approuvé

## Problème

Les filtres étaient trop larges : « Commerces » mélangeait marchés, épiceries et
supermarchés, « Éducation » les écoles et les crèches, et le padel n'apparaissait que
dans un sous-filtre de « Sport ». Pour comparer des logements, il fallait compter à l'œil
sur la carte.

## Types de lieux

- Enfants : école, crèche, aire de jeux. Courses : marché, épicerie, supermarché,
  boulangerie, commerce de bouche. Sport : padel, salle de sport, piscine, sport.
  Quartier : parc, restaurant et café, santé, transports, culture.
- Un lieu peut être de plusieurs types : un centre avec piscine et padel compte pour
  « Piscine », « Padel » et « Sport ». La carte ne le dessine qu'une fois.
- OpenStreetMap emploie la même étiquette pour les crèches et des écoles maternelles : le
  nom et `school:FR` les départagent.
- Exclus : les lieux d'accès privé, les jardins sans nom, les piscines dont l'accès public
  n'est pas indiqué.
- Alternative écartée : garder les filtres larges et ajouter des sous-filtres partout,
  comme pour le sport. Deux gestes au lieu d'un.

## Filtres

- « Lieux » vient en premier et ouvre la liste par thème. Suivent les six types demandés
  le plus souvent, puis ceux qui sont choisis. Sur mobile, la rangée défile : un bouton
  placé au bout ne serait pas vu.
- Un seul choix pour la carte et pour les distances. Il est mémorisé, comme avant
  (`workplaces.default_poi_groups`). Les anciens types enregistrés sont ignorés.

## Le plus proche

- Pour chaque logement et chaque type choisi : la distance à vol d'oiseau. Alternative
  écartée : le temps à pied, qui demanderait un calcul d'itinéraire par lieu.
- La distance va au centre du lieu : pour un grand parc, elle est surestimée.
- Les lieux sont cherchés dans le rectangle de la zone et 2 km autour. Au-delà, on ne sait
  pas : un lieu plus éloigné que le bord du rectangle n'est jamais présenté comme le plus
  proche. La page dit alors « à plus de N km », ou rien si le bord est à moins de 1 km.
- Rien non plus quand OpenStreetMap n'a pas répondu : la liste serait incomplète.
- Le sous-filtre par sport s'applique aussi à la distance.

## `/pois`

- Les groupes changent, la réponse garde sa forme. `education` et `commerce` répondent
  encore, pour les pages ouvertes avant la mise à jour.
- Geoapify tire ses lieux d'OpenStreetMap et s'arrête à 500 : son échec n'empêche plus de
  répondre. Il n'est pas interrogé pour le padel et les piscines, qu'il ne distingue pas.
- Pas de migration : le cache est déjà rangé par groupe.

## Hors scope

Horaires, avis et niveau des écoles. Temps à pied. Tri des logements par distance.
