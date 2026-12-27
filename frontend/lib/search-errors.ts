import { travelSettings, type SavedWorkplaces } from "./sync";

type Field = "name1" | `${"address" | "minutes" | "modes" | "arrival"}${1 | 2}`;

// What to correct, by field.
export type SearchErrors = Partial<Record<Field, string>>;

const MAX_MINUTES = 60;

export function peopleErrors(search: SavedWorkplaces, isFirstNameRequired: boolean): SearchErrors {
  return {
    ...(isFirstNameRequired && !search.name1?.trim() && { name1: "Indiquez votre prénom." }),
    ...(!search.address1.trim() && { address1: "Indiquez votre lieu de travail." }),
    ...(!search.address2.trim() && { address2: "Indiquez son lieu de travail." }),
  };
}

function isDuration(text: string): boolean {
  const minutes = Number(text);
  return Number.isInteger(minutes) && minutes >= 1 && minutes <= MAX_MINUTES;
}

export function travelErrors(search: SavedWorkplaces): SearchErrors {
  const errors: SearchErrors = {};
  travelSettings(search)
    .slice(0, search.settings2 ? 2 : 1)
    .forEach(({ minutes, modes, arriveAt }, i) => {
      const n = (i + 1) as 1 | 2;
      if (!isDuration(minutes)) {
        errors[`minutes${n}`] = `Indiquez une durée de 1 à ${MAX_MINUTES} minutes.`;
      }
      if (!modes.length) errors[`modes${n}`] = "Choisissez au moins un moyen de transport.";
      if (modes.includes("transit") && !arriveAt) {
        errors[`arrival${n}`] = "Indiquez une heure d'arrivée.";
      }
    });
  return errors;
}
