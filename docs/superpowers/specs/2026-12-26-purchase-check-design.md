# « Est-ce un bon achat ? »

## Le besoin

La fiche d'un logement dit s'il est bien placé, pas s'il est au bon prix ni ce qu'il coûtera à
chauffer. Pour un appartement à acheter, des données publiques y répondent en partie.

## Le prix

Avec le prix et la surface saisis dans la fiche, le prix au m² est placé parmi 30 ventes
d'appartements voisines, de taille semblable, des deux dernières années : leur milieu, et la
moitié centrale.

- **Source** : les demandes de valeurs foncières géolocalisées (DGFiP, Etalab), mises à jour en
  avril et en octobre. `scripts/prices.mjs` ne garde que les ventes d'un seul appartement, avec
  ou sans cave ou parking : ni les maisons, ni le neuf sur plan, ni les lots de plusieurs
  logements.
- **Aucune vente n'est publiée.** Les conditions de ces données interdisent de permettre de
  retrouver les personnes, et de laisser les moteurs de recherche les lister. L'application
  publie, par carré de 200 m et par taille, trois prix arrondis qui résument 30 ventes.
- **Par taille**, car un petit appartement coûte plus cher au m² : cinq tailles, qui se
  recouvrent un peu pour qu'un 44 m² et un 46 m² ne soient pas comparés à des ventes très
  différentes.
- **Trop peu de ventes** à moins de 1 km : la fiche le dit et ne compare pas.
- **L'évolution en un an** est celle de la ville à partir de 500 ventes par an, sinon celle du
  département : avec moins de ventes, l'erreur dépasse 1,5 point pour une hausse d'environ 2 %.
- **Un loyer** (moins de 500 €/m²) n'est pas comparé.

### Mesures

Prix de 4 000 ventes du premier semestre 2026, comparés à celui des ventes de 2024 et 2025 :

| Méthode | Écart médian | Écart de moins de 20 % |
|---|---|---|
| 30 ventes les plus proches du logement | 11,1 % | 74 % |
| 30 ventes les plus proches du milieu du carré de 200 m | 11,1 % | 74 % |
| la même chose, carrés de 300 m | 11,3 % | 74 % |

93 % de ces ventes ont assez de voisines. 48 % sont dans la moitié centrale, comme annoncé.
Les fichiers font 80 à 130 ko par département une fois compressés, et un seul est chargé.

## L'énergie

- **Source** : les diagnostics de l'ADEME depuis juillet 2021, demandés par le navigateur à
  l'ouverture de la fiche. L'IGN donne d'abord le numéro national de l'adresse : le chercher
  trouve plus d'étiquettes que le texte de l'adresse (516 contre 499 sur 39 adresses).
- **L'étiquette du logement** est celle d'un appartement de la même adresse, à 1,5 m² près :
  trouvée pour 31 ventes sur 39. La fiche donne sa surface et son étage pour vérifier que c'est
  bien lui. S'il y en a plusieurs, elles sont toutes données.
- **Sans numéro de rue**, rien n'est demandé ni affiché.

## Écarté

- **Les ventes une par une sur la carte** : contraire aux conditions des données.
- **Une estimation du prix** : ni l'étage, ni l'état, ni la vue ne sont connus.
- **Les maisons** : les terrains sont trop différents, et l'écart n'a pas été mesuré.
- **Les risques** (inondation, sols pollués, argiles) : Géorisques était en maintenance. À
  reprendre quand il répondra.

## Limites

- Un prix de vente ne compte ni les frais de notaire ni les frais d'agence payés par l'acheteur,
  alors qu'une annonce compte souvent ces derniers.
- Les ventes ont six mois de retard au moins.
