<!-- SEED: re-run /impeccable document once there's code to capture the actual tokens and components. -->

---
name: The Good Spot
description: Trouvez où vivre à mi-chemin, en vrais temps de trajet transport en commun.
---

# Design System: The Good Spot

## 1. Overview

**Creative North Star: "The Shared Commute Map"**

L'interface s'efface derrière la carte. Comme Citymapper, la carte est l'objet
principal et porteur de sens ; le chrome autour (formulaires, boutons, libellés)
reste discret pour ne jamais rivaliser visuellement avec elle. Comme Airbnb, le ton
est chaleureux et rassurant — chercher un logement à deux est une décision
personnelle, pas une tâche technique.

L'identité tient en une phrase : **bleu et jaune font vert**. Chaque personne a sa
couleur, et le vert est l'endroit qui convient aux deux. C'est aussi la couleur des
actions, tout le reste est neutre.

Ce système rejette explicitement le look SaaS générique/crème (palette beige
AI-cliché, cartes identiques répétées, dégradés décoratifs) et le look dashboard
analytics sombre/technique — ce n'est pas un outil pro pour experts, c'est un outil
grand public pour un couple qui cherche où vivre.

**Key Characteristics:**
- Trois couleurs qui ont chacune un sens : bleu, jaune, vert ; le reste est neutre
- Deux familles : une pour les titres, une pour tout le reste
- Motion responsive : feedback sur interaction, jamais de chorégraphie
- Les personnes sont nommées par leur prénom partout où elles apparaissent

## 2. Colors

Les valeurs vivent dans `frontend/app/globals.css` et `frontend/lib/map-colors.ts`.

### Les trois couleurs
- **Bleu, personne 1** (`#5fc3ee`, foncé `#0b6396`) : sa zone, sa pastille, son trajet.
- **Jaune, personne 2** (`#ffdf4a`, foncé `#b07a00`) : idem. Les versions foncées servent aux traits fins sur fond blanc.
- **Vert** (`#0f6b45`) : actions, liens, focus, « Dans la zone ». Sur la carte, la zone commune est `#4fa03c` avec un contour `#0b4a30`. Les zones sont translucides et ne se superposent pas : les rues restent lisibles dessous.

### Neutral
- **Blanc** (`#ffffff`) : fond principal. **Voile** (`#f1f5f2`) : sections et fiche ouverte.
- **Encre** (`#14231c`) : texte, et sélection des filtres et des moyens de transport.
- **Texte secondaire** (`#51625a`) : au moins 4.5:1 sur blanc et sur voile.
- **Bordure** (`#d8e0db`) pour séparer, **contour de champ** (`#7f8f87`) à au moins 3:1.
- **Alerte** (`#a3361b`) : erreurs et « 4 min de trop pour Karim ».

### Named Rules
**The Blue + Yellow = Green Rule.** Le bleu et le jaune désignent toujours la même
personne, jamais une décoration ni une catégorie. Le vert veut dire « ça convient » ou
« agir ». Un état sélectionné qui n'est ni l'un ni l'autre est en encre.

**The Never Colour Alone Rule.** Une pastille porte toujours l'initiale (ou 1 et 2 sans
prénom), un verdict est toujours écrit.

## 3. Typography

- **Titres :** Bricolage Grotesque (`font-heading`), 700 à 800, interligne serré.
- **Tout le reste :** Figtree, 400 à 700.

### Hierarchy
- **Accroche** (800, 3rem–3.75rem) : une seule par page, sur l'accueil.
- **Title** (700, 1.25rem–2.25rem) : titres de page et de section.
- **Body** (400, 1rem, 1.5) : texte courant. Les champs restent à 1rem sur mobile.
- **Label** (600, 0.875rem) : libellés et boutons. **Détail** (0.75rem) : au minimum.

## 4. Elevation

Motion responsive → système globalement plat au repos. La profondeur vient de la
superposition de la carte plein écran et d'un chrome flottant léger par-dessus, pas
de fausses ombres décoratives.

### Shadow Vocabulary
- **Floating Panel** (`box-shadow: 0 2px 12px oklch(22% 0.01 220 / 0.12)`) : utilisé uniquement sur ce qui flotte au-dessus de la carte (panneau, barre, feuille, filtres, légende).

### Named Rules
**The Flat-By-Default Rule.** Rien n'a d'ombre au repos sauf ce qui flotte au-dessus de la carte. Pas d'ombre sur boutons, inputs, ou badges.

## 5. Components

### Buttons
- **Shape:** coins doucement arrondis (8px), jamais pilule ni carré strict.
- **Primary:** fond vert, texte blanc, 44px de haut (56px sur l'accueil). Un seul par écran.
  Sur un fond vert, il est blanc.
- **Hover / Focus:** transition douce (150-200ms) ; focus ring toujours visible.

### Inputs / Fields
- **Style:** fond blanc, contour de champ 1px, coins 8px, 44px de haut.
- **Focus:** bordure verte + ring léger, jamais de glow décoratif.

### Choix entre quelques réponses
- **Réponses courtes :** des cases côte à côte sur un fond gris ; celle choisie est blanche et
  à l'encre. Toutes hautes de 44px. **Phrases :** une par ligne, comme une question.
- Rien n'est coché d'avance dans un questionnaire : une réponse oubliée se verrait trop tard.

### Une question par écran
- **Quand :** des réponses à donner une fois, dont une demande de chercher un papier.
- **Où :** tout l'écran sur mobile, sans la barre du bas ; dans le panneau sur ordinateur. À la
  première connexion, il n'y a pas encore de panneau : la question est à gauche, et la carte montre
  à droite les lieux de travail dès qu'ils sont connus.
- **En haut :** « Question 3 sur 5 » et autant de traits, remplis à l'encre. La croix ferme et garde
  les réponses.
- **La question est le titre**, puis ce qui aide à répondre, puis les réponses : des lignes de 56px
  avec leur rond, et dessous en gris ce que la réponse change quand ce n'est pas évident, ou une
  grille de cases quand un chiffre suffit. Celle qui est choisie est cerclée d'encre sur fond voile.
- **En bas :** « Retour » et « Continuer », toujours visibles et au même endroit. Toucher une réponse ne fait pas
  passer à la suite.
- **L'erreur** est sous le champ, au moment de continuer. Le bouton n'est jamais grisé.
- **Pour une donnée sensible**, un bloc voile dit où elle est gardée et comment l'effacer.

### Adresses proposées
- **La liste prolonge le champ :** même contour vert, une adresse par ligne de 52px, le nom en gras et
  la ville dessous. Choisie, l'adresse complète remplit le champ, avec une coche.
- **Elle aide sans obliger :** ce qui est tapé reste valable s'il y a un code postal, ou si la liste ne
  propose rien. Sinon l'erreur dit quoi faire.
- **Pour nos lieux**, la même liste propose aussi des clubs, des crèches, des stations : l'icône du type à
  gauche, puis le type et l'adresse sous le nom. Choisir remplit aussi le nom, sauf s'il est déjà tapé.
- **« Recherche… » avant « Rien de ce nom »** : on ne dit jamais qu'il n'y a rien avant de le savoir.

### Invitation
- **Un seul bloc voile dans la fiche**, au moment où la réponse sert : une question en titre, une
  phrase, le bouton principal et « Plus tard ». Refusée une fois, elle ne revient pas : il reste sa
  ligne en vert.

### La zone est prête
- **Tant qu'aucun logement n'est testé :** sur mobile, une carte blanche en bas de la carte avec la
  légende et deux lignes, la suite à donner. La croix la retire. Sur ordinateur, le titre et une
  phrase en haut du panneau, au-dessus du champ.

### Ce qui vient d'ailleurs
- **Un prix lu dans une annonce est à vérifier :** un bloc voile « D'après l'annonce » en haut de la
  fiche, avec les champs déjà remplis. Ce qui en dépend n'arrive qu'une fois vérifié.
- **Un lieu approximatif le dit :** « Près du… » dans le titre, sa précision en mètres dessous et
  « Préciser » à droite. Jamais présenté comme une adresse exacte.
- **Quand seule la ville est connue :** « Centre de… » dans le titre, des trajets dits « environ », et ce
  qui dépend du quartier répond « Une fois le lieu plus précis » et mène à l'écran ci-dessous.

### Montrer un lieu
- **Tout l'écran sur mobile**, sans la barre du bas ; dans le panneau sur ordinateur. De haut en bas : ce
  que l'annonce dit, un champ, la carte, puis la réponse et un seul bouton, toujours visibles.
- **L'épingle reste au milieu, la carte glisse dessous.** Elle se soulève pendant le mouvement, et la
  réponse pâlit jusqu'à la suivante. Toucher un endroit l'amène sous l'épingle ; zoomer ne la déplace
  jamais.
- **La précision ne se demande pas, elle se voit :** un cercle d'encre autour de l'épingle, plus petit de
  près, et la même chose en mètres dans la réponse. Pas de cercle : l'adresse est exacte.
- **Le champ cherche tout ce qu'une annonce cite :** rue, métro, école. Une icône grise dit de quoi il
  s'agit, la ligne ou la ville est dessous.
- **La ville de l'annonce** a un contour en tirets d'encre. En sortir est signalé en rouge, pas interdit.

### Les trois espaces de `/app`
- **Carte, Logements, Notre projet.** Sur mobile, une barre en bas, toujours là, et chaque espace
  prend tout l'écran. Sur ordinateur, la carte est toujours visible ; les deux autres sont les
  onglets d'un panneau flottant de 380px.
- **En bas d'un téléphone**, ce qui se touche reste au-dessus de la barre d'Android, qui recouvre la
  page dès qu'on la fait défiler (`--covered` et `--bottom-nav` dans `app/globals.css`).
- **La fiche** s'ouvre à côté de la liste à partir de 1280px, à sa place en dessous.
- **La zone s'affiche dès l'arrivée** avec la recherche enregistrée. Ses états (calcul, échec, pas
  de zone commune) sont une carte en bas, à la place de celle du logement choisi.
- **En bas de la carte d'un téléphone,** les logements sont côte à côte, dans l'ordre de la liste : le
  suivant dépasse un peu. Le lieu d'un appui long prend leur place jusqu'à ce qu'on le ferme.
- **Monter d'un écran :** lien vert avec une flèche et le nom de l'écran d'où l'on vient. Le titre
  de l'écran qui s'ouvre reçoit le focus.

### Lignes d'un écran
- **Une ligne = un sujet :** icône grise, sujet en petit et en gris, réponse en gras, précision en
  gris dessous, chevron à droite. Toute la ligne se touche. Pas de cartes, des filets.
- **Ce qui reste à faire** est écrit en vert à la place de la réponse (« Trouver nos aides »).
- **Supprimer** est la dernière ligne de la fiche, en rouge, jamais dans un sous-écran. La ligne devient
  alors la question, avec « Garder » et « Supprimer » : on ne revient pas en arrière.
- **Un lieu ou une école :** la même ligne, avec la distance en gras et une épingle verte à droite :
  elle le montre sur la carte.
- **Dans la liste des logements :** l'adresse et le prix en gras, le prix à droite pour comparer
  d'une ligne à l'autre ; le reste en gris.

- **Partager** est juste au-dessus de « Supprimer », en noir.

### Gestes
- **Un geste n'est jamais le seul chemin.** Ce qu'il fait a aussi un bouton dans la fiche ou sur la
  carte. À la souris, le clic droit remplace l'appui long.
- **Glisser un logement de la liste :** vers la droite l'étape suivante, vers la gauche « Écarter ». Le
  fond est gris tant que lâcher ne fait rien, puis vert ou encre. Un seul seuil par côté, une seule
  action.
- **Ce qui vient d'être fait** est dit en bas, sur fond d'encre, cinq secondes, avec « Annuler » quand on
  peut revenir en arrière.
- **Supprimer** ne se fait jamais en glissant, et demande toujours.
- **Appui long :** un panneau qui monte du bas, avec l'essentiel puis les actions, en lignes d'un écran.
  Sur la carte, un anneau d'encre grandit sous le doigt, puis une épingle d'encre reste là.
- **Ce qui se tire** (carte d'un logement, fiche, panneau) a une petite barre grise en haut.
- **Montré une fois :** au premier affichage de la liste au doigt, un logement bouge seul. Pas de mode
  d'emploi.
- **Animations réduites :** ce qui suit le doigt reste, tout ce qui bouge seul disparaît.

### Schéma de trajets
- La maison au centre, chaque personne de son côté : la longueur du trait est la durée,
  le repère vertical la durée max. Un trait qui dépasse le repère se voit sans lire.
- Toujours accompagné des minutes et du verdict en texte.

### Itinéraires
- Le mode est toujours écrit, et le numéro de la ligne est dans une pastille à sa couleur
  officielle.
- Le détail étape par étape n'apparaît que dans « Trajets ».
- Un itinéraire inconnu n'est jamais deviné : « Chercher l'itinéraire ».
- **Sur la carte :** tant qu'un logement est choisi, ses deux trajets sont en
  traits épais à liseré blanc, à la couleur de chaque ligne, avec son numéro au milieu ; la
  marche est en points d'encre. Les autres lignes, les gares et les lieux s'estompent.

### Marqueurs
- **Lieux de travail :** pastille avec initiale et prénom. **Logements :** maison, verte et pleine dans la zone, blanche hors zone, plus petite de loin. Celui qui est choisi est cerclé d'encre.
- **La zone commune d'abord :** un voile clair éteint tout ce qui est en dehors. Son vert s'éclaircit
  en zoomant (30 %, 20 % puis 10 %) : de près, le contour suffit.
- **Légende :** « Vert : à 30 min max pour vous deux », toujours visible avec la zone.

### Lignes et gares
- **Lignes :** traits fins aux couleurs officielles, liseré blanc, plus légers de loin. C'est, avec les pastilles des lignes, la seule exception aux trois couleurs : un trait est une ligne de transport, un aplat bleu ou jaune est une personne.
- **Gares :** point blanc cerclé d'encre, plus grand pour les correspondances, seules visibles sous le zoom 14. Nom en zoomant, jamais deux noms l'un sur l'autre.
- **Fiche d'une gare :** le mode est écrit (« Métro », « RER »), la couleur de la pastille ne porte jamais seule l'information.
- **Sources :** toujours visibles sur la carte ; sur mobile, juste au-dessus du panneau.

### Lieux de la personne
- **Style :** même étiquette blanche cerclée d'encre que les lieux de travail, avec une étoile blanche dans un rond d'encre. Ni bleu ni jaune (les personnes), ni vert (« ça convient »).
- **Dans la fiche :** « Piscine : 12 min à pied », sur la ligne « Nos lieux ».

### POI Markers
- **Filtres :** « Lieux » ouvre la liste complète par thème ; à côté, ceux qui sont choisis en arrivant, puis les six types principaux. Un filtre choisi est cerclé d'encre sur fond voile ; les autres sont en gris.
- **Le plus proche :** dans « Autour », une ligne par type avec le nom et la distance à vol d'oiseau. Une distance incertaine n'est pas affichée.
- **Échelle:** sans filtre choisi, commerces et parcs seulement, à partir du zoom 15.
- **Neutral Style:** rond blanc de 26px, ombre légère, icône à l'encre — jamais de couleur fonctionnelle spécifique par groupe.
- **Jamais de groupe chiffré :** un lieu a son icône quand il y a la place, sinon un petit point d'encre. Les types rares passent en premier ; de loin, les types courants ne sont que des points (`lib/place-layout.ts`).
- **Visual Hierarchy:** distinction entre groupes POI (école, sport, santé, etc.) par icône uniquement, pas par couleur — la carte porte ses couleurs fonctionnelles de personnes et de zone.

### Bulles des lieux et des écoles
- **Bulle d'un lieu :** nom, type et adresse, puis une ligne par fait avec son icône (les
  horaires, ou ce que l'on sait d'une école) ; la précision ou la comparaison est en gris
  dessous. Les liens sont en bas, en vert, hauts de 44px.
- **« Écoles de secteur » :** une ligne par niveau. « La
  plus proche » remplace le niveau quand le secteur n'est pas connu : jamais l'un pour l'autre.
- **« Prix et énergie » :** le prix, puis l'énergie. Sur une ligne grise, la partie foncée est la moitié des ventes voisines, le trait
  leur milieu, et la maison encadrée le logement. Encre et gris seulement : ni rouge ni vert, ni
  les couleurs habituelles des étiquettes énergie. L'écart est toujours écrit en toutes lettres.
- **« Nos aides à l'achat » :** une ligne par
  aide, le montant à droite et une phrase en gris dessous ; un refus a toujours sa raison, sans
  rouge ni croix. Les aides sont rangées par ce que l'on peut en faire : pour ce logement, pas
  accessible, à chercher ailleurs.
- **Pas de note, d'étoile ni de couleur de jugement** sur une école. L'indice social est
  toujours accompagné de ce qu'il décrit.

### Logo
- **Style:** marque "pins + maison + itinéraire pointillé" en trait
  sur fond transparent : une épingle bleue, une jaune, la maison verte —
  `frontend/public/logo-mark.png` (large, header/`AuthLayout`) et
  `frontend/app/icon.png` (maison seule, trait épaissi pour la lisibilité en
  favicon 16-32px).
- **Usage:** accueil, `AuthLayout` et panneau de `/app`, toujours
  accompagné du wordmark texte "The Good Spot" (l'icône seule ne porte pas
  le nom).

### Carte d'exemple
- `ParisExample` remplace les illustrations : une carte dessinée de Paris avec la zone de
  Léa, celle de Karim et leur zone commune. Elle montre le produit au lieu de le décorer.
- En haut de l'accueil et à droite des pages de compte (bureau seulement).

### Accueil
- **La carte d'abord**, puis l'accroche et le bouton : dans une carte flottante sur ordinateur, dans
  la page qui remonte sur la carte sur mobile.
- **Montrer, pas décrire :** bleu et jaune font vert en trois dessins, la fiche d'une annonce telle
  que l'application la donne, deux ou trois trajets comparés. Les chiffres de l'exemple sont vrais.
- **Le vert en grand** ne sert qu'une fois, pour la dernière invitation.

### Compte
- **Se déconnecter** est en bas de « Notre projet », avec l'email du compte.
- **Pages de compte :** formulaire à gauche, carte d'exemple à droite. Google d'abord,
  puis email et mot de passe. Un seul champ mot de passe, avec un bouton pour l'afficher.
- **Email à ouvrir :** un écran à lui, avec l'adresse en gras, « Renvoyer l'email » et « Changer
  d'adresse ».

## 6. Do's and Don'ts

### Do:
- **Do** garder la carte comme élément visuellement dominant ; le chrome UI reste discret autour.
- **Do** réserver bleu et jaune aux deux personnes (The Blue + Yellow = Green Rule).
- **Do** confirmer toujours l'adresse résolue par géocodage à l'utilisateur, jamais laisser deviner si la saisie a été comprise.
- **Do** respecter `prefers-reduced-motion` sur toutes les transitions.

### Don't:
- **Don't** utiliser une palette beige/crème AI-cliché (tokens comme "cream", "sand", "parchment").
- **Don't** répéter des cartes UI identiques (icône + titre + texte) comme scaffolding par défaut.
- **Don't** utiliser de dégradé décoratif sur texte ou boutons.
- **Don't** ajouter d'ombre lourde ou de glassmorphism décoratif sur les composants du chrome.
- **Don't** viser un look dashboard analytics sombre/technique — ce n'est pas un outil pro pour experts.
