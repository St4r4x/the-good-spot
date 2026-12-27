# Les questions sur les aides, une à la fois et au bon moment

Deuxième étape du nouveau parcours, d'après la maquette validée.

## Le besoin

- Les questions étaient au bout de la fiche, derrière une ligne parmi sept : on ne savait ni qu'il y
  en avait, ni ce qu'elles apportaient.
- Elles arrivaient toutes ensemble, sur un long formulaire, avec des explications en petit.
- Pour changer un seul revenu, il fallait repasser par tout le formulaire.

## Au bon moment

La fiche d'un logement à vendre pose la question « Quelles aides pour acheter ce logement ? » **dès
que son prix est connu** : c'est là que la réponse sert, et le prix est la moitié du calcul.

- Le bloc prend la place de la ligne « Aides » tant que les questions n'ont pas de réponse.
- **« Plus tard » le retire pour de bon** sur cet appareil. La ligne « Trouver nos aides » le remplace,
  et « Notre projet » garde la sienne.
- Il n'est pas montré pour une location, hors d'Île-de-France, ni sans prix.

## Une question par écran

| Question | Demandée |
|---|---|
| Combien serez-vous dans le logement ? | toujours |
| Avez-vous été propriétaires de votre résidence principale ? | toujours |
| Êtes-vous dans l'un de ces cas ? (usufruit, invalidité, catastrophe) | propriétaires depuis moins de 2 ans |
| Quels sont vos revenus ? | toujours |
| L'un de vous est-il salarié d'une entreprise privée ? | toujours |
| Louez-vous un logement social ? | toujours |

- **Tout l'écran sur un téléphone**, sans la barre du bas ; dans le panneau sur un ordinateur.
- **La réponse sur la propriété dit elle-même ce qui compte** : « Vendu ou quitté depuis moins de
  2 ans », au lieu d'une phrase à l'envers et de son explication.
- **Chaque question a son adresse** (`#logements/<id>/aides/revenus`) : le bouton Retour du téléphone
  revient à la question d'avant. « Fermer » et la dernière question sortent d'un coup, sans laisser
  les questions derrière elles dans l'historique.
- **Les réponses déjà données sont gardées** si l'on ferme, ou si le téléphone ferme l'application
  pendant que l'on cherche son avis d'impôt. Elles restent dans l'onglet (`sessionStorage`) jusqu'à
  la dernière, puis vont dans le compte. Se déconnecter les efface.

## Changer une réponse

« Modifier » ouvre la liste des réponses, une par ligne. En toucher une n'ouvre qu'elle. Dire que l'on
a été propriétaire récemment pose aussi la question des exceptions. « Effacer nos réponses » est
sous la liste.

Depuis un logement, la liste s'ouvre par-dessus ses aides et y revient. Depuis « Notre projet », elle est
la page elle-même : il n'y a pas de montant à y montrer.

## Écarté

- **Passer seul à la question suivante** dès que l'on touche une réponse : au clavier, les flèches
  choisissent en se déplaçant, et une erreur obligerait à revenir.
- **Enregistrer chaque réponse dans le compte** au fur et à mesure : la table n'accepte que des
  réponses complètes, et des aides calculées sur la moitié des réponses seraient fausses.
