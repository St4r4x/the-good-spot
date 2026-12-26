// Files write the same street in many ways: "Rue de l'Église", "R DE L EGLISE".
const FULL_WORDS: Record<string, string> = {
  all: "allee",
  av: "avenue",
  ave: "avenue",
  bd: "boulevard",
  bld: "boulevard",
  che: "chemin",
  crs: "cours",
  dr: "docteur",
  gal: "general",
  imp: "impasse",
  mal: "marechal",
  pas: "passage",
  pdt: "president",
  pl: "place",
  prof: "professeur",
  r: "rue",
  res: "residence",
  rte: "route",
  sq: "square",
  st: "saint",
  ste: "sainte",
};
const SMALL_WORDS = new Set("a au aux d de des du en et l la le les".split(" "));

// The words that tell a street, a town or a school from another.
export function words(text: string): string[] {
  return text
    .replace(/œ/gi, "oe")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => FULL_WORDS[word] ?? word)
    .filter((word) => !SMALL_WORDS.has(word));
}

export const streetKey = (text: string) => words(text).join(" ");

// Each arrondissement of Paris is a town: "PARIS 4E  ARRONDISSEMENT" is "paris 4".
export const townKey = (text: string) => streetKey(text).replace(/^(paris \d+)er?( arrondissement)?$/, "$1");
