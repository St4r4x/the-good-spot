# Des gestes pour la liste et la carte

D'après la maquette à essayer au doigt, validée.

## Le besoin

Changer le statut d'un logement, l'écarter, l'ouvrir sur la carte ou le supprimer demande d'entrer dans
sa fiche. Sur la carte, passer d'un logement à l'autre demande de viser un repère, et tester un endroit
que l'on voit demande d'en connaître l'adresse.

## Six gestes

| Où | Geste | Effet |
|---|---|---|
| Liste | Glisser vers la droite | Étape suivante : à contacter, visite prévue, visité, dossier déposé. Un logement écarté est repris. |
| Liste | Glisser vers la gauche | Écarté : il part en bas de la liste. |
| Liste | Appui long, ou clic droit | Un panneau : les deux trajets, le statut, la carte, l'annonce, le partage, la suppression. |
| Carte | Appui long, ou clic droit | L'adresse la plus proche, pour qui c'est assez près, et « Tester ici ». |
| Carte | Glisser les cartes du bas | Le logement suivant, dans l'ordre de la liste. La carte suit. |
| Carte | Tirer une carte vers le haut | Sa fiche. On la tire vers le bas pour la fermer. |

## Règles

- **Un geste n'est jamais le seul chemin.** Tout ce qu'il fait a un bouton dans la fiche ou sur la carte.
  « Partager » y est ajouté.
- **Glisser s'annule** : un message propose « Annuler » pendant cinq secondes.
- **Rien ne se supprime en glissant.** La suppression demande toujours.
- **Un seul seuil** pour glisser : avant, rien ne se passe. Le fond change quand on y est, et le
  téléphone vibre (Android seulement).
- **Montré une fois** : la première fois, un logement de la liste bouge seul et laisse voir ses deux côtés.
- Les animations disparaissent quand le téléphone demande de les réduire.

## Comment

- `lib/use-touch.ts` suit un doigt dans une direction et laisse l'autre au défilement. Il sert à la
  liste, aux cartes et à la fiche. Il écoute `touchmove` sans `passive`, seule façon de reprendre un
  défilement au navigateur sur iPhone comme sur Android.
- L'appui long vient du minuteur du site (iPhone n'en signale pas) ou de `contextmenu` (Android, clic
  droit), le premier des deux. Sur la carte, `components/map/use-map-hold.ts` fait de même, dessine l'anneau et
  ignore le toucher qui suit quand le doigt se lève.
- Le panneau est le `Drawer` de Base UI, déjà installé : il se tire vers le bas, se ferme avec Échap et
  avec le bouton Retour d'Android.
- Les cartes défilent avec `scroll-snap`, sans code pour le mouvement.
- L'adresse d'un point vient du géocodeur inverse de l'IGN, déjà utilisé pour les annonces.
- Le statut s'affiche tout de suite et revient en arrière s'il n'a pas pu être enregistré. Aucun
  changement dans la base.

## Limites

- Le contour de la zone est juste à quelques minutes près : « Assez près pour Léa » au bord de la zone
  peut devenir « 1 min de trop » une fois testé.
- « Reprendre » remet un logement sans statut : l'étape où il était quand il a été écarté n'est pas gardée.

## Écarté

- **Changer d'onglet en glissant** : cela se confond avec les gestes de la liste et de la carte.
- **Supprimer en glissant** : trop facile à faire sans le vouloir.
- **Glisser à la souris** : le clic droit donne les mêmes actions.
