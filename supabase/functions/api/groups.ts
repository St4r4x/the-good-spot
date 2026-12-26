// The types of places people can look for, and what each source calls them.
type Tags = Record<string, string | undefined>;

type Group = {
  // In OpenStreetMap: a key, its value (any, when left out) and more filters for the query.
  tags: [key: string, value?: string, filters?: string][];
  // In Geoapify. None when its categories cannot tell this group apart.
  categories: string[];
  // Places that match the above, but are something else.
  unless?: (tags: Tags) => boolean;
};

const sportsOf = ({ sport = "" }: Tags) => sport.split(";").map((name) => name.trim());
const forSport = (name: string) => `["sport"~"(^|;) *${name} *(;|$)"]`;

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
    tags: [["leisure", "park"], ["leisure", "garden", '["name"]']],
    categories: ["leisure.park"],
    unless: isPrivateGarden,
  },
  market: { tags: [["amenity", "marketplace"]], categories: ["commercial.marketplace"] },
  grocery: { tags: [["shop", "convenience"]], categories: ["commercial.convenience"] },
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
    tags: [["leisure", undefined, forSport("padel")]],
    categories: [],
    unless: (tags) => !sportsOf(tags).includes("padel"),
  },
  gym: {
    tags: [["leisure", "fitness_centre"]],
    categories: ["sport.fitness"],
    // Equipment outdoors.
    unless: (tags) => tags.leisure === "fitness_station",
  },
  pool: {
    tags: [
      ["leisure", "sports_centre", forSport("swimming")],
      // Most of these are in someone's garden.
      ["leisure", "swimming_pool", '["access"~"^(yes|public|permissive)$"]'],
    ],
    categories: [],
    unless: (tags) => tags.leisure === "sports_centre" && !sportsOf(tags).includes("swimming"),
  },
  // Every sport, padel and swimming included.
  sport: {
    tags: [["leisure", "pitch"], ["leisure", "sports_centre"]],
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
