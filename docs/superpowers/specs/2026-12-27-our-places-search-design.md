# Nos lieux : chercher au lieu de taper

## Le besoin

« Nos lieux » demandait un nom, puis une adresse complète, dans deux champs vides. Personne ne connaît
par cœur le numéro de son club ou de sa crèche. Les adresses de travail et les annonces avaient déjà
des propositions, pas ces lieux.

## Un champ qui cherche, un nom qui se remplit

- **« Lieu ou adresse » vient en premier.** On y tape un nom, un type (« piscine »), un type et une ville
  (« tennis montrouge »), ou une adresse.
- **La liste** est celle des adresses de travail : même place, mêmes gestes, même clavier. Chaque ligne
  donne le nom, puis le type et l'adresse, pour reconnaître le bon.
- **Choisir remplit l'adresse et le nom.** Le nom se change ; un nom déjà tapé n'est jamais remplacé. Une
  simple adresse n'a pas de nom : le curseur va dans ce champ.
- **Rien n'oblige à choisir.** Une adresse complète tapée à la main reste acceptée.

## D'où viennent les propositions

| Source | Pour |
|---|---|
| Lieux publiés avec le site | padels, salles de sport, piscines, clubs, crèches, écoles, parcs, culture, santé, marchés, supermarchés d'Île-de-France |
| Lignes publiées avec le site | métros, RER, trains et trams |
| Service d'adresses de l'IGN | adresses, rues, villes, et les lieux d'ailleurs |

- **Les plus proches de la zone d'abord**, ou de Paris tant qu'il n'y a pas de zone. Avec une ville, les plus
  proches de son centre, à moins de 4 km (7 km pour Paris entier).
- Les lieux publiés n'ont pas de ville : l'adresse numérotée la plus proche la donne. Quand la rue du lieu est
  connue, elle remplace celle de cette adresse.
- Plusieurs terrains d'un même club ne font qu'une ligne. « Terrain n° 3 », sans club, n'est pas proposé.
- « 4 padel » trouve « 4PADEL », et « basicfit » trouve « Basic-Fit ».
- Pour une adresse (« 5 rue… ») ou une station (« gare de… »), elles passent devant.
- Si une source ne répond pas, l'autre suffit. Si aucune ne répond, le champ le dit et l'adresse se tape.
- « Rien de ce nom » attend la fin de la recherche. Entrée aussi : le formulaire ne part pas sans la réponse.

## Ce qui est enregistré

La position du lieu choisi, telle quelle : le serveur n'a plus à retrouver l'adresse, et les trajets partent
du bon endroit. Aucune colonne ni fonction ne change.
