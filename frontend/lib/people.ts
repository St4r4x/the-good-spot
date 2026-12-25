import type { SavedWorkplaces } from "./sync";

export type Person = {
  // "Léa", or "Lieu 1" when no name was given.
  label: string;
  // Same, inside a sentence: "Léa" or "le lieu 1".
  inSentence: string;
  // What fits in a badge. Never the same for both people, so that colour is
  // not the only difference.
  initial: string;
};

export function peopleOf(saved: Pick<SavedWorkplaces, "name1" | "name2">): [Person, Person] {
  const names = [saved.name1, saved.name2].map((name) => name?.trim() ?? "");
  const initials = names.map((name) => [...name].slice(0, 1).join("").toUpperCase());
  const sameInitial = initials[0] === initials[1];
  const person = (i: 0 | 1): Person => ({
    label: names[i] || `Lieu ${i + 1}`,
    inSentence: names[i] || `le lieu ${i + 1}`,
    initial: names[i] && !sameInitial ? initials[i] : String(i + 1),
  });
  return [person(0), person(1)];
}

// "10 Rue de Rivoli, 75001 Paris, France" → "10 Rue de Rivoli"
export function shortAddress(address: string): string {
  return address.split(",")[0].trim();
}
