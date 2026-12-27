# L'accueil et la première connexion

Quatrième et dernière étape du nouveau parcours, d'après la maquette validée.

## Le besoin

L'accueil montrait la zone et les trajets, mais ni les prix, ni les aides, ni les écoles : la moitié de
ce que fait le site. La première connexion ne demandait pas si l'on achète ou si l'on loue, alors que
la moitié des écrans ne sert qu'aux uns ou aux autres.

## L'accueil

1. La carte d'abord sur téléphone, puis la promesse et le bouton.
2. « Bleu et jaune font vert », en trois lignes.
3. **« Collez une annonce. Voici ce qu'elle ne dit pas. »** : une fiche d'exemple, avec les chiffres que
   le site donne vraiment pour ce lieu, ce prix et ces revenus.
4. Les trajets comparés de plusieurs logements.
5. **« Bon à savoir »** : où ça marche, quelles annonces, ce que deviennent les revenus, les sources.

Le bouton du bandeau vert devient blanc : le jaune désigne toujours la deuxième personne.

## Le compte

Il vient avant les questions : le lien de confirmation s'ouvre dans un autre onglet, où des réponses
déjà données seraient perdues. Après une inscription par email, un écran dit quoi ouvrir, et permet de
renvoyer l'email ou de changer d'adresse.

## Quatre questions

| Question | Enregistré |
|---|---|
| Que cherchez-vous ? Acheter, louer, nous hésitons | `workplaces.goal` (migration 0012) |
| Où travaillez-vous, tous les deux ? | prénoms et adresses |
| Combien de temps, et comment ? | durée, moyens de transport, heure d'arrivée |
| Qu'est-ce qui compte autour de chez vous ? | types de lieux affichés au départ |

- Le bouton Retour du téléphone revient à la question d'avant. Les réponses attendent dans l'onglet
  (`sessionStorage`) : un téléphone ferme souvent une page quand on va chercher une adresse ailleurs.
- Tout s'enregistre à la fin. Un compte déjà réglé qui revient ici est renvoyé à sa carte.
- **La zone se calcule pendant la quatrième question** et sert telle quelle à l'arrivée sur la carte.

### Les adresses proposées

- Le géocodeur de l'IGN, déjà utilisé, répond pendant la frappe, depuis le navigateur. Il classe d'abord
  ce qui est près de Paris.
- Il ne connaît pas tous les numéros : celui qui a été tapé est remis devant la rue proposée.
- **Rien n'est imposé** : une adresse avec son code postal est acceptée telle quelle. Sans code postal,
  il faut choisir dans la liste, sauf si le service ne propose rien ou ne répond pas.
- Les mêmes propositions aident dans « Nos trajets ».
- Sur ordinateur, les lieux choisis s'affichent sur une carte à côté des questions.

## Acheter ou louer

Le choix se change en haut de « Notre projet » : Acheter, Louer, Les deux. Les comptes d'avant restent
sur « Les deux », où tout s'affiche comme jusqu'ici.

| | Acheter | Louer |
|---|---|---|
| Champ du prix | Prix (€) | Loyer par mois (€) |
| Ancien ou neuf | demandé | sans objet |
| Ligne « Prix » | comparé aux ventes voisines | « Loyer », au m² par mois, avec l'étiquette énergie la plus courante à cette adresse |
| Aides à l'achat | invitation, ligne, page | rien, et les réponses déjà données sont gardées |

## Écarté

- **Comparer le loyer à ceux du quartier** : utile, mais ce sont d'autres données. À part.
- **Un endroit où vous allez souvent**, dans la quatrième question : il lui faut un nom et une adresse,
  ce que « Nos lieux » demande déjà.
- **Obliger à choisir une adresse proposée** : celles qui manquent à la liste seraient refusées.
