import { PTZ_NAME, type Aid } from "./aids";
import type { PoiGroup } from "./api";
import { isTownOnly, type HousingMarker } from "./housing";
import type { HousingDetails } from "./housing-details";
import { isRide, RIDE_NAMES, transfersLabel, type Itinerary } from "./itinerary";
import { myPlaceLabel, type MyPlace } from "./my-places";
import type { Person } from "./people";
import { distanceLabel, nearestLabel, type NearestPlace } from "./pois";
import { isRent, priceByMeter, priceLabel, type AreaPrices } from "./prices";
import type { HomeSchools } from "./schools";

// What is known about a housing on one subject, in a line.
export type Fact = {
  // Only when it is not always the same.
  title?: string;
  value: string;
  more?: string;
  // They have to give or choose something first.
  isToDo?: boolean;
};

const inSentence = (label: string) =>
  label.startsWith("RER") ? label : label.charAt(0).toLowerCase() + label.slice(1);
const asSentence = (label: string) => label.charAt(0).toUpperCase() + label.slice(1);
const enumerate = (labels: string[]) => asSentence(labels.map(inSentence).join(", "));

// The first ones, then the others.
function listFact(labels: string[], first: number): Fact {
  const more = enumerate(labels.slice(first));
  return { value: enumerate(labels.slice(0, first)), ...(more && { more }) };
}

const MODES = { transit: "en transports", walk: "à pied", bicycle: "à vélo", drive: "en voiture" };

function meansOf({ mode, legs }: Itinerary): string {
  const names = [...new Set(legs.filter(isRide).map(({ kind }) => inSentence(RIDE_NAMES[kind])))];
  if (names.length < 2) return names[0] ?? MODES[mode];
  return `${names.slice(0, -1).join(", ")} et ${names.at(-1)}`;
}

// Each line in turn, to follow the trip.
export function routeOf({ mode, legs }: Itinerary): string {
  const rides = legs
    .filter(isRide)
    .map(({ kind, line }) => [inSentence(RIDE_NAMES[kind]), line].filter(Boolean).join(" "));
  return rides.join(" puis ") || MODES[mode];
}

const changesOf = ({ legs, transfers = 0 }: Itinerary) =>
  legs.some(isRide) ? inSentence(transfersLabel(transfers)) : null;

export function tripsFact(
  { itineraries, timesOutdated }: HousingMarker,
  people: [Person, Person]
): Fact {
  if (timesOutdated) return { value: "À recalculer avec vos nouveaux réglages" };
  const trips = itineraries.flatMap((trip, i) =>
    trip ? [{ who: people[i], means: meansOf(trip), changes: changesOf(trip) }] : []
  );
  if (!trips.length) return { value: "Itinéraires pas encore cherchés" };
  const [first, second] = trips;
  const isSame = first.means === second?.means;
  const means = isSame
    ? `${first.means} pour vous deux`
    : trips.map(({ who, means }) => `${means} pour ${who.inSentence}`).join(", ");
  const changes = trips.filter(({ changes }) => changes);
  const more =
    first.changes && first.changes === second?.changes
      ? asSentence(first.changes === "direct" ? "direct pour vous deux" : `${first.changes} chacun`)
      : changes.map(({ who, changes }) => `${who.label} : ${changes}`).join(", ");
  return { value: asSentence(means), ...(more && { more }) };
}

const byMeterLabel = (n: number) => `${n.toLocaleString("fr-FR", { maximumFractionDigits: 1 })}\u00a0€/m²`;

export const rentByMeter = (price: number, surface: number) => `${byMeterLabel(price / surface)} par mois`;

// What is around the centre of a town says nothing of a housing somewhere in it.
export const WAITING: Fact = { value: "Une fois le lieu plus précis" };

// `area` is null where the prices are not known.
export function priceFact(housing: HousingMarker, area: AreaPrices | null): Fact {
  const { price, surface } = housing.details;
  if (price === null && surface === null) {
    const value = housing.isNew ? "Étiquette connue à la livraison" : "Les étiquettes connues à cette adresse";
    return { title: "Énergie", value };
  }
  if (price === null) return { value: "Ajouter le prix", isToDo: true };
  if (surface === null) return { value: "Ajouter la surface", isToDo: true };
  if (isRent(housing.details)) return { value: rentByMeter(price, surface) };
  const byMeter = byMeterLabel(priceByMeter(price, surface));
  if (isTownOnly(housing)) return { value: byMeter, more: "Comparé une fois le lieu plus précis" };
  const compared = area && priceLabel(housing, area);
  if (compared) return { value: compared, more: byMeter };
  return { value: byMeter, ...(area && { more: "Trop peu de ventes voisines pour comparer" }) };
}

// `energy` is what is known of it, in a few words.
export function rentFact({ price, surface }: HousingDetails, energy: string | null): Fact {
  const title = "Loyer";
  if (price === null) return { title, value: "Ajouter le loyer", isToDo: true };
  if (surface === null) return { title, value: "Ajouter la surface", isToDo: true };
  return { title, value: rentByMeter(price, surface), ...(energy && { more: energy }) };
}

export function aidsFact(aids: Aid[]): Fact & { hasPtz: boolean } {
  const given = aids.filter(({ kind }) => kind === "here");
  const ptz = given.find(({ name }) => name === PTZ_NAME);
  const count = given.length - (ptz ? 1 : 0);
  const s = count > 1 ? "s" : "";
  const others = count ? `${count} autre${s} aide${s} possible${s}` : undefined;
  return {
    value: ptz ? `Prêt à taux zéro : ${ptz.value}` : "Pas de prêt à taux zéro",
    ...(others && { more: ptz ? `et ${others}` : others }),
    hasPtz: ptz !== undefined,
  };
}

export function schoolsFact({ maternelle, elementaire, college }: HomeSchools): Fact {
  const levels = [
    { name: "Maternelle", answer: maternelle },
    { name: "Élémentaire", answer: elementaire },
    { name: "Collège", answer: college },
  ];
  const labels = levels.flatMap(({ name, answer: { schools } }) =>
    schools.length ? [`${name} à ${distanceLabel(schools[0].meters)}`] : []
  );
  const isSector = levels.every(({ answer }) => answer.kind === "sector");
  return {
    title: isSector ? "Écoles de secteur" : "Écoles",
    ...(labels.length ? listFact(labels, 1) : { value: "Aucun établissement public connu" }),
  };
}

export function aroundFact(nearest: NearestPlace[], groups: PoiGroup[]): Fact {
  if (!groups.length) return { value: "Choisir ce qui compte pour vous", isToDo: true };
  if (!nearest.length) return { value: "Distances pas encore connues" };
  return listFact(nearest.map(nearestLabel), 2);
}

// `places` is null when they could not be loaded.
export function placesFact(places: MyPlace[] | null, housing: HousingMarker): Fact {
  if (!places) return { value: "Vos lieux n'ont pas pu être chargés" };
  if (!places.length) return { value: "Ajouter un endroit où vous allez souvent", isToDo: true };
  const [first, ...others] = places.map((place) => myPlaceLabel(place, housing));
  return {
    ...(isTownOnly(housing) && { title: "Nos lieux, depuis le centre" }),
    value: first,
    ...(others.length && { more: others.join(", ") }),
  };
}

export function listingFact({ notes, listingUrl }: HousingDetails): Fact {
  const site = listingUrl && new URL(listingUrl).hostname.replace(/^www\./, "");
  if (notes) return { value: notes.replace(/\s+/g, " "), ...(site && { more: site }) };
  if (site) return { value: site };
  return { value: "Ajouter le lien et vos notes", isToDo: true };
}
