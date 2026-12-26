// The types of places people can look for, and what each source calls them.
type Tags = Record<string, string | undefined>;

type Group = {
  // In OpenStreetMap: a key and its value (any, when left out).
  tags: [key: string, value?: string][];
  // In Geoapify. None when its categories cannot tell this group apart.
  categories: string[];
  // Places that match the above, but are something else.
  unless?: (tags: Tags) => boolean;
};

const sportsOf = ({ sport = "" }: Tags) => sport.split(";").map((name) => name.trim());

// Paddle tennis is another sport, which is not played here: contributors mean padel.
const isPadel = (tags: Tags) =>
  !tags.shop &&
  (sportsOf(tags).some((sport) => ["padel", "paddle_tennis"].includes(sport)) ||
    /\bpadel/i.test(tags.name ?? ""));

function isPool(tags: Tags): boolean {
  // One basin. Most of those that do not say who can enter are in someone's garden.
  if (tags.leisure === "swimming_pool") {
    return ["yes", "public", "permissive"].includes(tags.access ?? "");
  }
  return !tags.shop &&
    (tags.leisure === "water_park" || sportsOf(tags).includes("swimming") ||
      tags.leisure === "sports_centre" && /piscine/i.test(tags.name ?? ""));
}

// Contributors use amenity=kindergarten for a crèche as well as for an école maternelle.
const isMaternelle = (tags: Tags) =>
  tags["school:FR"] !== undefined || /maternelle/i.test(tags.name ?? "");

const isPrivateGarden = (tags: Tags) =>
  tags.leisure === "garden" &&
  (!tags.name || ["residential", "private", "community"].includes(tags["garden:type"] ?? ""));

const SPORT_CATEGORIES = [
  "sport.pitch",
  "sport.sports_centre",
  "sport.horse_riding",
  "activity.sport_club",
];
const FOOD_SHOP_CATEGORIES = [
  "commercial.food_and_drink.fruit_and_vegetable",
  "commercial.food_and_drink.butcher",
  "commercial.food_and_drink.cheese_and_dairy",
  "commercial.food_and_drink.seafood",
  "commercial.food_and_drink.deli",
];

const TABLE = {
  school: {
    tags: [["amenity", "school"], ["amenity", "kindergarten"]],
    categories: ["education.school"],
    unless: (tags) => tags.amenity === "kindergarten" && !isMaternelle(tags),
  },
  childcare: {
    tags: [["amenity", "childcare"], ["amenity", "kindergarten"]],
    categories: ["childcare"],
    unless: isMaternelle,
  },
  playground: { tags: [["leisure", "playground"]], categories: ["leisure.playground"] },
  parks: {
    tags: [["leisure", "park"], ["leisure", "garden"]],
    categories: ["leisure.park"],
    unless: isPrivateGarden,
  },
  market: { tags: [["amenity", "marketplace"]], categories: ["commercial.marketplace"] },
  grocery: {
    tags: [["shop", "convenience"]],
    categories: ["commercial.convenience"],
    unless: (tags) => tags.amenity === "fuel",
  },
  supermarket: { tags: [["shop", "supermarket"]], categories: ["commercial.supermarket"] },
  bakery: { tags: [["shop", "bakery"]], categories: ["commercial.food_and_drink.bakery"] },
  food_shop: {
    tags: [
      ["shop", "greengrocer"],
      ["shop", "butcher"],
      ["shop", "cheese"],
      ["shop", "seafood"],
      ["shop", "deli"],
    ],
    categories: FOOD_SHOP_CATEGORIES,
  },
  padel: {
    tags: [["leisure"], ["sport"]],
    categories: [],
    unless: (tags) => !isPadel(tags),
  },
  gym: {
    tags: [["leisure", "fitness_centre"]],
    categories: ["sport.fitness"],
    // Equipment outdoors.
    unless: (tags) => tags.leisure === "fitness_station",
  },
  pool: {
    tags: [["leisure"], ["sport"]],
    categories: [],
    unless: (tags) => !isPool(tags),
  },
  // Every sport, padel and swimming included.
  sport: {
    tags: [["leisure", "pitch"], ["leisure", "sports_centre"], ["leisure", "sports_hall"]],
    categories: SPORT_CATEGORIES,
  },
  health: {
    tags: [["amenity", "hospital"], ["amenity", "clinic"], ["amenity", "pharmacy"]],
    categories: ["healthcare.hospital", "healthcare.clinic_or_praxis", "healthcare.pharmacy"],
  },
  catering: {
    tags: [["amenity", "restaurant"], ["amenity", "cafe"], ["amenity", "bar"]],
    categories: ["catering.restaurant", "catering.cafe", "catering.bar"],
  },
  public_transport: {
    // Not stop_position, which is where vehicles stop: the same stops again.
    tags: [["public_transport", "platform"], ["public_transport", "station"]],
    categories: ["public_transport"],
  },
  culture: {
    tags: [["tourism", "museum"], ["amenity", "cinema"], ["tourism", "attraction"]],
    categories: [
      "entertainment.culture",
      "entertainment.museum",
      "entertainment.cinema",
      "tourism.sights",
    ],
  },
  // Only asked by pages opened before version 2.1.0.
  education: {
    tags: [["amenity", "school"], ["amenity", "childcare"], ["amenity", "kindergarten"]],
    categories: ["education.school", "childcare"],
  },
  commerce: {
    tags: [["shop", "supermarket"], ["shop", "convenience"], ["amenity", "marketplace"]],
    categories: ["commercial.supermarket", "commercial.convenience", "commercial.marketplace"],
  },
} satisfies Record<string, Group>;

export type PoiGroup = keyof typeof TABLE;
export const GROUPS: Record<PoiGroup, Group> = TABLE;
export const OLD_GROUPS: PoiGroup[] = ["education", "commerce"];

const isOf = (group: PoiGroup, tags: Tags) =>
  !["private", "no"].includes(tags.access ?? "") && !GROUPS[group].unless?.(tags);

// A place can be in several of them: a sports centre with a pool and padel courts.
export function groupsOfTags(tags: Tags, among: PoiGroup[]): PoiGroup[] {
  return among.filter((group) =>
    isOf(group, tags) &&
    GROUPS[group].tags.some(([key, value]) => value ? tags[key] === value : key in tags)
  );
}

export function groupsOfCategories(
  categories: string[],
  tags: Tags,
  among: PoiGroup[],
): PoiGroup[] {
  return among.filter((group) =>
    isOf(group, tags) && GROUPS[group].categories.some((name) => categories.includes(name))
  );
}
