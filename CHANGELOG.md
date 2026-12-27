# Changelog

Format basé sur [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/),
versionnage [semver](https://semver.org/lang/fr/).

## [Unreleased]

## [3.6.0] - 2026-12-27

### Added
- « Nos lieux » : un seul champ pour chercher un lieu par son nom (« piscine georges »), son type
  (« crèche »), son type et sa ville (« tennis montrouge ») ou son adresse. Les plus proches de votre
  zone viennent d'abord, avec leur adresse.
- Choisir un lieu remplit son adresse et son nom, que vous pouvez changer. Pour une simple adresse, il
  ne reste qu'à lui donner un nom.
- Padels, salles de sport, piscines, clubs, crèches, écoles, parcs, culture, pharmacies et hôpitaux,
  marchés, supermarchés et stations d'Île-de-France sont proposés.

### Changed
- Un lieu choisi dans la liste est enregistré à sa vraie position : les temps partent du bon endroit.

### Fixed
- « Où est ce logement ? » n'affiche plus « Rien de ce nom » pendant que la recherche est en cours.

## [3.5.1] - 2026-12-27

### Fixed
- « Où est ce logement ? » : le métro, la rue ou l'école choisis dans la liste restent choisis. Quand
  l'adresse arrivait avant la fin du déplacement de la carte, le champ se vidait et l'épingle se posait
  un peu à côté.
- La carte ne part plus vers la ville de l'annonce pendant qu'on la déplace.

## [3.5.0] - 2026-12-27

### Added
- « Où est ce logement ? » : quand une annonce ne donne que la ville, l'app ne demande plus une adresse
  que l'annonce cache. Une carte s'ouvre sur cette ville : cherchez la rue, le métro ou l'école dont
  l'annonce parle, ou faites glisser la carte sous l'épingle.
- Plus vous zoomez, plus le lieu est précis : un cercle le montre, et l'écran dit à combien de mètres
  près, et pour qui c'est assez près.
- « Je n'en sais pas plus » teste le logement depuis le centre de la ville. Ses trajets sont dits
  « environ », et le prix des voisins, les écoles et les lieux autour attendent un lieu plus précis.
- L'écran prévient quand l'endroit choisi n'est pas dans la ville de l'annonce.

### Changed
- « Préciser », dans la fiche, ouvre le même écran au lieu d'un champ d'adresse vide.
- Pour les annonces des autres sites, on montre aussi l'endroit sur la carte ; le lien est gardé.

### Fixed
- Une adresse proche, donnée faute de mieux, n'est plus prise pour l'adresse exacte du logement.

## [3.4.0] - 2026-12-27

### Added
- Dans la liste, glisser un logement vers la droite le passe à l'étape suivante, vers la gauche
  l'écarte. « Annuler » reste proposé cinq secondes. La première fois, un logement bouge seul pour le
  montrer.
- Un appui long sur un logement (ou un clic droit) ouvre un menu : les deux trajets, le statut, la carte,
  l'annonce, le partage et la suppression.
- Un appui long sur la carte (ou un clic droit) donne l'adresse la plus proche, dit pour qui c'est assez
  près, et permet de la tester.
- Sur la carte d'un téléphone, les logements défilent en bas, dans l'ordre de la liste, et la carte suit.
  Tirer l'un d'eux vers le haut ouvre sa fiche, la tirer vers le bas la ferme.
- « Partager » envoie l'adresse d'un logement, son prix, ses deux trajets et le lien de l'annonce, depuis
  la fiche ou le menu.

### Changed
- Un logement écarté passe en bas de la liste en glissant, au lieu de changer de place d'un coup.

## [3.3.1] - 2026-12-27

### Fixed
- « Supprimer ce logement » est en bas de la fiche, au lieu d'être caché dans « Annonce et notes », et
  demande une confirmation.

## [3.3.0] - 2026-12-27

### Added
- La première connexion pose quatre questions, une par écran : ce que vous cherchez, où vous
  travaillez, vos trajets, et ce qui compte autour. La zone se calcule pendant la dernière.
- Les adresses de travail se choisissent dans une liste dès les premières lettres. En taper une autre
  reste possible.
- « Acheter », « Louer » ou « Les deux », à changer quand vous voulez dans « Notre projet ». Qui loue
  voit un loyer par mois et par m², sans les prix de vente ni les aides à l'achat.
- « Votre zone est prête » dit par quoi continuer : tester une première annonce, puis trouver vos
  aides.
- Après la création d'un compte, l'écran dit quel email ouvrir, et permet de le renvoyer ou de
  corriger l'adresse.

### Changed
- La page d'accueil montre ce que l'application ajoute à une annonce, sur un exemple, et répond aux
  questions les plus courantes.
- La durée des trajets se choisit en un geste (20, 30 ou 45 min), et « Autre » donne la main.
- Une réponse oubliée est signalée sous son champ.

## [3.2.1] - 2026-12-27

### Fixed
- Sur Android, la barre du bas (Carte, Logements, Notre projet) et les boutons des questions ne
  passent plus sous la barre du téléphone quand on fait défiler.

## [3.2.0] - 2026-12-27

### Added
- Coller le lien d'une annonce Bien'ici suffit pour la tester : le prix, la surface, le neuf ou
  l'ancien et le lieu approximatif se remplissent, à vérifier dans la fiche. Le lien d'un autre site
  est gardé, et l'adresse demandée.
- Sur un téléphone Android où l'application est installée, « Partager » une annonce puis choisir
  « Good Spot » la teste directement.
- Un lieu approximatif est annoncé (« Près du 5 Rue Daguerre », « Lieu donné à 50 m près ») ;
  « Préciser » donne la vraie adresse et refait les calculs.
- Les questions sur les aides demandent qui empruntera et quel est votre apport : l'un peut apporter
  de l'argent pendant que l'autre emprunte. Les conditions de propriété et d'emploi ne portent alors
  que sur la personne qui emprunte.

### Changed
- Le prêt à taux zéro tient compte de l'apport : il ne peut pas dépasser ce que permettent les
  autres prêts. Les réponses déjà données restent valables ; les deux nouvelles sont « À indiquer ».
- Un prix s'écrit avec ses espaces dans les champs, comme partout ailleurs.

## [3.1.0] - 2026-12-27

### Added
- La fiche d'un logement propose de calculer vos aides dès que son prix est connu. « Plus tard »
  retire cette invitation.
- Les questions sur les aides viennent une à la fois, avec le bouton Retour du téléphone pour revenir
  à la précédente. Les réponses déjà données sont gardées si l'on ferme, ou si l'on quitte
  l'application pour chercher son avis d'impôt.
- Le prêt à taux zéro dit d'où vient son montant : la part du prix, et jusqu'à quel prix elle compte.

### Changed
- « Modifier » donne la liste de vos réponses : en toucher une ne change qu'elle.
- La question sur la propriété se lit à l'endroit : « Vendu ou quitté depuis moins de 2 ans ».

### Fixed
- Une source de données trop lente ne peut plus empêcher la mise en ligne du site.

## [3.0.0] - 2026-12-26

### Added
- Trois espaces : la carte, les logements et « Notre projet », dans une barre en bas de l'écran sur
  un téléphone et dans des onglets sur un ordinateur.
- La fiche d'un logement tient sur un écran : une ligne par sujet (trajets, prix, aides, écoles,
  autour, nos lieux, annonce et notes) avec l'essentiel, le détail à un geste.
- « Notre projet » réunit ce qui vaut pour tous les logements : les trajets, les réponses sur les
  aides, vos lieux et ce qui compte autour.
- Le bouton Retour du téléphone remonte d'un écran, et recharger la page rouvre le même.

### Changed
- La carte met la zone commune en avant : ce qui est en dehors est voilé, et son vert s'éclaircit
  en zoomant.
- Les lieux ne sont plus regroupés dans de gros ronds chiffrés : une icône quand il y a la place,
  sinon un petit point, et les types rares visibles de loin.
- Toucher un logement sur la carte montre ses trajets et l'essentiel en bas de l'écran, au lieu
  d'une bulle.
- La liste aligne les prix, et le statut se change d'un geste dans la fiche.
- Le prix et la surface sont demandés en premier après le test d'une adresse.

### Fixed
- Un logement qui n'a pas pu être enregistré n'est plus affiché comme s'il l'était : le site le dit
  et garde l'adresse pour réessayer.
- Les bulles de la carte utilisent la même police que le reste du site.

### Removed
- Le menu du compte et le panneau repliable du téléphone. « Se déconnecter » est dans « Notre
  projet ».

## [2.9.1] - 2026-12-26

### Fixed
- « Nos aides à l'achat » : dans un couple où un seul a été propriétaire récemment, la fiche dit
  que l'autre peut avoir le prêt à taux zéro en empruntant seul, et les frais de notaire réduits
  pour sa part en indivision.
- Les exceptions (usufruit, invalidité, catastrophe) valent aussi pour les frais de notaire
  réduits.

## [2.9.0] - 2026-12-26

### Added
- Une fiche dit si l'appartement est ancien ou neuf. Un appartement neuf est comparé à 30 ventes
  neuves voisines, puis au prix de l'ancien à côté.
- « Nos aides à l'achat » : quelques questions, posées une seule fois, donnent pour chaque
  logement d'Île-de-France le prêt à taux zéro et ses mensualités, le prêt Action Logement, le
  prêt d'accession sociale, les frais de notaire réduits, la TVA à 5,5 % et le bail réel
  solidaire, avec la raison de chaque refus. Les réponses sont dans le compte et peuvent être
  effacées.

## [2.8.0] - 2026-12-26

### Added
- « Est-ce un bon achat ? » dans la fiche d'un logement. En Île-de-France, le prix au m² d'un
  appartement est comparé à 30 ventes voisines de taille semblable, avec l'évolution des prix
  de la ville en un an.
- Les étiquettes énergie connues à l'adresse, et celle d'un logement de la même surface quand
  il y en a une.

## [2.7.0] - 2026-12-26

### Added
- Toucher un logement dessine ses deux trajets sur la carte, avec les lignes à leurs couleurs et
  la marche en pointillés. « Dessiner les trajets » les ajoute aux logements déjà testés.
- Depuis la fiche d'un logement, toucher « Épicerie à 200 m » montre ce lieu sur la carte.

### Changed
- Les terrains de padel sans nom prennent celui du club, du stade ou du parc où ils sont, avec
  ses informations : 78 terrains sur 100 ont un nom dans OpenStreetMap, contre 28 avant.
- Une école ouverte depuis la fiche d'un logement est montrée avec ce logement.
- La publication utilise les versions actuelles des outils de GitHub (`checkout` et
  `setup-node` 6).

## [2.6.0] - 2026-12-26

### Added
- La bulle de chaque lieu d'Île-de-France donne ses horaires de la semaine, son adresse, son
  site et son téléphone quand ils sont connus.
- « Avis et photos » ouvre une recherche Google Maps autour du lieu, ou « Voir sur Google Maps »
  quand il n'a pas de nom.

## [2.5.0] - 2026-12-26

### Added
- « Écoles de secteur » dans la fiche d'un logement en Île-de-France : le collège public dont
  dépend l'adresse, d'après la carte scolaire du ministère, et la maternelle et l'élémentaire
  dans les villes qui publient leurs secteurs (Paris, Argenteuil, Clichy, Meudon, Sèvres).
  Ailleurs, les plus proches de la commune, annoncées comme telles.
- Une fiche pour chaque école de la carte : élèves par classe, résultats au brevet et au bac
  comparés à ceux attendus, milieu social, cantine, éducation prioritaire, site, téléphone, et
  un lien vers les avis et photos.

### Changed
- Les écoles de la carte suivent l'annuaire du ministère : celles qui manquaient sont là, et les
  écoles fermées ou les centres de formation n'y sont plus.

## [2.4.0] - 2026-12-26

### Added
- Plus de padels, de salles de sport et de piscines en Île-de-France : environ 20 clubs de
  padel, 270 salles de sport et 25 piscines qui manquaient dans OpenStreetMap viennent
  d'Overture Maps. Seuls les lieux ouverts et sûrs sont gardés, une seule fois chacun.

### Changed
- Si une des deux sources ne répond pas le jour de la mise à jour, les lieux déjà en ligne sont
  gardés, avec un avertissement dans la tâche.

## [2.3.0] - 2026-12-26

### Added
- « Mes lieux » : ajoutez jusqu'à cinq lieux à vous (un club, une crèche, des proches), avec
  un nom et une adresse, en haut du panneau « Lieux ». Ils s'affichent sur la carte, et chaque
  logement testé donne le temps pour y aller : à pied jusqu'à 20 min de marche, au plus rapide
  entre la marche et les transports au-delà.

### Changed
- **À faire avant de mettre en ligne** : passer la migration `0008_my_places.sql`, puis
  redéployer la fonction `api`.

### Fixed
- Un club de padel dont le nom est écrit en un mot (« 4PADEL ») est reconnu.
- Passer la souris sur un groupe de lieux dessinait une forme bleue, la couleur de la
  première personne.
- Enregistrer la fiche d'un logement ne ferme plus sa bulle sur la carte.

## [2.2.1] - 2026-12-26

### Fixed
- Une mise à jour des lieux manquée ne fait plus attendre un mois : elle est tentée deux fois
  par mois, et la tâche dit pourquoi elle a échoué.

## [2.2.0] - 2026-12-26

### Added
- Tous les lieux d'Île-de-France sont publiés avec le site, à partir d'un extrait
  d'OpenStreetMap mis à jour chaque mois. La liste des filtres en donne la date.
- La distance au lieu le plus proche est donnée partout en Île-de-France, même loin de la zone
  commune. Tout au bord de la région, elle manque quand un lieu voisin pourrait être plus près.

### Changed
- Les filtres ne passent plus par le serveur en Île-de-France : ils s'affichent sans attendre
  et ne comptent plus dans la limite de 200 calculs par jour.
- Ailleurs, les lieux viennent de Geoapify seul. Le site dit quand la liste est incomplète.
- Plus de terrains de padel et de piscines sont reconnus. Les boutiques des stations-service
  ne sont plus des épiceries.
- **À faire avant de mettre en ligne** : redéployer la fonction `api`.

### Fixed
- Les lieux manquaient presque tous : le serveur public d'OpenStreetMap refuse les demandes
  de l'app, et il ne restait que les 500 premiers résultats de Geoapify, sans padel ni
  piscine.

### Removed
- Les demandes au serveur public d'OpenStreetMap (Overpass).

## [2.1.0] - 2026-12-26

### Added
- Types de lieux précis : école, crèche, aire de jeux, parc, marché, épicerie, supermarché,
  boulangerie, commerce de bouche, padel, salle de sport et piscine ont chacun leur filtre.
  Le bouton « Lieux » les liste par thème.
- Chaque logement testé indique le lieu le plus proche de chaque type choisi, à vol
  d'oiseau : dans la liste, dans sa fiche (avec le nom) et sur la carte. Quand il n'y en a
  pas, il le dit : « Padel à plus de 5 km ».

### Changed
- « Éducation » et « Commerces » disparaissent au profit des types précis. « Sport » garde
  tous les terrains et centres sportifs, sauf les salles de sport.
- Les lieux privés (terrain de tennis ou piscine d'une résidence) ne sont plus affichés.
- Les lieux s'affichent même quand Geoapify ne répond pas, si OpenStreetMap répond.

### Fixed
- L'école la plus proche n'était cherchée que dans la zone commune : celle d'en face, juste
  de l'autre côté de la limite, était ignorée. Les lieux sont maintenant cherchés jusqu'à
  2 km autour de la zone.
- Un arrêt de transport apparaissait deux fois : le quai et l'endroit où s'arrête le bus.

## [2.0.0] - 2026-12-26

### Added
- The Good Spot est en ligne : <https://st4r4x.github.io/the-good-spot/>, publié sur
  GitHub Pages à chaque fusion dans `main`.
- L'application s'installe sur un téléphone ou un ordinateur, avec son icône, et
  s'ouvre alors en plein écran sur la carte.
- Une zone déjà calculée est gardée un jour par le navigateur : rouvrir la carte est
  immédiat et ne compte pas dans la limite de calculs.
- Migration `0007_edge_function.sql` : compteurs d'appels et lecture du cache des lieux.

### Changed
- Les calculs passent d'un serveur Python à une Edge Function Supabase
  (`supabase/functions/api`). Mêmes adresses, mêmes paramètres, mêmes réponses.
- La limite de 200 calculs par compte est comptée sur 24 heures glissantes, et le cache
  des lieux est enregistré dans la base du projet : ni l'un ni l'autre ne se vide plus
  au redémarrage.
- La carte est cadrée sur la zone commune, au lieu de tout ce que chacun peut
  atteindre, qui s'étire le long des lignes de train.
- Les liens des emails de confirmation ramènent à l'application.
- **À faire avant de mettre en ligne** : appliquer `0005_poi_cache.sql` et
  `0007_edge_function.sql`, déployer la fonction, et faire les réglages du README
  (« Mettre en ligne »).

### Fixed
- Avec deux lieux en transports, une zone sur deux pouvait être annoncée comme
  « estimée » : Transitous refuse plus de trois demandes à la fois. La demande refusée
  est maintenant refaite.

### Removed
- `backend/` (FastAPI), Docker et `docker-compose.yml`, avec le script qui remplissait un
  cache local des lieux.

## [1.11.0] - 2026-12-26

### Added
- How to get to work from each tested housing: the lines to take and the connections in the list, and each step with its times in the open sheet.
- Arrival time at work, 9:00 by default, for each person if needed. Trips and zones by public transport are those of an ordinary Tuesday.
- MIT licence.

### Changed
- Public transport zones and trips now follow the official timetables (Transitous). Walking and driving come from IGN. Geoapify keeps bicycles, addresses and places, and takes over when another service fails: the page then says that the zone is estimated.
- "In the zone" now depends on the housing's two trips rather than on the outline of the zone, which is a few minutes off.
- `/zone` and `/housing` accept an arrival time. New fields: `estimated`, `trip_to_work1` and `trip_to_work2`.
- Migration `0006_travel_times.sql` must be applied before this version goes online.

## [1.10.0] - 2026-12-26

### Added
- Lignes de métro, RER, train, tram et câble d'Île-de-France sur la carte, aux
  couleurs officielles, et gares de la zone commune. Toucher une gare donne ses
  lignes ; les noms apparaissent en zoomant. Données Île-de-France Mobilités
  (Licence Ouverte 2.0), livrées avec le site : aucune clé, aucun quota.
- Commerces et parcs affichés en zoomant sur un quartier, même sans filtre.
- Message quand OpenStreetMap ne répond pas et que la liste des lieux est donc
  incomplète.
- Migration `0005_poi_cache.sql`, seulement utile si `DATABASE_URL` est
  configuré : cache des lieux par tuile et par type, à la place de
  `poi_cache_tiles`. Sans elle, `/pois` fonctionne sans cache.

### Changed
- `/pois` ne cherche que les types de lieux demandés, au lieu de partager
  500 résultats entre les huit types. La réponse contient aussi `partial`.
- Un type de lieux n'est demandé qu'une fois par zone : changer de filtre ne
  recharge plus les autres.
- Zones plus claires, pour voir les rues et les lignes.

### Fixed
- De grands parcs (relations OpenStreetMap) pouvaient manquer sur la carte.
- Recherche des doublons beaucoup plus rapide sur les grandes zones.
- Mention des sources de la carte cachée par le panneau sur mobile.
- Fiche d'un logement ou d'un lieu cachée par les filtres en haut de la carte.
- Page plus large que l'écran sur mobile.

## [1.9.0] - 2026-12-25

### Added
- Prénoms facultatifs : chaque lieu de travail peut porter le prénom de la
  personne, repris sur la carte, dans la liste et dans les messages. Sans
  prénom, ce sont toujours « Lieu 1 » et « Lieu 2 ».
- Schéma de trajets pour chaque logement : la maison au milieu, chacun de son
  côté. Hors zone, la liste dit de combien (« 4 min de trop pour Karim »).
- Légende de la zone commune sur la carte.
- Sans zone commune, des durées plus longues à essayer en un clic.
- Migration `0004_person_names.sql` : colonnes facultatives `name1` et `name2`
  dans `workplaces`. **À appliquer sur Supabase avant de déployer cette
  version**, sinon l'enregistrement des lieux et l'onboarding échouent.

### Changed
- Nouveau design de tout le site : bleu et jaune pour les deux personnes, vert
  pour ce qui convient aux deux. Voir `DESIGN.md`.
- La zone de la recherche enregistrée s'affiche dès l'ouverture de `/app`, sans
  bouton. Chaque ouverture compte donc dans la limite quotidienne.
- Sur mobile, la recherche tient dans une barre en haut et la liste se replie :
  la zone reste visible.
- L'onboarding passe de trois étapes à deux. Les lieux à afficher se choisissent
  sur la carte, qui les retient.
- La liste est triée par écart entre les trajets par défaut, au lieu de l'ordre
  d'ajout : les logements les plus équitables d'abord.
- La suppression d'un logement se trouve dans sa fiche.
- Connexion : messages d'erreur en français, mot de passe saisi une seule fois
  avec un bouton pour l'afficher, page « introuvable » en français.

### Fixed
- Un lien de réinitialisation expiré est signalé tout de suite.

### Removed
- Illustrations et capture d'écran de l'accueil, remplacées par une carte
  d'exemple.

## [1.8.0] - 2026-12-25

### Added
- Comparateur de logements : la liste se trie par trajet total, par écart entre
  les deux trajets ou par prix. Les logements sans la valeur triée, puis les
  logements écartés, passent en fin de liste.
- Chaque logement affiche son trajet total et l'écart entre les deux trajets.

## [1.7.0] - 2026-12-25

### Added
- Fiche logement : dans la liste, chaque logement testé se déplie pour noter
  son statut (de « À contacter » à « Écarté »), son loyer ou prix, sa surface,
  le lien de l'annonce et des notes. La liste en affiche un résumé.
- Migration `0003_housing_details.sql` : colonnes facultatives dans
  `housing_searches`, et règle d'accès pour modifier ses propres logements.
  **À appliquer sur Supabase avant de déployer cette version**, sinon ni les
  fiches ni les trajets recalculés ne s'enregistrent.

### Changed
- « Recalculer » met à jour le logement au lieu de le remplacer par un nouveau :
  sa fiche est conservée.

## [1.6.0] - 2026-12-25

### Added
- Réglages propres à chaque lieu de travail : la case « Réglages différents
  pour chacun » (carte et onboarding) donne à chaque lieu ses moyens de
  transport et sa durée max. Sans elle, rien ne change.
- `/housing` accepte `modes1` et `modes2`, et renvoie le meilleur temps vers
  chaque lieu. `mode` reste accepté.
- Migration `0002_workplaces_per_person_settings.sql` : colonnes facultatives
  `minutes2` et `modes2` dans `workplaces`. **À appliquer sur Supabase avant
  de déployer cette version**, sinon l'enregistrement des lieux échoue.

### Changed
- Tester un logement fait une seule requête, au lieu d'une par moyen de
  transport : l'adresse n'est plus géocodée plusieurs fois, et le test ne
  compte qu'une fois dans la limite quotidienne.

### Fixed
- Un moyen de transport sans itinéraire (p. ex. un trajet trop long à pied) ne
  fait plus échouer le test d'un logement si un autre moyen convient.

## [1.5.0] - 2026-12-25

### Added
- Bouton « Recalculer » sur un logement testé avec d'anciens réglages : quand
  une adresse de travail ou un moyen de transport change, les temps de trajet
  déjà enregistrés ne sont plus affichés comme s'ils étaient à jour.
- Test e2e : la suppression d'un logement est vérifiée après rechargement.

### Changed
- Sur mobile, le panneau se replie après le calcul de la zone et quand on
  touche un logement de la liste, pour laisser voir la carte. La carte se
  cadre sur la partie visible, à côté ou au-dessus du panneau.
- Les logements déjà testés apparaissent sur la carte dès l'ouverture, sans
  attendre un calcul de zone. Ajouter un logement ne recadre plus la carte,
  sauf s'il est en dehors.
- Boutons de zoom en haut à droite sur ordinateur (le panneau les cachait).

### Fixed
- Supprimer un logement ne supprimait rien en base : la requête Supabase
  n'était jamais envoyée, et le logement revenait au rechargement.
- « Calculer la zone » vidait la liste des logements testés à l'écran. Ils
  restent affichés et leur statut « Dans la zone » est recalculé.
- Une erreur de lecture du compte renvoyait vers l'onboarding, au risque
  d'écraser les réglages. L'app propose maintenant de réessayer.
- Les échecs d'enregistrement et de suppression étaient silencieux.
- Messages « Erreur 429 » et « Erreur 500 » remplacés par des explications.
- `backend` : une panne ou un quota dépassé côté Geoapify donnait une erreur
  500, avec la clé API dans la trace des logs. Réponse 502 ou 503 lisible, et
  clé masquée dans les logs. Un trajet sans itinéraire donne une 404.
- `frontend` : Next.js 16.3.0 → 16.5.3 et dépendances vulnérables mises à
  jour (`npm audit` : 36 vulnérabilités → 0).
- Test e2e du parcours critique : deux sélecteurs étaient devenus ambigus et
  le faisaient échouer.

## [1.4.0] - 2026-08-04

### Added
- Service Postgres local dans `docker-compose.yml` (dev uniquement), avec
  la migration `poi_cache_tiles` appliquée automatiquement au premier
  démarrage — le cache POI est actif par défaut en local.
- `backend/seed_idf_pois.py` : script one-shot qui pré-remplit ce cache
  avec les POI Overpass (OSM) de toute l'Île-de-France, pour développer
  `/pois` sans dépendre du réseau ni du quota Geoapify. Hors Île-de-France,
  comportement inchangé (fetch live). Le script réessaie jusqu'à 3 fois les
  cellules vides et attend entre cellules pour réduire les défaillances du
  taux limite Overpass partagé ; couverture partielle est attendue selon la
  charge réelle — relancer plus tard remplit généralement plus de tuiles.
- Sous-filtre par sport précis dans le groupe POI « Sport » : les utilisateurs
  peuvent désormais affiner le groupe Sport en sélectionnant un sport spécifique
  (tennis, foot, padel, etc.) via le tag OSM `sport=*` déjà présent dans les
  données Geoapify/Overpass mais jusqu'à présent inexploité. Les chips de
  sous-filtre sont générés dynamiquement à partir des sports réellement présents
  dans les POI chargés (pas de liste fixe), et les POI sans tag sport
  identifiable sont regroupés sous « Autres sports ». Fonctionnalité
  purement client-side sans appel API supplémentaire, isolée au groupe Sport
  — les 7 autres groupes restent inchangés.

### Fixed
- OSM étiquette parfois un équipement sportif unique avec PLUSIEURS sports
  dans une seule valeur, séparés par des points-virgules (p. ex.
  `sport=soccer;basketball` pour un terrain multi-usages, ou chaînes plus
  longues comme `sport=tennis;fitness;swimming;soccer;rugby_union;boules`).
  Le sous-filtre par sport traitait auparavant cette chaîne entière comme
  une valeur opaque qui ne correspondait jamais à la table de recherche, d'où
  le classement systématique du POI dans le bucket générique « Autres sports »
  au lieu de contribuer aux chips de ses véritables sports (p. ex. « Foot »,
  « Basket »). Corrigé en scindant l'étiquette sur `;` et en mappant chaque
  segment individuellement — un POI apparaît désormais sous tous les chips
  pour les sports reconnus, plus « Autres sports » si au moins un segment
  n'est pas reconnu. Le popup carte pour un tel POI affiche tous les sports
  reconnus, séparés par des virgules (p. ex. « Foot, Basket »).
- `backend/Dockerfile` ne copiait que `main.py`, pas les autres modules
  (`overpass.py`, `poi_cache.py`, `poi_dedup.py`, `poi_tiles.py`) que
  `main.py` importe — le backend crashait au démarrage dans Docker.
- `backend/overpass.py` ne fixait jamais d'en-tête `User-Agent`, causant
  des rejets HTTP 406 de overpass-api.de sur chaque requête, silencieusement
  ignorés par la gestion d'erreur existante — tout appel Overpass (seed
  script et `/pois` live) retournait zéro résultat. Corrigé en fixant un
  User-Agent conforme à la politique d'utilisation d'Overpass.
- `backend/overpass.py::fetch_overpass_pois` avalait tout échec (timeout,
  erreur HTTP, JSON invalide) en retournant `[]`, indiscernable d'une
  requête ayant réellement abouti sans trouver de POI. `/pois` cachait donc
  ce `[]` 30 jours (`TILE_TTL_DAYS`) même quand Overpass avait juste échoué
  — une zone dense pouvait devenir invisible dans l'app pendant 30 jours à
  cause d'un seul timeout transitoire (928 tuiles touchées lors d'un
  incident réel sur une bbox large). `fetch_overpass_pois` retourne
  maintenant `None` sur échec (vs `[]` sur un succès réel sans résultat) et
  `/pois` ne persiste plus les tuiles d'un batch dont Overpass a échoué —
  elles restent non cachées et sont retentées en live à la requête
  suivante. Le cas légitime (Overpass réussit, trouve 0 POI) reste caché 30
  jours comme avant.
- `frontend` : vulnérabilité haute sévérité dans `js-yaml` 4.3.0 (CVE-2026-59870,
  consommation CPU quadratique lors de la résolution `!!omap`), dépendance
  transitive de `eslint`/`shadcn` — montée vers `js-yaml` 4.3.1 via
  `npm audit fix`. Faisait échouer la CI (`npm audit --audit-level=high`)
  sur toute PR, sans lien avec le code applicatif.

## [1.3.0] - 2026-08-04

### Added
- Test e2e Playwright du parcours critique (login → zone commune → test
  d'un logement), `frontend/e2e/` — voir la section « Tests e2e » du
  README pour le setup.
- Badge « école la plus proche » (distance à vol d'oiseau) sur un logement
  testé, affiché dans la liste et le popup carte — visible seulement si le
  filtre POI « Éducation » est actif ; aucune donnée persistée, aucun appel
  API supplémentaire.

### Fixed
- La carte ne se reconstruit plus entièrement au toggle d'un filtre POI —
  seul le contenu des popups est patché, ce qui évite des re-renders
  inutiles.

## [1.2.0] - 2026-08-04

### Added
- `/pois` interroge désormais aussi Overpass (OpenStreetMap) en complément
  de Geoapify, avec déduplication des points d'intérêt communs aux deux
  sources (identité OSM, ou distance + similarité de nom en repli).
- Cache géographique des points d'intérêt en base Postgres (tuiles ~1km,
  TTL 30 jours), optionnel via la nouvelle variable d'env `DATABASE_URL` —
  nouveau dossier `supabase/migrations/` pour la migration correspondante.

### Changed
- Le quota Geoapify (`200/day`) sur `/pois` n'est désormais décompté que
  lorsqu'une requête déclenche un vrai appel Geoapify (cache manquant),
  au lieu de systématiquement à chaque appel.

## [1.1.2] - 2026-08-04

### Security
- Bump transitive frontend dependencies (`brace-expansion`, `fast-uri`, `hono`,
  `ip-address`, `undici`) via `npm audit fix`, then bump `next` 16.2.10 →
  16.3.0 (bundled `postcss`/`sharp` follow) via `npm audit fix --force` —
  resolves all 10 vulnerabilities (3 moderate, 7 high) flagged by CI's
  `npm audit --audit-level=high`, down to 0. `next` is the only declared
  dependency version that changed; `tsc --noEmit`, lint, the Vitest suite,
  and `next build` all pass unchanged on 16.3.0.

## [1.1.1] - 2026-07-13

### Changed
- Landing page (`/`) redesign: bolder, more energetic visual identity
  with scroll/hover motion — this page is intentionally exempt from
  `DESIGN.md`'s one-accent-color and flat-by-default rules; the rest of
  the funnel (`/login`, `/reset-password`, `/onboarding`, `/app`) is
  unaffected and still follows `DESIGN.md`.

## [1.1.0] - 2026-07-12

### Added
- Onboarding en 3 étapes (`/onboarding`) après inscription : prénom/nom,
  lieux de travail, centres d'intérêt (skippable) — remplace l'accueil
  silencieux de `/app`. `/app` redirige désormais vers `/onboarding` tant
  que le profil (`profiles` + `workplaces`) n'est pas complet ; à
  l'ouverture, `WorkplaceForm` et `PoiFilters` sont pré-remplis avec les
  données déjà enregistrées.
- Nouvelle table Supabase `profiles` (prénom, nom) et nouvelle colonne
  `workplaces.default_poi_groups`.
- Toggle afficher/masquer le mot de passe et `autoComplete` corrects sur
  `/login`.
- Logo "The Good Spot" (marque pins + maison + itinéraire) dans le header
  de la landing, `AuthLayout`, et en favicon.

### Changed
- Refonte visuelle de la landing, `/login` et `/reset-password` sur un
  ton plus chaleureux (copy réécrite, illustrations SVG line-art
  `JourneyIllustration`/`KeyIllustration`/`CompassIllustration`, nouveau
  layout partagé `AuthLayout`). La landing remplace ses deux grilles de
  3 cartes répétées par un récit en deux colonnes, conformément à
  `DESIGN.md`. Le visuel principal du hero reste la capture d'écran de
  l'app (`public/app-preview.webp`), désormais dans le layout 2 colonnes.

### Removed
- Composant `Welcome` (panneau vide de premier accès), remplacé par
  l'onboarding.

## [1.0.0] - 2026-07-12

### Changed
- Un compte (email/mot de passe ou Google) est désormais **obligatoire**
  pour utiliser l'app — l'usage anonyme disparaît (breaking change).
- `GET /isochrone` renommé en `GET /zone` (même comportement).
- Les endpoints `/zone`, `/housing`, `/pois` exigent un JWT Supabase valide
  (401 sinon) ; rate limiting simplifié à un seul palier (200 req/jour par
  compte).

### Added
- Récupération de mot de passe oublié (`/login` → email → `/reset-password`).

### Fixed
- Le frontend appelait encore `/api/isochrone` après le renommage en `/zone`,
  cassant le calcul de zone (404 côté backend).
- La vérification des JWT côté backend passait en HS256 avec un secret
  partagé (`SUPABASE_JWT_SECRET`), incompatible avec les projets Supabase
  récents qui signent en ES256 (clé de signature asymétrique). Le backend
  vérifie désormais la signature via l'endpoint JWKS du projet
  (`SUPABASE_URL` remplace `SUPABASE_JWT_SECRET` dans `.env`).
- Le délai de 3 s avant d'afficher « lien de récupération expiré » sur
  `/reset-password` déclenchait un faux positif sur les connexions lentes ;
  porté à 8 s avec une nouvelle tentative si l'onglet était en arrière-plan.

## [0.7.0] - 2026-07-11

### Added
- Comptes utilisateurs optionnels (email/mot de passe + Google via
  Supabase Auth) : synchronisation des lieux de travail entre appareils et
  historique persistant des logements testés. Point d'entrée disponible
  aussi bien sur la landing page que dans l'app.
- Limitation de débit sur `/isochrone`, `/housing`, `/pois` (30 req/jour
  anonyme par IP, 200 req/jour par compte connecté) pour protéger le quota
  Geoapify partagé.

## [0.6.0] - 2026-07-11

### Added
- Points d'intérêt sur la carte : 8 groupes filtrables (éducation, sport,
  commerces du quotidien, santé, parcs, restauration, transports en
  commun, culture), affichés dans toute la zone commune calculée.
- Nouvel endpoint backend `GET /pois?bbox=...&groups=...`.
- Clustering des marqueurs POI (`leaflet.markercluster`) pour éviter la
  surcharge visuelle de la carte à fort zoom arrière.

## [0.5.1] - 2026-07-11

### Fixed
- La description du produit ne laisse plus croire à un temps de transport en
  commun pur : le mode `transit` de Geoapify renvoie en réalité un temps
  porte-à-porte (trajet + marche vers/depuis les arrêts). README et métadonnées
  reformulés en conséquence.

## [0.5.0] - 2026-07-10

### Added
- Page d'accueil marketing sur `/` : hero avec capture réelle de l'app,
  « Comment ça marche » en 3 étapes, réassurance (vrais temps de trajet,
  données locales au navigateur, gratuit), CTA vers la carte, metadata
  SEO/OpenGraph.

### Changed
- L'app carte est déplacée de `/` vers `/app`.

## [0.4.0] - 2026-07-10

### Added
- Panneau latéral flottant (bottom-sheet repliable sur mobile) regroupant les
  deux étapes : lieux de travail puis test de logement.
- Liste des logements testés dans le panneau : statut dans/hors zone, temps
  vers chaque lieu, suppression, recentrage de la carte au clic.
- Légende des zones sur la carte.
- État d'accueil à la première visite expliquant le fonctionnement en 3 étapes.

### Changed
- Modes de transport en boutons-toggles avec icônes (au lieu de checkboxes).
- Adresses résolues affichées sous chaque champ ; erreurs affichées inline
  dans le panneau.
- Popups de la carte stylés, sans emoji.

### Fixed
- La police Figtree est maintenant réellement appliquée (variable CSS
  `--font-sans` jamais branchée).
- Le contenu des popups Leaflet est échappé (adresse résolue externe).

## [0.3.0] - 2026-07-10

### Added
- Job CI `secrets` (gitleaks) qui bloque le merge si un secret est détecté
  dans le diff.
- Règle de bump semver explicite (major/minor/patch) dans le skill
  `new-feature` et `CONTRIBUTING.md`, pour ne plus laisser le choix de
  version à l'interprétation.

## [0.2.1] - 2026-07-10

### Changed
- Le skill `new-feature` et `CONTRIBUTING.md` décident maintenant la version
  et écrivent l'entrée `CHANGELOG.md` finale dans la PR de la feature
  elle-même, avant merge — plus de PR séparée de bump changelog après coup.

## [0.2.0] - 2026-07-10

### Added
- Pipeline de contribution : tests (pytest, Vitest), CI GitHub Actions,
  skill Claude Code `new-feature`, `CONTRIBUTING.md`.
- Protection de la branche `main` : merge bloqué si la CI n'est pas verte.

## [0.1.0] - 2026-07-10

### Added
- Calcul de zone commune de logement à partir de deux lieux de travail
  (isochrone + intersection).
- Test d'une adresse de logement candidate contre la zone commune.
- Choix multiple de moyens de transport (transports en commun, marche, vélo,
  voiture), combinés par union des isochrones.
- Mémorisation des lieux de travail et modes choisis en `localStorage`.

### Changed
- Renommage du projet en « The Good Spot ».
