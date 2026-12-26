# Le neuf, et « Nos aides à l'achat »

## Le besoin

- Un appartement neuf était comparé à l'ancien : il paraissait toujours trop cher.
- Le budget dépend des aides, et presque toutes dépendent du logement : neuf ou ancien, sa ville,
  son prix. Un questionnaire pris à part ne peut donc pas y répondre une fois pour toutes.

## Le neuf

Un choix « Ancien » ou « Neuf » en haut de « Est-ce un bon achat ? », enregistré avec le logement.
Les annonces ne le disent pas toujours, et le site ne le devine pas.

- **Le neuf est comparé aux ventes « en l'état futur d'achèvement »** des mêmes données que
  l'ancien, puis une phrase donne le prix de l'ancien à côté.
- **30 ventes, à moins de 3 km**, par carré de 400 m : il s'en vend beaucoup moins, et par
  immeubles entiers.
- **Pas d'évolution en un an** : elle suivrait surtout les immeubles mis en vente.
- **L'énergie** n'est connue qu'à la livraison. 99,6 % des 285 000 appartements neufs
  d'Île-de-France connus de l'ADEME sont classés A, B ou C.

### Mesures

Prix de ventes neuves, comparés aux ventes des autres immeubles :

| Méthode | Écart médian | Écart de moins de 20 % | Ventes couvertes |
|---|---|---|---|
| 30 ventes de l'ancien (avant) | 25 % | 37 % | 100 % |
| 30 ventes neuves à moins de 3 km | 9 % | 81 % | 75 % |
| la même chose, carrés de 400 m | 9 % | 83 % | 75 % |
| 30 ventes neuves à moins de 2 km, carrés de 400 m | 8 % | 85 % | 60 % |

La première ligne porte sur 1 200 ventes, les autres sur 700 ventes depuis juillet 2025. Les
fichiers font 7 à 32 ko par département une fois compressés.

## Les aides

- **Des questions posées une seule fois**, dans la fiche : combien de personnes, depuis quand
  elles ne sont plus propriétaires, leurs revenus fiscaux de référence, une entreprise privée de
  10 salariés, un logement social. Les exceptions (usufruit, invalidité, catastrophe) ne sont
  demandées qu'à ceux qui ont été propriétaires depuis moins de 2 ans.
- **La question porte sur la fin, pas sur l'achat.** « J'ai acheté en 2019 » ne dit pas si l'on a
  droit au prêt à taux zéro : on y a droit si l'on a vendu ou quitté ce logement depuis 2 ans, ou
  s'il a toujours été loué à d'autres. L'aide est donc placée avant les réponses.
- **Elle porte sur ceux qui empruntent**, pas sur tous ceux qui habiteront le logement : dans un
  couple où un seul remplit la condition, cette personne peut avoir le prêt à taux zéro en
  empruntant seule. La fiche le dit quand c'est la seule chose qui manque. Les revenus et le
  nombre de personnes restent ceux de tous les occupants.
- **L'année des revenus est calculée** : l'avant-dernière avant le prêt, supposé demandé dans les
  trois mois.
- **Un montant n'est donné que s'il se calcule** : sans le prix, c'est « jusqu'à ».
- **Chaque refus a sa raison**, avec le plafond ou la distance qui manque.
- **La date des règles est affichée**, avec un lien vers un conseiller gratuit. La banque et le
  notaire décident, pas ce calcul.

| Aide | Ce qui décide |
|---|---|
| Prêt à taux zéro | pas propriétaire depuis 2 ans, revenus, prix, zone, neuf (ou travaux en B2 et C) |
| Prêt Action Logement | entreprise privée, pas propriétaire depuis 10 ans, revenus, neuf |
| Transfert d'un ancien prêt à taux zéro | encore propriétaire |
| Prêt d'accession sociale | revenus |
| Frais de notaire réduits | ancien, pas propriétaire depuis 2 ans |
| TVA à 5,5 % | neuf, revenus, moins de 300 m d'un quartier prioritaire (500 m pour certains) |
| Bail réel solidaire | revenus |
| Épargne salariale | en avoir |

### Les réponses

Dans le compte, à la demande de la personne, pour les retrouver sur tous ses appareils : une
ligne par compte dans `buyer_answers`, lisible par elle seule. Elles ne sont envoyées nulle part
ailleurs : le calcul est fait dans le navigateur. « Effacer nos réponses » supprime la ligne, comme
la suppression du compte.

## Écarté

- **Une étape séparée du logement** : la plupart des réponses changent d'un logement à l'autre.
- **Les prix plafonds** de la TVA réduite et du bail réel solidaire : ils portent sur le prix hors
  taxe et une surface que l'annonce ne donne pas.
- **Les zones ANRU** : aucune donnée ouverte trouvée. La fiche dit de demander au promoteur.
- **Les aides des villes et des départements** : elles changent souvent et n'ont pas de liste
  commune. Le conseiller les connaît.
- **La capacité d'emprunt** : un autre sujet, que les banques calculent mieux.

## Limites

- Le budget 2027, voté mais pas encore en vigueur, changera le prêt à taux zéro. La fiche le dit.
- La hausse des frais de notaire dépend du département : la fiche donne le montant le plus élevé
  que l'on évite.
- Quatre quartiers prioritaires sur 298 n'ont pas encore de contour : un cercle de 300 m le
  remplace.
- Une commune sur 1 138 n'est pas reconnue, son nom n'étant pas le même partout : la ligne
  « Aides » n'y est pas affichée.
