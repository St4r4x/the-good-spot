# Trois espaces, une liste et une fiche en une page

Première étape du nouveau parcours, d'après la maquette validée. Les suivantes : les aides une
question à la fois, l'ajout par le lien d'une annonce, puis la première connexion et l'accueil.

## Le besoin

Avec les écoles, les prix et les aides, tout s'est ajouté au même endroit :

- sur un téléphone, ouvrir un logement demandait de déplier « 3 logements », puis le logement, dans
  une feuille de 62 % de l'écran dont le haut était toujours pris par la légende et le test ;
- une fiche ouverte faisait 1 478 px de haut, avec le prix et la surface demandés tout en bas alors
  que le bloc du prix, plus haut, en a besoin ;
- les aides étaient au bout d'un bloc, « Mes lieux » dans les filtres de la carte, et rien ne
  rassemblait ce qui concerne les deux personnes.

## Trois espaces

| Espace | Téléphone | Ordinateur |
|---|---|---|
| Carte | plein écran, avec l'adresse à tester, les filtres et le logement choisi | toujours visible |
| Logements | la liste, puis la fiche, puis un sujet | un onglet du panneau ; la fiche à côté |
| Notre projet | trajets, aides, lieux, ce qui compte autour, déconnexion | un onglet du panneau |

- **Une barre en bas sur téléphone**, toujours là ; deux onglets en haut du panneau sur ordinateur.
- **La fiche est à côté de la liste à partir de 1280 px.** En dessous, elle la remplace.
- **L'adresse de la page dit où l'on est** (`#logements/<id>/prix`) : le bouton Retour du téléphone
  remonte d'un écran au lieu de quitter l'application, et recharger rouvre le même écran. Un
  logement supprimé ou inconnu renvoie à la liste.
- **Un retour à l'écran ne remet pas la liste au début** : elle reste en place sous la fiche.

## La carte

- Toucher un logement le choisit : ses trajets se dessinent, et une carte en bas donne l'adresse, le
  prix, les trajets et « Ouvrir la fiche ». Elle remplace la bulle. Sur ordinateur, la fiche s'ouvre.
- Les états de la zone (calcul, zones qui ne se touchent pas, zone estimée, échec) prennent cette
  même place.

### Ce qu'elle montre

Relue en même temps : les groupes de lieux, de gros ronds noirs avec
un nombre (« 1506 »), cachaient la zone sans rien dire d'utile.

- **Plus de groupes ni de nombres.** Un lieu a son icône quand il y a la place, sinon un petit
  point, que l'on peut toucher aussi. Les types rares passent en premier : un padel se voit de loin,
  les écoles deviennent des points. Au plus près, tous ont leur icône, côte à côte à la même
  adresse. Ce calcul ne dépend pas de ce qui est à l'écran : rien ne saute quand on se déplace.
- **Un voile sur ce qui est hors de la zone commune.** C'est elle que l'on voit en premier. Son vert
  s'éclaircit en zoomant, pour laisser lire les rues.
- **Les lignes gardent leurs couleurs officielles**, plus légères de loin. Les petites gares
  n'apparaissent que de plus près.
- **Les filtres choisis sont entourés d'encre** au lieu d'être noirs, et ceux déjà choisis en
  arrivant sont en premier. Sur ordinateur, ils tiennent sur une ligne ; « Lieux » donne le reste.

## La liste

Une ligne par logement, à toucher en entier : adresse et prix, ville, surface et statut, trajets,
puis l'écart de prix et le prêt à taux zéro. Les prix sont alignés à droite, pour les comparer. Le détail des itinéraires et les lieux sont dans la fiche.

## La fiche

L'adresse, le prix, le statut et les trajets, puis une ligne par sujet avec sa réponse. Toucher une
ligne ouvre le détail.

| Sujet | Réponse sur la ligne | Absent |
|---|---|---|
| Trajets | les moyens de transport de chacun | jamais |
| Prix et énergie | l'écart avec les ventes voisines | jamais |
| Aides | les montants | loyer, ou hors d'Île-de-France |
| Écoles | la distance de chacune | hors d'Île-de-France |
| Autour | le plus proche de chaque type choisi | jamais |
| Nos lieux | le temps pour y aller | jamais |
| Annonce et notes | le début des notes | jamais |

- **Le prix est demandé en premier.** Tant que ni le prix ni la surface ne sont connus, la fiche
  s'ouvre sur ces deux champs et « Ancien ou neuf ».
- **Le statut se change d'un geste**, sans bouton « Enregistrer ».
- **Ce qui compte se choisit sur place** : les types de lieux dans « Autour », ses propres lieux dans
  « Nos lieux ». C'est la même chose que dans « Notre projet ».
- **Supprimer un logement est dans « Annonce et notes »**, loin de ce que l'on touche souvent.
- **Une saisie non enregistrée est gardée** quand on quitte le sujet, et la ligne le dit.

## Notre projet

« Nos trajets » ouvre le formulaire de la recherche. « Nos aides à l'achat » donne les réponses
déjà enregistrées, ou invite à répondre. « Nos lieux » et « Ce qui compte autour » étaient dans les
filtres de la carte. « Acheter ou louer » viendra avec la première connexion : il faut l'enregistrer
dans la base.

## Un logement non enregistré n'est plus affiché

Il restait dans la liste jusqu'au rechargement, sans fiche. Le test dit maintenant qu'il n'a pas été
enregistré et garde l'adresse, pour réessayer.

## Limites

- La liste charge les prix des départements où sont les logements (80 à 130 ko chacun une fois
  compressés), seulement quand elle s'affiche.
- Les trajets dessinés ne se voient qu'en revenant à la carte sur un téléphone.
