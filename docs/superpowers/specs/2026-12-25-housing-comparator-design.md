# Design : comparateur de logements

Date : 2026-12-25 · Statut : approuvé

## Périmètre

Classer les logements testés pour repérer les meilleurs : par trajet total, par
écart entre les deux trajets, ou par prix.

## Interface

La liste reçoit un titre (« Vos logements (3) ») et, à partir de deux logements,
un menu « Trier par » : Ordre d'ajout, Trajet total, Écart entre
les trajets (par défaut depuis la 1.9.0), Prix. Chaque logement affiche son total et son écart sous ses
temps de trajet.

Alternative écartée : un tableau plein écran, qui cache la carte et se lit mal
sur mobile.

## Règles de tri

- Du plus petit au plus grand.
- À égalité de total, le plus petit écart passe devant, et inversement.
- En fin de liste : d'abord les logements sans la valeur triée (prix absent, ou
  trajets à recalculer), puis les logements écartés.
- L'ordre d'ajout ne déplace rien, comme avant.

Enregistrer une fiche peut déplacer le logement : la liste défile pour le garder
visible.

## Données

Tout se calcule dans le navigateur. Pas de migration. Le tri choisi n'est pas
mémorisé.

## Hors scope

Tri décroissant, filtres, tri par surface ou prix au m², comparaison côte à côte.
