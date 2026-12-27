import * as turf from "@turf/turf";
import { isRecentOwner, type BuyerAnswers } from "./buyer";
import type { Home } from "./housing";
import { loadPlacesFile } from "./places";
import { distanceLabel } from "./pois";
import { parseAddress } from "./schools";
import { townKey } from "./street";

// The rules of the State and of Action Logement to buy a flat to live in. To check at least
// every January, when most ceilings change:
// - "Les aides financières au logement", Ministry of Housing, May 2026, tables 9 and 13 to 19;
// - https://www.service-public.gouv.fr/particuliers/vosdroits/F10871 for the PTZ, which has
//   31 500 € where the first one has 31 150 €;
// - https://www.actionlogement.fr/le-pret-accession;
// - https://bofip.impots.gouv.fr/bofip/3311-PGP, from § 106, for the registration fees.
export const RULES_DATE = "26 décembre 2026";

export type Zone = "Abis" | "A" | "B1" | "B2" | "C";
// The PTZ does not tell A bis from A.
type PtzZone = Exclude<Zone, "Abis">;

// Ceilings of income, for 1 person, 2, and so on.
const PTZ_INCOME: Record<PtzZone, number[]> = {
  A: [49_000, 73_500, 88_200, 102_900, 117_600, 132_300, 147_000, 161_700],
  B1: [34_500, 51_750, 62_100, 72_450, 82_800, 93_150, 103_500, 113_850],
  B2: [31_500, 47_250, 56_700, 66_150, 75_600, 85_050, 94_500, 103_950],
  C: [28_500, 42_750, 51_300, 59_850, 68_400, 76_950, 85_500, 94_050],
};

// The most of the price that counts, for 1 person, 2, up to 5 or more.
const PTZ_COST: Record<PtzZone, number[]> = {
  A: [150_000, 225_000, 270_000, 315_000, 360_000],
  B1: [135_000, 202_500, 243_000, 283_500, 324_000],
  B2: [110_000, 165_000, 198_000, 231_000, 264_000],
  C: [100_000, 150_000, 180_000, 210_000, 240_000],
};

// The income is divided by this, then compared with PTZ_BRACKETS.
const PTZ_FAMILY = [1, 1.5, 1.8, 2.1, 2.4];

const PTZ_BRACKETS: Record<PtzZone, number[]> = {
  A: [25_000, 31_000, 37_000],
  B1: [21_500, 26_000, 30_000],
  B2: [18_000, 22_500, 27_000],
  C: [15_000, 19_500, 24_000],
};

// For each bracket, with the last one for any higher income: which part of the cost is lent
// for a flat, how many times the other loans it can be at most, how long before paying back, and
// for how long. In years.
const PTZ_LOANS = [
  { share: 0.5, byOtherLoans: 1.25, waiting: 10, paying: 15 },
  { share: 0.4, byOtherLoans: 1, waiting: 8, paying: 12 },
  { share: 0.4, byOtherLoans: 1, waiting: 2, paying: 13 },
  { share: 0.2, byOtherLoans: 1, waiting: 0, paying: 10 },
];

// The price divided by this counts as an income, when it is more.
const PTZ_COST_BY_INCOME = 9;

// Which part of the whole cost the works must be at least, for an old flat.
const PTZ_WORKS = 0.25;

// Ceilings of income for 1 to 6 people, then what each other one adds.
type Ceilings = { upTo6: number[]; more: number };

const ACTION_LOGEMENT_INCOME: Record<Zone, Ceilings> = {
  Abis: { upTo6: [44_344, 66_276, 86_878, 103_727, 123_415, 138_874], more: 15_471 },
  A: { upTo6: [44_344, 66_276, 79_666, 95_427, 112_968, 127_122], more: 14_164 },
  B1: { upTo6: [36_144, 48_268, 58_043, 70_073, 82_432, 92_900], more: 10_364 },
  B2: { upTo6: [32_530, 43_439, 52_239, 63_066, 74_189, 83_611], more: 9_325 },
  C: { upTo6: [32_530, 43_439, 52_239, 63_066, 74_189, 83_611], more: 9_325 },
};

// For a "bail réel solidaire" and for the lower VAT.
const SOCIAL_OWNERSHIP_INCOME: Record<Zone, Ceilings> = {
  Abis: { upTo6: [38_844, 58_057, 76_105, 90_863, 108_107, 121_650], more: 13_557 },
  A: { upTo6: [38_844, 58_057, 76_105, 90_863, 108_107, 121_650], more: 13_557 },
  B1: { upTo6: [38_844, 58_057, 69_786, 83_594, 98_956, 111_359], more: 12_408 },
  B2: { upTo6: [33_771, 45_100, 54_235, 65_476, 77_023, 86_805], more: 9_683 },
  C: { upTo6: [33_771, 45_100, 54_235, 65_476, 77_023, 86_805], more: 9_683 },
};

// How far from a district the VAT can be lower, and further for some of them only.
const DISTRICT_METERS = 300;
const RENEWED_DISTRICT_METERS = 500;

// What a department can add to the registration fees, but not for a first home.
const ADDED_FEES = 0.005;

export type AidPlace = {
  zone: Zone;
  // To the nearest "quartier prioritaire". Null for an old flat, or when only the town is known.
  districtMeters: number | null;
};

export type Aid = {
  name: string;
  // For this housing, refused, or for another home.
  kind: "here" | "no" | "elsewhere";
  // An amount, or a word.
  value: string;
  isAmount?: boolean;
  details: string;
};

type Housing = { price: number | null; isNew: boolean };

export const PTZ_NAME = "Prêt à taux zéro (PTZ)";

const euros = (n: number) => `${Math.round(n).toLocaleString("fr-FR")}\u00a0€`;
const people = (n: number) => (n === 1 ? "1\u00a0personne" : `${n}\u00a0personnes`);
const atMost = (list: number[], count: number) => list[Math.min(count, list.length) - 1];

const ceilingOf = ({ upTo6, more }: Ceilings, count: number) =>
  atMost(upTo6, count) + Math.max(0, count - upTo6.length) * more;

const no = (name: string, details: string): Aid => ({ name, kind: "no", value: "non", details });

const tooMuch = (ceiling: number, count: number) =>
  `Vos revenus dépassent le plafond de ${euros(ceiling)} pour ${people(count)}.`;

const notOwnerFor = (years: number) =>
  `Il ne faut pas avoir été propriétaire de sa résidence principale ces ${years} dernières années.`;

const isFirstTimeBuyer = ({ lastOwned, isExempt }: BuyerAnswers) =>
  !isRecentOwner(lastOwned) || isExempt;

const ptzZone = (zone: Zone): PtzZone => (zone === "Abis" ? "A" : zone);

// The condition is only for those who borrow, not for all those who will live there:
// https://www.ecologie.gouv.fr/politiques-publiques/pret-taux-zero-ptz
const BORROW_ALONE =
  "Seuls ceux qui empruntent sont concernés : si l'un de vous peut emprunter seul, changez la réponse à « Qui empruntera ? ».";

function ptz(answers: BuyerAnswers, housing: Housing, zone: PtzZone): Aid {
  const { price, isNew } = housing;
  const name = PTZ_NAME;
  const count = answers.people;
  const ceiling = atMost(PTZ_INCOME[zone], count);
  if (!isFirstTimeBuyer(answers)) {
    const couldBorrowAlone =
      count > 1 &&
      !answers.isSingleBorrower &&
      ptz({ ...answers, lastOwned: "over_10_years" }, housing, zone).kind === "here";
    return no(name, couldBorrowAlone ? `${notOwnerFor(2)} ${BORROW_ALONE}` : notOwnerFor(2));
  }
  if (answers.income > ceiling) return no(name, tooMuch(ceiling, count));
  if (!isNew && (zone === "A" || zone === "B1")) {
    return no(
      name,
      "Dans cette ville, il ne finance que le neuf. Le budget 2027, pas encore en vigueur, prévoit de l'ouvrir à l'ancien avec travaux avant 35 ans."
    );
  }

  // With the least works, for an old flat.
  const cost = price === null ? null : isNew ? price : price / (1 - PTZ_WORKS);
  const costIncome = (cost ?? 0) / PTZ_COST_BY_INCOME;
  if (costIncome > ceiling) {
    return no(
      name,
      `Le coût total divisé par ${PTZ_COST_BY_INCOME} compte comme un revenu : ${euros(costIncome)} par an, pour un plafond de ${euros(ceiling)} à ${people(count)}.`
    );
  }

  const income = Math.max(answers.income, costIncome) / atMost(PTZ_FAMILY, count);
  const bracket = PTZ_BRACKETS[zone].findIndex((limit) => income <= limit);
  const { share, byOtherLoans, waiting, paying } = PTZ_LOANS.at(bracket)!;
  const isExact = isNew && cost !== null;
  const mostCost = atMost(PTZ_COST[zone], count);
  const shared = share * (isExact ? Math.min(cost, mostCost) : mostCost);
  // Both loans pay what the savings do not.
  const savings = isExact ? answers.savings : null;
  const borrowed = savings === null ? null : cost! - savings;
  if (borrowed !== null && borrowed <= 0) {
    return no(name, "Il complète un autre prêt, et votre apport couvre déjà le prix.");
  }
  const most = borrowed === null ? Infinity : (borrowed * byOtherLoans) / (1 + byOtherLoans);
  const amount = Math.min(shared, most);
  const monthly = `${euros(amount / (paying * 12))} par mois`;
  const payments = isExact ? monthly : "un remboursement";
  const times = byOtherLoans === 1 ? "" : "1,25 fois ";
  const sentences = [
    !isNew && "Avec des travaux d'au moins 25\u00a0% du coût total, pour une étiquette énergie D ou mieux.",
    isExact &&
      `${share * 100}\u00a0% du prix${cost > mostCost ? `, compté jusqu'à ${euros(mostCost)}` : ""}${
        most < shared ? `, mais pas plus que ${times}vos autres prêts : votre apport le limite` : ""
      }.`,
    "Sans intérêts.",
    waiting
      ? `Rien à rembourser pendant ${waiting} ans, puis ${payments} pendant ${paying} ans.`
      : `${isExact ? monthly : "Un remboursement"} pendant ${paying} ans.`,
    borrowed === null
      ? `Au plus ${times}le montant de vos autres prêts${
          isExact ? " : ajoutez votre apport pour le vérifier" : ""
        }.`
      : `${savings ? `Avec ${euros(savings)} d'apport` : "Sans apport"}, il resterait ${euros(borrowed - amount)} à emprunter.`,
    cost === null && "Ajoutez le prix du logement pour le montant exact.",
    // No official page tells which part of the price counts then.
    answers.isSingleBorrower &&
      "Si l'autre personne achète aussi sans emprunter, faites confirmer ce montant par la banque ou un conseiller ADIL.",
  ];
  return {
    name,
    kind: "here",
    value: `${isExact ? "" : "jusqu'à "}${euros(amount)}`,
    isAmount: true,
    details: sentences.filter(Boolean).join(" "),
  };
}

function actionLogement(answers: BuyerAnswers, { isNew }: Housing, zone: Zone): Aid {
  const name = "Prêt Action Logement";
  const ceiling = ceilingOf(ACTION_LOGEMENT_INCOME[zone], answers.people);
  if (!answers.isPrivateEmployee) {
    return no(name, "Il faut être salarié d'une entreprise privée non agricole d'au moins 10 salariés.");
  }
  if (answers.lastOwned !== "over_10_years") return no(name, notOwnerFor(10));
  if (answers.income > ceiling) return no(name, tooMuch(ceiling, answers.people));
  if (!isNew) {
    return no(name, "Dans l'ancien, seulement pour un logement vendu par un organisme HLM.");
  }
  return {
    name,
    kind: "here",
    value: `jusqu'à ${euros(30_000)}`,
    isAmount: true,
    details:
      "À 1\u00a0%. Sur 25 ans, 113\u00a0€ par mois sans l'assurance. Dans la limite du budget de l'organisme : demandez-le tôt.",
  };
}

function lowerVat({ income, people: count }: BuyerAnswers, { zone, districtMeters }: AidPlace): Aid {
  const name = "TVA à 5,5\u00a0%";
  const ceiling = ceilingOf(SOCIAL_OWNERSHIP_INCOME[zone], count);
  const rule = `Il faut être à moins de ${DISTRICT_METERS} m d'un quartier prioritaire.`;
  if (districtMeters !== null && districtMeters > RENEWED_DISTRICT_METERS) {
    return no(name, `${rule} Le plus proche est à ${distanceLabel(districtMeters)}.`);
  }
  if (income > ceiling) return no(name, tooMuch(ceiling, count));
  const saving = "Au lieu de 20\u00a0%, soit 12\u00a0% de moins sur le prix.";
  if (districtMeters === null) {
    const details = `${saving} ${rule} Précisez le lieu sur la fiche pour le savoir.`;
    return { name, kind: "here", value: "à vérifier", details };
  }
  return districtMeters <= DISTRICT_METERS
    ? {
        name,
        kind: "here",
        value: "possible",
        details: `${saving} Un quartier prioritaire est à moins de ${DISTRICT_METERS} m. Demandez au promoteur si le programme en profite.`,
      }
    : {
        name,
        kind: "here",
        value: "à vérifier",
        details: `${saving} Un quartier prioritaire est à ${distanceLabel(districtMeters)} : cela compte seulement s'il est en rénovation. Demandez au promoteur.`,
      };
}

function lowerFees(answers: BuyerAnswers, { price }: Housing): Aid {
  const name = "Frais de notaire réduits";
  if (!isFirstTimeBuyer(answers)) {
    const share = " En indivision, celui qui remplit cette condition en profite pour sa part.";
    return no(name, notOwnerFor(2) + (answers.people > 1 ? share : ""));
  }
  return {
    name,
    kind: "here",
    value: price === null ? "0,5\u00a0% du prix" : `jusqu'à ${euros(price * ADDED_FEES)}`,
    isAmount: price !== null,
    details:
      "Pour une première résidence principale, vous ne payez pas la hausse de 0,5\u00a0% que presque tous les départements ont votée. Dites-le au notaire." +
      // The fees are about who buys, not about who borrows.
      (answers.isSingleBorrower
        ? " Si l'autre achète aussi et a été propriétaire récemment, seulement pour votre part."
        : ""),
  };
}

function socialLoan({ income, people: count }: BuyerAnswers, zone: PtzZone): Aid {
  const name = "Prêt d'accession sociale (PAS)";
  const ceiling = atMost(PTZ_INCOME[zone], count);
  if (income > ceiling) return no(name, tooMuch(ceiling, count));
  return {
    name,
    kind: "here",
    value: "possible",
    details: "Un prêt principal au taux plafonné, avec des frais de dossier et de garantie réduits.",
  };
}

const TRANSFER: Aid = {
  name: "Transfert de votre PTZ",
  kind: "here",
  value: "à demander",
  details:
    "Si vous remboursez encore un prêt à taux zéro et vendez pour racheter, votre banque peut le reporter sur ce logement.",
};

const SAVINGS: Aid = {
  name: "Épargne salariale",
  kind: "here",
  value: "déblocable",
  details: "Si vous en avez : participation et PEE, sans attendre 5 ans et sans impôt sur le revenu.",
};

function landLease(answers: BuyerAnswers, zone: Zone): Aid {
  const { income, people: count } = answers;
  const name = "Bail réel solidaire (BRS)";
  const ceiling = ceilingOf(SOCIAL_OWNERSHIP_INCOME[zone], count);
  if (income > ceiling) return no(name, tooMuch(ceiling, count));
  return {
    name,
    kind: "elsewhere",
    value: "ouvert à vous",
    details:
      "Un logement souvent neuf, vendu moins cher car le terrain est loué. Le prix de revente est encadré." +
      (isFirstTimeBuyer(answers) && income <= atMost(PTZ_INCOME[ptzZone(zone)], count) ? " Cumulable avec le PTZ." : ""),
  };
}

function ownSocialHousing(answers: BuyerAnswers, zone: PtzZone): Aid {
  const hasPtz = isFirstTimeBuyer(answers) && answers.income <= atMost(PTZ_INCOME[zone], answers.people);
  return {
    name: "Votre logement social",
    kind: "elsewhere",
    value: "à demander",
    details: `Votre bailleur peut accepter de vous le vendre.${hasPtz ? " Vous auriez alors un PTZ jusqu'à 20\u00a0% du prix." : ""}`,
  };
}

const KINDS: Aid["kind"][] = ["here", "no", "elsewhere"];

// Those for the housing first, then those they cannot have.
export function aidsFor(answers: BuyerAnswers, housing: Housing, place: AidPlace): Aid[] {
  const { zone } = place;
  const aids = [
    !housing.isNew && lowerFees(answers, housing),
    ptz(answers, housing, ptzZone(zone)),
    answers.lastOwned === "still" && TRANSFER,
    actionLogement(answers, housing, zone),
    housing.isNew && lowerVat(answers, place),
    socialLoan(answers, ptzZone(zone)),
    SAVINGS,
    landLease(answers, zone),
    answers.isSocialTenant && ownSocialHousing(answers, ptzZone(zone)),
  ].filter((aid) => aid !== false);
  return aids.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind));
}

type District = { name: string; polygons: GeoJSON.Position[][][] };

// Null where the rules are not known: outside of Île-de-France.
export async function aidPlace(home: Home, isNew: boolean, isTownOnly = false): Promise<AidPlace | null> {
  const address = parseAddress(home.resolvedAddress);
  if (!address) return null;
  const zones = await loadPlacesFile<Record<string, Record<string, Zone>>>("zones");
  // Paris is a single town here.
  const town = address.department === "75" ? townKey("Paris") : address.town;
  const zone = zones[address.department]?.[town];
  if (!zone) return null;
  if (!isNew || isTownOnly) return { zone, districtMeters: null };
  const districts = await loadPlacesFile<District[]>("districts");
  const meters = districts.map(({ polygons }) =>
    turf.pointToPolygonDistance([home.lon, home.lat], turf.multiPolygon(polygons), { units: "meters" })
  );
  // Negative inside.
  return { zone, districtMeters: Math.max(0, Math.min(...meters)) };
}
