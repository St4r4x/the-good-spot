# Design : fiche logement

Date : 2026-12-25 · Statut : approuvé

## Périmètre

Un logement testé n'affiche que son adresse, son statut dans la zone et ses
temps de trajet. La fiche ajoute ce qu'on note pendant une recherche : statut,
loyer ou prix, surface, lien de l'annonce et notes. Tout est facultatif.

Statuts : À contacter, Visite prévue, Visité, Dossier déposé, Écarté. Un
logement écarté reste dans la liste, en grisé.

## Interface

La fiche se déplie sous le logement, dans la liste, une seule à la fois.
L'item affiche un résumé (« 1 250 € · 48 m² · Visite prévue ») et le lien de
l'annonce. Alternative écartée : une vue dédiée dans le panneau, qui cache les
autres logements.

L'enregistrement est explicite. Un échec est signalé dans la fiche, sans
perdre la saisie. Fermer une fiche garde aussi la saisie non enregistrée.

## Données

Migration `0003` : colonnes facultatives `status`, `price`, `surface`,
`listing_url` et `notes` dans `housing_searches`, avec des contraintes, et une
règle RLS `update` limitée à ses propres lignes.

Une mise à jour refusée par RLS ne renvoie pas d'erreur : elle modifie zéro
ligne. Le frontend demande donc la ligne en retour et traite une réponse vide
comme un échec.

## Lien de l'annonce

Seuls `http` et `https` sont acceptés (contrôle dans le formulaire, à la
lecture et en base), pour qu'un lien `javascript:` ne puisse jamais être
affiché. Sans schéma, `https://` est ajouté.

## Recalcul des trajets

« Recalculer » insérait une nouvelle ligne puis supprimait l'ancienne, ce qui
effacerait la fiche. La ligne est maintenant mise à jour, `created_at` compris :
cette date est celle du dernier test, comparée à `workplaces.updated_at` pour
repérer les trajets périmés.

## Hors scope

Photos, lecture automatique de l'annonce, partage, comparateur, enregistrement
du statut « Dans la zone » après un changement de durée.
