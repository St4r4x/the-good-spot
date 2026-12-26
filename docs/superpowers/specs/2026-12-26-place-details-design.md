# Les informations pratiques des lieux

## Le besoin

La bulle d'un lieu ne donnait que son nom et son type. Pour juger un quartier, il manque
l'essentiel : cette épicerie est-elle ouverte le dimanche, le marché a lieu quels jours, à quoi
ressemble cette salle de sport ?

## Ce qui est affiché

Dans la bulle de chaque lieu, sur le modèle de celle des écoles :

- son type et son adresse ;
- ses horaires de la semaine, les jours identiques ensemble et les jours fermés en dernier :
  « Lun – sam : 8 h 30 – 21 h », « Dim : fermé » ;
- « Site web », « Appeler », et « Avis et photos », une recherche Google Maps autour du lieu.
  Sans nom (une aire de jeux, un terrain), le lien est « Voir sur Google Maps » ;
- rien de plus pour un arrêt de transport.

### Pas de « Ouvert maintenant »

On cherche un logement, pas un restaurant pour ce soir : c'est la semaine qui compte. Ce serait
aussi faux les jours fériés. Les horaires sont annoncés comme indicatifs.

## Les données

`build-places.mjs` écrit, à côté de chaque fichier de lieux, un fichier `details-<type>.json`,
par position (`"48.85,2.35"`). Il n'est chargé qu'à l'ouverture d'une bulle : moins de 110 Ko
une fois compressé, et 750 Ko pour les restaurants et cafés.

| Type | Horaires | Téléphone ou site |
|---|---|---|
| Supermarchés | 82 % | 84 % |
| Salles de sport | 39 % | 83 % |
| Marchés | 56 % | 27 % |
| Santé | 53 % | 67 % |
| Boulangeries | 52 % | 46 % |
| Épiceries | 47 % | 48 % |
| Restaurants, cafés | 42 % | 72 % |
| Commerces de bouche | 35 % | 48 % |
| Piscines | 10 % | 51 % |
| Culture | 16 % | 47 % |
| Padels | 7 % | 36 % |
| Crèches | 14 % | 37 % |
| Parcs | 5 % | 10 % |
| Terrains et salles de sport | 1 % | 6 % |
| Aires de jeux | 1 % | 1 % |

### Les horaires

Ils viennent d'OpenStreetMap, écrits « Mo-Sa 08:30-20:00; Su 09:00-13:00 ». `hours.mjs` lit la
façon courante de les écrire, soit 97 % d'entre eux. Pour les autres (saisons, lever du soleil,
phrases), rien n'est affiché plutôt qu'une approximation.

Une règle qui en suit une autre la remplace, sauf quand leurs heures ne se croisent pas. Il y a
172 cas dans la région : dans tous ceux qui ont été relus (44), l'auteur a écrit une règle pour
le midi et une pour le soir.

### Les contacts

Ceux d'OpenStreetMap d'abord, complétés par Overture Maps. Un lieu y est reconnu :

- à moins de 50 m ;
- avec le même nom, ou l'un contenu dans l'autre (« Le Lac », « Restaurant Le Lac ») ;
- classé dans la catégorie attendue. Sinon, le nom doit être exactement le même, et jamais celui
  d'un parking ou d'une gare : beaucoup portent le nom du parc ou du marché au-dessus.

Contrôle, avec le nom seul et à moins de 100 m : sur 11 049 lieux dont les deux sources donnent
le téléphone, 85 % ont le même numéro. Presque tous les écarts relus sont le même lieu avec deux
numéros ; les autres ont donné la règle des catégories.

### Quand une source ne répond pas

Comme pour les lieux : ce qui est en ligne est gardé, et l'autre source le complète.

## Écarté

- **Les avis de Google** : payants, et ses conditions interdisent de les garder.
- **Une bibliothèque pour les horaires** : elle lirait les 3 % restants, dont le résultat change
  avec la saison, donc pas avec une seule ligne par jour.
- **Un fichier par quartier** : plus léger pour les restaurants, mais des centaines de fichiers.
- **Les horaires ou contacts dans les fichiers de lieux** : tout le monde les chargerait, pour en
  lire un ou deux.

## Limites

- Les crèches, les parcs et les terrains de sport sont mal renseignés dans les deux sources.
- Un commerce qui a changé d'horaires ou de propriétaire peut garder les anciens.
- Le lien vers Google Maps ouvre une recherche : plusieurs commerces peuvent y répondre.
- Hors d'Île-de-France, la bulle ne donne que le nom, le type et le lien.
