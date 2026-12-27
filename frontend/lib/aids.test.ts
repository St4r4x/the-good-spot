import { beforeEach, describe, expect, it, vi } from "vitest";
import { aidPlace, aidsFor, type AidPlace, type Zone } from "./aids";
import type { BuyerAnswers } from "./buyer";
import { loadPlacesFile } from "./places";

vi.mock("./places", () => ({ loadPlacesFile: vi.fn() }));

const COUPLE: BuyerAnswers = {
  people: 2,
  isSingleBorrower: false,
  lastOwned: "over_10_years",
  isExempt: false,
  income: 55_000,
  savings: null,
  isPrivateEmployee: true,
  isSocialTenant: false,
};
const PLACE: AidPlace = { zone: "Abis", districtMeters: 1676 };

type Options = { price?: number | null; isNew?: boolean; place?: Partial<AidPlace>; answers?: Partial<BuyerAnswers> };

// Numbers are written with narrow spaces.
const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

function aids({ price = 420_000, isNew = true, place, answers }: Options = {}) {
  return aidsFor({ ...COUPLE, ...answers }, { price, isNew }, { ...PLACE, ...place }).map((aid) => ({
    ...aid,
    name: plain(aid.name),
    value: plain(aid.value),
    details: plain(aid.details),
  }));
}
const aid = (name: string, options?: Options) => aids(options).find((a) => a.name.startsWith(name));
const ptz = (options?: Options) => aid("Prêt à taux zéro", options)!;
const inZone = (zone: Zone, options: Options = {}) => ptz({ ...options, place: { zone } });

describe("the PTZ of a new flat", () => {
  it("is a share of the price, up to a limit, paid back later", () => {
    expect(ptz()).toMatchObject({ kind: "here", value: "90 000 €" });
    expect(ptz().details).toBe(
      "40 % du prix, compté jusqu'à 225 000 €. Sans intérêts. Rien à rembourser pendant 2 ans, puis 577 € par mois pendant 13 ans. Au plus le montant de vos autres prêts : ajoutez votre apport pour le vérifier."
    );
    expect(ptz({ price: 200_000 }).details).toMatch(/^40 % du prix\. Sans intérêts\./);
    expect(ptz({ price: 200_000 }).value).toBe("80 000 €");
  });

  it("depends on the income by person", () => {
    const value = (income: number, people = 1) => ptz({ price: 200_000, answers: { income, people } }).value;
    expect(value(25_000)).toBe("75 000 €");
    expect(value(25_001)).toBe("60 000 €");
    expect(value(31_001)).toBe("60 000 €");
    expect(value(37_001)).toBe("30 000 €");
    expect(value(49_000)).toBe("30 000 €");
    expect(value(49_001)).toBe("non");
    // 60 000 € for 5 people or more count as 25 000 € for one.
    expect(value(60_000, 5)).toBe("100 000 €");
    // Above the last share, but still under the limit of a large family.
    expect(value(161_700, 8)).toBe("40 000 €");
    expect(value(161_701, 8)).toBe("non");
    expect(ptz({ price: null, answers: { income: 117_600, people: 8 } }).value).toBe("jusqu'à 72 000 €");
  });

  it("says how it is paid back for each income", () => {
    const details = (income: number) => ptz({ price: 150_000, answers: { income, people: 1 } }).details;
    expect(details(20_000)).toContain("Rien à rembourser pendant 10 ans, puis 417 € par mois pendant 15 ans. Au plus 1,25 fois");
    expect(details(30_000)).toContain("Rien à rembourser pendant 8 ans, puis 417 € par mois pendant 12 ans.");
    expect(details(45_000)).toContain("Sans intérêts. 250 € par mois pendant 10 ans.");
  });

  it("counts the price divided by 9 as an income, when it is more", () => {
    // 60 000 € instead of 40 000 €.
    expect(ptz({ price: 540_000, answers: { income: 40_000 } }).value).toBe("45 000 €");
    expect(ptz({ price: 720_000 })).toMatchObject({ kind: "no", value: "non" });
    expect(ptz({ price: 720_000 }).details).toBe(
      "Le coût total divisé par 9 compte comme un revenu : 80 000 € par an, pour un plafond de 73 500 € à 2 personnes."
    );
  });

  it("gives the most it can be before the price is known", () => {
    expect(ptz({ price: null })).toMatchObject({ value: "jusqu'à 90 000 €" });
    expect(ptz({ price: null }).details).toContain("Ajoutez le prix du logement pour le montant exact.");
  });

  it("tells what is left to borrow after the savings", () => {
    const details = (savings: number) => ptz({ answers: { savings } }).details;
    expect(ptz({ answers: { savings: 100_000 } }).value).toBe("90 000 €");
    expect(details(100_000)).toMatch(/Avec 100 000 € d'apport, il resterait 230 000 € à emprunter\.$/);
    expect(details(0)).toMatch(/Sans apport, il resterait 330 000 € à emprunter\.$/);
    expect(details(0)).not.toContain("Au plus");
  });

  it("is not more than the other loans, which the savings make smaller", () => {
    // 420 000 = 260 000 of savings, and two loans of 80 000.
    expect(ptz({ answers: { savings: 260_000 } })).toMatchObject({ value: "80 000 €" });
    expect(ptz({ answers: { savings: 260_000 } }).details).toBe(
      "40 % du prix, compté jusqu'à 225 000 €, mais pas plus que vos autres prêts : votre apport le limite. Sans intérêts. Rien à rembourser pendant 2 ans, puis 513 € par mois pendant 13 ans. Avec 260 000 € d'apport, il resterait 80 000 € à emprunter."
    );
    expect(ptz({ answers: { savings: 240_000 } }).value).toBe("90 000 €");
    expect(ptz({ answers: { savings: 420_000 } })).toMatchObject({
      kind: "no",
      details: "Il complète un autre prêt, et votre apport couvre déjà le prix.",
    });
  });

  it("can be a quarter more than the other loans with the lowest income", () => {
    // The example of service-public.gouv.fr: 50 000 € with at most 10 000 € of savings.
    const value = (savings: number) =>
      ptz({ price: 100_000, answers: { income: 20_000, people: 1, savings } }).value;
    expect(value(10_000)).toBe("50 000 €");
    expect(value(19_000)).toBe("45 000 €");
  });

  it("does not count the savings before the price is known", () => {
    expect(ptz({ price: null, answers: { savings: 400_000 } })).toMatchObject({ value: "jusqu'à 90 000 €" });
    expect(ptz({ price: null, answers: { savings: 400_000 } }).details).toContain(
      "Au plus le montant de vos autres prêts. Ajoutez le prix"
    );
  });

  it("tells someone who borrows alone what to have confirmed", () => {
    const confirm = "Si l'autre personne achète aussi sans emprunter, faites confirmer ce montant par la banque";
    expect(ptz({ answers: { isSingleBorrower: true } }).details).toContain(confirm);
    expect(ptz({}).details).not.toContain("sans emprunter");
  });

  it("changes with the zone", () => {
    const big = { price: 600_000, answers: { income: 0, people: 1 } };
    expect(inZone("A", { answers: { income: 73_500 } }).value).toBe("45 000 €");
    expect(inZone("B1", { answers: { income: 51_751 } }).details).toBe(
      "Vos revenus dépassent le plafond de 51 750 € pour 2 personnes."
    );
    expect(inZone("B2", { price: 270_000, answers: { income: 31_500, people: 1 } }).value).toBe("22 000 €");
    expect(inZone("C", { price: 135_000, answers: { income: 15_000, people: 1 } }).value).toBe("50 000 €");
    expect(inZone("C", big).value).toBe("non");
  });

  it("is not for those who owned their home in the last two years, unless exempt", () => {
    expect(ptz({ answers: { lastOwned: "over_2_years" } }).kind).toBe("here");
    for (const lastOwned of ["recently", "still"] as const) {
      expect(ptz({ answers: { lastOwned } })).toMatchObject({
        kind: "no",
        details: expect.stringContaining(
          "Il ne faut pas avoir été propriétaire de sa résidence principale ces 2 dernières années."
        ),
      });
      expect(ptz({ answers: { lastOwned, isExempt: true } }).kind).toBe("here");
    }
  });
});

describe("the PTZ of an old flat", () => {
  it("is only where housing is easier to find, with works", () => {
    expect(ptz({ isNew: false })).toMatchObject({ kind: "no", value: "non" });
    expect(ptz({ isNew: false }).details).toContain("Dans cette ville, il ne finance que le neuf.");
    expect(inZone("B1", { isNew: false }).kind).toBe("no");
    const withWorks = inZone("B2", { isNew: false, price: 150_000, answers: { income: 40_000 } });
    expect(withWorks).toMatchObject({ kind: "here", value: "jusqu'à 66 000 €" });
    expect(withWorks.details).toContain("Avec des travaux d'au moins 25 % du coût total");
  });

  it("is said to be refused for the income first, wherever it is", () => {
    expect(ptz({ isNew: false, answers: { income: 90_000 } }).details).toContain("dépassent le plafond");
  });
});

describe("the other aids", () => {
  it("lists what a couple can have for a new flat, then what it cannot", () => {
    expect(aids().map(({ name, kind, value }) => [name, kind, value])).toEqual([
      ["Prêt à taux zéro (PTZ)", "here", "90 000 €"],
      ["Prêt Action Logement", "here", "jusqu'à 30 000 €"],
      ["Prêt d'accession sociale (PAS)", "here", "possible"],
      ["Épargne salariale", "here", "déblocable"],
      ["TVA à 5,5 %", "no", "non"],
      ["Bail réel solidaire (BRS)", "elsewhere", "ouvert à vous"],
    ]);
  });

  it("lists others for an old one", () => {
    expect(aids({ isNew: false, price: 330_000 }).map(({ name, kind, value }) => [name, kind, value])).toEqual([
      ["Frais de notaire réduits", "here", "jusqu'à 1 650 €"],
      ["Prêt d'accession sociale (PAS)", "here", "possible"],
      ["Épargne salariale", "here", "déblocable"],
      ["Prêt à taux zéro (PTZ)", "no", "non"],
      ["Prêt Action Logement", "no", "non"],
      ["Bail réel solidaire (BRS)", "elsewhere", "ouvert à vous"],
    ]);
  });

  it("gives the loan of Action Logement to some employees", () => {
    const loan = (answers: Partial<BuyerAnswers>, zone: Zone = "Abis") =>
      aid("Prêt Action Logement", { answers, place: { zone } })!;
    expect(loan({}).details).toContain("À 1 %. Sur 25 ans, 113 € par mois sans l'assurance.");
    expect(loan({ isPrivateEmployee: false }).details).toContain("au moins 10 salariés");
    expect(loan({ lastOwned: "over_2_years" }).details).toContain("ces 10 dernières années");
    expect(loan({ income: 66_276 }).kind).toBe("here");
    expect(loan({ income: 66_277 }).details).toBe("Vos revenus dépassent le plafond de 66 276 € pour 2 personnes.");
    // From here, Paris and its neighbours have another ceiling than the rest of the zone.
    expect(loan({ income: 80_000, people: 3 }, "A").kind).toBe("no");
    expect(loan({ income: 80_000, people: 3 }).kind).toBe("here");
    // 138 874 € for 6 people, and 15 471 € for each other one.
    expect(loan({ income: 154_345, people: 7 }).kind).toBe("here");
    expect(loan({ income: 154_346, people: 7 }).details).toContain("154 345 € pour 7 personnes");
  });

  it("gives a lower VAT near some districts", () => {
    const vat = (districtMeters: number | null, answers: Partial<BuyerAnswers> = {}) =>
      aid("TVA", { place: { districtMeters }, answers })!;
    expect(vat(1676).details).toBe(
      "Il faut être à moins de 300 m d'un quartier prioritaire. Le plus proche est à 1,7 km."
    );
    expect(vat(300)).toMatchObject({ kind: "here", value: "possible" });
    expect(vat(0).kind).toBe("here");
    expect(vat(420)).toMatchObject({ kind: "here", value: "à vérifier" });
    expect(vat(501).kind).toBe("no");
    expect(vat(100, { income: 58_058 }).details).toContain("58 057 €");
    // Only the town is known.
    expect(vat(null)).toMatchObject({ kind: "here", value: "à vérifier" });
    expect(vat(null).details).toContain("Précisez le lieu");
  });

  it("tells when the income is too high for the other homes", () => {
    expect(aid("Bail réel solidaire", { answers: { income: 58_058 } })).toMatchObject({ kind: "no", value: "non" });
    expect(aid("Prêt d'accession sociale", { answers: { income: 73_501 } })?.kind).toBe("no");
  });

  it("tells a couple that only those who borrow must not be owners", () => {
    const details = (options: Options) => aid("Prêt à taux zéro", options)!.details;
    const alone = "si l'un de vous peut emprunter seul, changez la réponse à « Qui empruntera ? »";
    expect(details({ answers: { lastOwned: "still", people: 2 } })).toContain(alone);
    expect(details({ answers: { lastOwned: "still", people: 1 } })).not.toContain(alone);
    expect(details({ answers: { lastOwned: "still", isSingleBorrower: true } })).not.toContain(alone);
    // It would not help them.
    expect(details({ isNew: false, answers: { lastOwned: "still", people: 2 } })).not.toContain(alone);
    expect(details({ answers: { lastOwned: "still", people: 2, income: 500_000 } })).not.toContain(alone);
  });

  it("adds the PTZ to a shared lease only for those who can have one", () => {
    const lease = (answers: Partial<BuyerAnswers>) => aid("Bail réel solidaire", { answers })!.details;
    expect(lease({})).toContain("Cumulable avec le PTZ.");
    expect(lease({ lastOwned: "still" })).not.toContain("PTZ");
    expect(lease({ lastOwned: "still", isExempt: true })).toContain("Cumulable avec le PTZ.");
  });

  it("does not promise lower fees to someone who owned their home recently", () => {
    const fees = (answers: Partial<BuyerAnswers>) => aid("Frais de notaire", { isNew: false, answers });
    expect(fees({ lastOwned: "over_2_years" })?.kind).toBe("here");
    expect(fees({ lastOwned: "recently" })?.kind).toBe("no");
    expect(fees({ lastOwned: "recently", isExempt: true })?.kind).toBe("here");
    const share = "En indivision, celui qui remplit cette condition en profite pour sa part.";
    expect(fees({ lastOwned: "still", people: 2 })?.details).toContain(share);
    expect(fees({ lastOwned: "still", people: 1 })?.details).not.toContain(share);
    expect(aid("Frais de notaire", { isNew: false, price: null })?.value).toBe("0,5 % du prix");
    // The one who does not borrow can be a buyer too.
    const each = "Si l'autre achète aussi et a été propriétaire récemment, seulement pour votre part.";
    expect(fees({ isSingleBorrower: true })?.details).toContain(each);
    expect(fees({ isSingleBorrower: false })?.details).not.toContain(each);
  });

  it("lists what is left to those who still own their home", () => {
    const still = { answers: { lastOwned: "still" } } as const;
    const kinds = (options: Options) =>
      Object.groupBy(aids(options), ({ kind }) => kind) as Record<string, { name: string }[]>;
    const names = (list: { name: string }[]) => list.map(({ name }) => name);
    expect(names(kinds({ ...still, place: { districtMeters: 100 } }).here)).toEqual([
      "Transfert de votre PTZ",
      "TVA à 5,5 %",
      "Prêt d'accession sociale (PAS)",
      "Épargne salariale",
    ]);
    expect(names(kinds({ ...still, isNew: false }).no)).toEqual([
      "Frais de notaire réduits",
      "Prêt à taux zéro (PTZ)",
      "Prêt Action Logement",
    ]);
    expect(aid("Transfert", { answers: { lastOwned: "recently" } })).toBeUndefined();
  });

  it("tells social tenants that they can buy theirs", () => {
    const own = aid("Votre logement social", { answers: { isSocialTenant: true } });
    expect(own).toMatchObject({ kind: "elsewhere", value: "à demander" });
    expect(own?.details).toContain("PTZ jusqu'à 20 % du prix");
    const without = aid("Votre logement social", { answers: { isSocialTenant: true, income: 90_000 } });
    expect(without?.details).not.toContain("PTZ");
  });
});

describe("aidPlace", () => {
  const HOME = { lat: 48.85, lon: 2.25, resolvedAddress: "7 Rue du Lac, 92999 Ville-lès-Prés, France" };
  const square = (lon: number) => [
    [[lon, 48.849], [lon + 0.01, 48.849], [lon + 0.01, 48.851], [lon, 48.851], [lon, 48.849]],
  ];

  beforeEach(() => {
    vi.clearAllMocks();
    const files: Record<string, unknown> = {
      zones: { "75": { paris: "Abis" }, "92": { "ville pres": "B1" } },
      districts: [
        { name: "Loin", polygons: [square(2.4)] },
        { name: "Près", polygons: [square(2.255)] },
      ],
    };
    vi.mocked(loadPlacesFile).mockImplementation(async (name) => files[name] as never);
  });

  it("gives the zone of the town and the nearest district", async () => {
    const place = (await aidPlace(HOME, true))!;
    expect(place.zone).toBe("B1");
    expect(place.districtMeters).toBeGreaterThan(355);
    expect(place.districtMeters).toBeLessThan(375);
    expect((await aidPlace({ ...HOME, lon: 2.257 }, true))?.districtMeters).toBe(0);
    expect((await aidPlace({ ...HOME, lon: 2.257 }, true, true))?.districtMeters).toBeNull();
    expect((await aidPlace({ ...HOME, resolvedAddress: "7 Rue du Lac, 75004 Paris, France" }, true))?.zone).toBe("Abis");
  });

  it("does not look for districts for an old flat", async () => {
    expect(await aidPlace(HOME, false)).toEqual({ zone: "B1", districtMeters: null });
    expect(loadPlacesFile).toHaveBeenCalledTimes(1);
  });

  it("is only for the towns it knows", async () => {
    expect(await aidPlace({ ...HOME, resolvedAddress: "7 Rue du Lac, 92998 Ailleurs, France" }, true)).toBeNull();
    expect(await aidPlace({ ...HOME, resolvedAddress: "7 Rue du Lac, 69001 Lyon, France" }, true)).toBeNull();
  });
});
