# Ajouter une annonce par son lien Bien'ici

Troisième étape du nouveau parcours, d'après la maquette validée.

## Le besoin

Pour tester une annonce, il fallait en recopier l'adresse, puis le prix, la surface et le lien. Or une
annonce ne donne presque jamais l'adresse.

## Ce qui est lu

Coller le lien (ou tout le message de « Partager ») suffit. Le navigateur demande **cette seule annonce**
à Bien'ici et n'en garde que :

| Gardé | Pourquoi |
|---|---|
| prix, surface, neuf ou ancien | le prix du marché et les aides en dépendent |
| position, telle que Bien'ici la floute | les trajets, les écoles, ce qu'il y a autour |
| lien | pour retourner à l'annonce |

Ni photo, ni description, ni agence. Rien n'est lu sans que la personne ait donné le lien, et une
annonce déjà ajoutée s'ouvre sans être relue.

**Limite connue** : cette lecture n'est pas un service officiel, et les conditions de Bien'ici demandent
un accord pour réutiliser leur contenu. Elle peut s'arrêter à tout moment. Aucun contournement : si elle
échoue, le site demande l'adresse et garde le lien.

## Du point à l'adresse

- Bien'ici donne un disque (souvent 50 m) ou, pour d'autres annonces, seulement la ville.
- Jusqu'à 500 m, l'IGN donne l'adresse la plus proche du centre. Le logement s'appelle alors « Près du
  5 Rue Daguerre », avec « Lieu donné à 50 m près » et **« Préciser »** pour donner la vraie.
- Au-delà, ou sans position, le site demande une adresse. Ce que dit l'annonce est gardé.
- Les étiquettes énergie sont celles d'un immeuble précis : elles attendent la vraie adresse.
- Les trajets partent de l'adresse retenue, comme avant : le serveur ne change pas.

## Les écrans

1. **Tester un logement** : un seul champ, « Lien ou adresse de l'annonce ». Un lien d'un autre site est
   gardé, et l'adresse demandée.
2. **La fiche** s'ouvre sur « D'après l'annonce » : prix, surface et neuf ou ancien, déjà enregistrés, à
   vérifier. Le prix du marché et les aides arrivent une fois vérifiés.
3. **Depuis le bouton Partager d'un téléphone Android**, une fois l'application installée : The Good Spot
   est dans la liste, et le test part tout seul. Ce qui est partagé attend la connexion s'il le faut.
   Les iPhone ne le permettent pas à un site : on y colle le lien.

## Écarté

- **Lire l'annonce depuis le serveur** : ce serait lui qui consulterait Bien'ici pour tout le monde. Ici,
  chacun lit une annonce qu'il a déjà ouverte.
- **Remplir sans enregistrer** : fermer l'application juste après le partage aurait tout perdu.
- **Lire d'autres sites** : ils bloquent la lecture, ou leurs conditions l'interdisent plus nettement.
