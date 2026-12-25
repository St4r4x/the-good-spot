# Design : réglages de trajet propres à chaque lieu de travail

Date : 2026-12-25 · Statut : approuvé

## Périmètre

Aujourd'hui, la durée max et les moyens de transport sont communs aux deux
lieux. Un couple où l'un va au travail à vélo en 20 min et l'autre en
transports en 45 min ne peut pas décrire sa situation. Chaque lieu peut
désormais avoir ses propres moyens de transport et sa propre durée.

## Formulaire

`WorkplaceForm` (carte et onboarding) garde ses réglages communs par défaut.
Une case « Réglages différents pour chacun » affiche un groupe « Trajet vers
le lieu 1 » et un groupe « Trajet vers le lieu 2 », ce dernier prérempli avec
les réglages communs. Décocher la case revient aux réglages du lieu 1 pour
les deux.

Alternative écartée : un bloc complet toujours visible par lieu. Plus direct,
mais nettement plus long dans le panneau mobile (70 % de la hauteur).

## Données

Migration `0002` : deux colonnes facultatives dans `workplaces`, `minutes2`
et `modes2`. `NULL` signifie « comme le lieu 1 », donc les lignes existantes
et la version précédente du frontend continuent de fonctionner.

La migration utilise `alter table if exists` : `docker-compose.yml` exécute
tout le dossier dans le Postgres local, où `workplaces` n'existe pas.

## Backend

`/housing` accepte `modes1` et `modes2` (listes séparées par des virgules) et
renvoie le meilleur temps vers chaque lieu, dans la même forme de réponse.
`mode` reste accepté et s'applique aux deux lieux.

Sans ce changement, le frontend devrait appeler `/housing` pour chaque
transport de l'un ou de l'autre, vers les deux lieux : des trajets inutiles,
et surtout un test en échec si un transport ne concernant qu'une personne n'a
pas d'itinéraire vers le lieu de l'autre.

Un transport sans itinéraire est ignoré si un autre en a un. S'il n'y en a
aucun, la réponse est une 404 qui nomme le lieu concerné.

`/zone` ne change pas : il traite déjà un lieu, une durée et un transport.

## Trajets périmés

Changer un transport d'un seul lieu marque les logements déjà testés comme à
recalculer. Changer une durée ne le fait pas. Séparer les réglages sans rien
changer d'autre non plus.

## Hors scope

Heure de départ, plus de deux lieux, prénoms à la place de « Lieu 1 / Lieu 2 ».
