# Les écoles : leur fiche, et celles du secteur d'un logement

## Le besoin

Sur la carte, une école n'était qu'un nom. Deux questions restaient sans réponse : que
sait-on de cette école, et dans laquelle iraient les enfants si l'on habitait à cette
adresse ?

## Ce qui est affiché

- **La bulle d'une école** : son type et son adresse, le nombre d'élèves par classe comparé à
  la moyenne du département, les résultats aux examens, le milieu social, la cantine et
  l'éducation prioritaire, puis « Site web », « Appeler » et « Avis et photos ».
- **Dans la fiche ouverte d'un logement**, « Écoles de secteur » : la maternelle,
  l'élémentaire et le collège publics, avec la distance à vol d'oiseau. Un nom montre l'école
  sur la carte.

### Pas de note de qualité

Il n'existe aucune mesure officielle de la qualité d'une maternelle ou d'une élémentaire. Le
site n'en invente pas :

- les **résultats** d'un collège ou d'un lycée sont donnés avec l'écart au résultat attendu
  pour ses élèves, calculé par le ministère. Un taux seul mesure surtout le milieu social ;
- l'**indice de position sociale** (IPS) est affiché avec sa moyenne et une phrase : « Décrit
  les familles, pas la qualité de l'enseignement ».

« Avis et photos » ouvre une recherche Google Maps. Rien n'est demandé à Google avant le clic,
et ses avis ne sont pas copiés : ses conditions l'interdisent.

## Les données

`frontend/scripts/schools.mjs`, lancé par `build-places.mjs`, écrit deux fichiers par
département dans `frontend/public/places/` :

- `schools-<département>.json` : la fiche de chaque école, par code (UAI) ;
- `sectors-<département>.json` : les secteurs, `colleges` par commune puis par rue, et
  `primary`, des contours avec les codes de leurs écoles.

Ils ne sont chargés qu'à l'ouverture d'une fiche ou d'une bulle : 50 à 75 Ko une fois
compressés, et 500 Ko pour les secteurs de Paris, dont les contours suivent chaque îlot.

| Donnée | Source | Couverture |
|---|---|---|
| Écoles ouvertes, adresse, téléphone, cantine | annuaire du ministère | 8 984 |
| Élèves par classe | ministère, écoles | 6 543 |
| IPS | ministère, sauf les maternelles | 5 529 |
| Brevet et bac | ministère (IVAC, IVAL) | 1 761 |
| Secteurs des collèges | ministère, par rue | 1 285 communes |
| Secteurs des maternelles et élémentaires | chaque ville | 5 villes |

L'annuaire fait foi : ce qui est une école dans OpenStreetMap sans y être (centre de
formation, conservatoire, école fermée) disparaît de la carte, et les écoles qui manquaient
apparaissent. La position et le nom viennent d'OpenStreetMap quand le même code y est écrit, à
moins de 1 km : l'adresse de l'annuaire est moins précise que le bâtiment.

### Le collège

La carte du ministère donne, pour chaque rue, un collège ou des tranches de numéros. L'adresse
du logement est découpée en numéro, rue et commune ; le nom de la rue est réduit aux mots qui
la distinguent (« Rue de l'Église » et « R DE L EGLISE » sont la même). Sur 389 adresses tirées
au hasard dans la région, 95 % donnent un collège ou les deux possibles. Une rue inconnue n'est
pas rapprochée d'une autre qui lui ressemble : le site donne alors le collège public le plus
proche, et le dit.

### La maternelle et l'élémentaire

Chaque commune décide de ses secteurs, et presque aucune ne les publie. Cinq le font avec une
licence : Paris, Argenteuil, Clichy, Meudon et Sèvres. Leurs écoles sont écrites chacune à leur
façon (« CHAT.DES RENTIERS (173) ELEM », « Perrault-Brossolette », « QUATRE VENTS ») : elles
sont retrouvées par leur adresse à Paris, par leur nom ailleurs, dans la même ville et au même
niveau. 98 % des secteurs de Paris le sont. Pour les autres, le nom donné par la ville est
affiché, avec l'école la plus proche.

Un point dans la rue, entre deux îlots, prend le secteur le plus proche à moins de 100 m.

Partout ailleurs, le site donne la maternelle et l'élémentaire publiques les plus proches
**dans la même commune**, écrit « la plus proche » et non « de secteur », et renvoie vers la
mairie. Même avec un secteur publié, il est écrit de le confirmer : une ville peut le changer
en cours d'année.

### Quand une source ne répond pas

- Le ministère : les fichiers en ligne sont gardés.
- Une ville : ses secteurs en ligne sont gardés, les autres sont mis à jour.
- Rien en ligne, comme la première fois : la carte garde les noms, sans fiche.

Chaque cas laisse un avertissement dans la tâche.

## Écarté

- **Deviner un secteur** par la distance : à Paris, l'école la plus proche n'est pas toujours
  celle du secteur.
- **Issy-les-Moulineaux** publie ses secteurs par tronçon de rue, sans licence.
- **Copier les cartes** en image ou en PDF des mairies : à refaire à la main chaque année.
- **Le géocodeur national** pour découper l'adresse : elle est déjà lisible, et ce serait une
  demande de plus par logement.

## Limites

- Les données du ministère ont un an de retard ou plus : résultats de 2025, IPS des écoles de
  2024-2025.
- Dix communes manquent dans la carte des collèges, toutes en Seine-Saint-Denis : le collège
  public le plus proche y est donné, annoncé comme tel.
- Les découpages n'ont pas tous le même âge : l'année est affichée quand la ville la donne. L'un
  d'eux ne distingue pas la maternelle de l'élémentaire.
- Une adresse sans numéro dans une rue partagée donne les deux collèges.
- Hors d'Île-de-France, ni fiche ni secteur.
