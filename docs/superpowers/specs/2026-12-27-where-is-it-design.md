# Où est ce logement ?

D'après la maquette à essayer au doigt, validée.

## Le besoin

Beaucoup d'annonces ne donnent que la ville. L'application demandait alors une adresse que l'annonce
cache exprès : sans elle, on était bloqué. Le champ ne proposait rien, ignorait la ville pourtant
connue, et une « adresse proche » était ensuite traitée comme l'adresse exacte.

## Un écran

« Où est ce logement ? » s'ouvre quand le lien ne suffit pas, à la place du champ d'adresse. « Préciser »,
dans la fiche, ouvre le même.

- **Chercher** une rue, un métro, une école : dans la ville de l'annonce d'abord, ailleurs si rien n'y
  porte ce nom. Champ vide, la liste propose les stations de la ville, et « Toute la ville » pour revenir
  en arrière. Une autre ville est proposée dès que son nom est complet.
- **Montrer** : l'épingle reste au milieu, la carte glisse dessous. L'adresse la plus proche s'écrit
  quand elle s'arrête.
- **En bas** : l'adresse, sa précision, pour qui c'est assez près, et un seul bouton.

## La précision suit la façon de répondre

| Réponse | Précision | Ce qui attend |
|---|---|---|
| Adresse avec son numéro, choisie dans la liste | exacte | rien |
| Carte déplacée à la main | le cercle, de 30 à 500 m selon le zoom | les étiquettes énergie |
| École | 100 m | idem |
| Rue sans numéro, marché, mairie, église… | 200 m | idem |
| Station, gare | 300 m | idem |
| Quartier, lieu-dit | 500 m | idem |
| « Je n'en sais pas plus » | la ville seulement | le prix des voisins, les écoles, les lieux autour |

- **La ville seulement :** les trajets partent du centre et sont dits « environ ». La fiche ne donne pas
  de mètres : « Seule la ville est connue ». Dans la base, c'est `location_meters` au-dessus de 500
  (1000, le plus que la colonne accepte) : aucune migration.
- **Un numéro absent de la Base adresse nationale** mène à sa rue, jamais à une adresse dite exacte.
- **Une autre ville que celle de l'annonce** est signalée, pas refusée.
- L'adresse retenue est retrouvée par le serveur. S'il la place ailleurs, le logement n'est pas ajouté.

## Comment

- `lib/town.ts` : la ville (géocodeur de l'IGN) et son contour (ADMIN EXPRESS, WFS de la Géoplateforme).
- `lib/place-search.ts` : deux recherches à l'IGN, adresses et lieux. Donner aussi le centre de la
  ville est nécessaire : avec le code de la ville seul, des écoles manquent. Les lieux dont aucun mot ne
  correspond sont retirés.
- `lib/home-place.ts` : l'adresse la plus proche d'un point, partagée avec la lecture des annonces.
- `components/place-picker.tsx` et `components/map/place-map.tsx` : l'écran et sa carte.
- `#tester/adresse` et `#logements/<id>/adresse` : le bouton Retour remonte d'un écran. Sans annonce en
  mémoire (page rechargée), le premier ramène au formulaire.

## Autres sites

Leurs annonces ne se lisent pas d'ici. Le même écran s'ouvre sur la zone commune, et la recherche couvre
toutes les villes, celles d'Île-de-France d'abord. En choisir une revient à « la ville seulement ».

## Écarté

- **Demander un niveau de précision** : le zoom et le choix dans la liste le disent déjà.
- **« C'est l'adresse exacte » après avoir déplacé la carte** : l'adresse tapée avec son numéro le fait,
  sans se tromper d'immeuble.
- **Le grand plan de l'ordinateur** pour choisir : l'écran garde sa petite carte dans le panneau, la même
  que sur un téléphone.
