# Les trajets et les lieux proches sur la carte

## Le besoin

La fiche d'un logement décrit deux trajets et des lieux proches, mais la carte n'en montrait
rien. « 28 min, deux correspondances » se comprend mieux dessiné.

## Les trajets

Toucher un logement, sur la carte ou dans la liste, ouvre sa bulle et dessine ses deux trajets.
Fermer la bulle les efface. Depuis la liste, la carte se cadre sur les deux trajets.

- **Le tracé** vient des services qui calculent déjà la durée : Transitous pour chaque étape en
  transports, l'IGN pour la marche et la voiture. Aucun appel de plus. À vélo, le service utilisé
  n'en donne pas.
- **Dans la base**, il est gardé avec le trajet (`trip1`, `trip2`), sans migration : environ
  2 000 caractères pour les deux trajets d'un logement à Paris, 12 000 pour un trajet de deux
  heures. La base en refuse plus de 20 000 : au-delà de 18 000, le trajet est gardé sans tracé.
- **Les logements déjà testés** n'en ont pas : « Dessiner les trajets » refait le calcul.
- **Avec d'anciens réglages**, rien n'est dessiné : le trajet ne va plus au bon endroit.

## Les lieux proches

Dans la fiche ouverte, chaque lieu du « plus proche » est un bouton. Il ouvre la bulle du lieu,
sur une carte cadrée sur le logement et lui. Les écoles de secteur font de même.

## Les terrains de padel sans nom

Dans OpenStreetMap, 72 terrains sur 100 n'ont pas de nom. Beaucoup sont dessinés dans un club, un
stade ou un parc qui en a un : ils prennent son nom et ses informations, celles du plus petit
quand il y en a plusieurs. 78 terrains sur 100 ont alors un nom.

## Écarté

- **Dessiner les trajets de tous les logements à la fois** : illisible dès le deuxième.
- **Une couleur par personne** : le bleu et le jaune sont déjà ceux des zones, et la couleur
  d'une ligne sert à la reconnaître.
- **Un trait droit quand le tracé manque** : il ferait croire à un trajet direct.

## Limites

- La bulle d'un lieu très proche peut cacher le logement, le temps qu'elle est ouverte.
- Le tracé d'un train peut être simplifié par l'exploitant.
