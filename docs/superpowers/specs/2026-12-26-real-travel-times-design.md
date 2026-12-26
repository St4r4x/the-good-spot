# Design : trajets aux vrais horaires

Date : 2026-12-26 · Statut : approuvé

## Problème

- L'offre gratuite de Geoapify annonce des zones de 15 min maximum ; le site en
  propose jusqu'à 60.
- Rien ne confirme que ses trajets en transports suivent les vrais horaires.
- Une durée seule ne dit pas comment on y va : quelle ligne, combien de
  correspondances.

## Sources

| Moyen | Source | Secours |
|---|---|---|
| Transports | [Transitous](https://transitous.org/api/), horaires officiels | Geoapify |
| Marche, voiture | [IGN, Géoplateforme](https://geoservices.ign.fr/services-geoplateforme-itineraire) | Geoapify |
| Vélo | Geoapify (l'IGN n'a pas de profil vélo) | aucun |

Les adresses et les lieux restent chez Geoapify. Aucune nouvelle clé.

**Conditions de Transitous :** projet open source et non commercial, en-tête
`User-Agent` avec un contact, lien vers leurs sources, 720 requêtes par jour au
plus sans accord. D'où : licence MIT, l'adresse publique du dépôt comme contact,
une mention sur la carte, un plafond de 700 requêtes par jour dans le code, et
les zones déjà calculées gardées en mémoire.

Écartés : Île-de-France Mobilités (10 zones par mois), TravelTime (évaluation
seulement), openrouteservice (une clé de plus, pour le vélo seul).

## Heure d'arrivée

- Champ « Arriver au travail à », 9 h par défaut, visible quand les transports
  sont choisis. Il fait partie des réglages de chacun : un seul champ tant qu'ils
  sont communs, un par personne sinon.
- Le jour est un mardi ordinaire : le prochain, hors jours fériés et hors
  semaine de Noël.
- Changer l'heure rend les trajets déjà calculés anciens, comme changer d'adresse.

## Zone en transports

Transitous donne le temps depuis chaque arrêt. La zone réunit, autour de chaque
arrêt, ce qu'on atteint à pied dans le temps restant (15 min de marche au plus,
60 m par minute à vol d'oiseau).

Ce temps compte l'attente entre l'arrivée et l'heure demandée. Avec une seule
heure, la zone est trop petite là où les passages sont rares : 4 min en moyenne
autour de Massy. On demande donc aussi 10 min plus tôt et on garde le meilleur.

## Itinéraires

- **Liste :** sous chaque durée, les lignes à prendre et les correspondances. À
  vélo, à pied ou en voiture : le moyen de transport.
- **Fiche ouverte :** heures de départ et d'arrivée, puis chaque étape avec sa
  durée. Couleurs officielles des lignes, toujours avec leur mode écrit.
- Le trajet retenu est le plus court parmi ceux qui arrivent dans l'heure
  précédant l'heure demandée ; à durée égale, celui qui a le moins de
  correspondances.
- L'itinéraire est enregistré avec le logement. Un logement testé avant cette
  version garde sa durée et propose « Recalculer ».

Alternative écartée : les lignes dans la fiche seulement, ce qui oblige à ouvrir
chaque logement pour comparer.

## « Dans la zone »

Le contour de la zone est exact à quelques minutes près, un itinéraire l'est à la
minute. Le verdict d'un logement suit donc ses deux durées, et non le contour,
sauf quand ces durées sont anciennes.

## Quand une source ne répond pas

Geoapify prend le relais. Pour les transports, la page dit que la zone est
estimée sans les horaires, et l'itinéraire est marqué comme indisponible.

## Données

Migration `0006_travel_times.sql` : `arrive_at` et `arrive_at2` dans
`workplaces`, `trip1` et `trip2` dans `housing_searches`. À appliquer **avant** de
mettre la version en ligne, sinon l'enregistrement d'une recherche échoue.

## Hors scope

Trajet dessiné sur la carte, trajet du soir, bouchons, retards en temps réel.
