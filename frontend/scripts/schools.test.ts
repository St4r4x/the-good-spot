import { describe, expect, it } from "vitest";
import { addSchools, collegeSectors, primaryAreas, schoolName, schoolRows, schoolSheets } from "./schools.mjs";

const school = (uai: string, name: string, over: object = {}) => ({
  identifiant_de_l_etablissement: uai,
  nom_etablissement: name,
  type_etablissement: "Ecole",
  statut_public_prive: "Public",
  type_contrat_prive: "SANS OBJET",
  adresse_1: "7 rue du Lac",
  nom_commune: "Ville",
  code_commune: "92999",
  ecole_maternelle: 0,
  ecole_elementaire: 1,
  telephone: null,
  web: null,
  restauration: 0,
  appartenance_education_prioritaire: null,
  latitude: 48.85,
  longitude: 2.25,
  ...over,
});
const tables = (over: object = {}) => ({
  directory: [],
  classes: [],
  socialPrimary: [],
  socialCollege: [],
  socialLycee: [],
  brevet: [],
  bac: [],
  bacPro: [],
  ...over,
});

describe("schoolName", () => {
  it("spells out the names of the directory", () => {
    const name = (text: string, address = "") => schoolName({ nom_etablissement: text, adresse_1: address });
    expect(name("Ecole élémentaire publique Victor Hugo B")).toBe("École élémentaire Victor Hugo B");
    expect(name("Ecole maternelle publique  La Farandole")).toBe("École maternelle La Farandole");
    expect(name("Collège Jean Macé")).toBe("Collège Jean Macé");
    expect(name("E.E.PU BAUDRICOURT EB 55 rue Baudricourt", "55 rue Baudricourt")).toBe(
      "École élémentaire Baudricourt B"
    );
    expect(name("E.M.PU PLACE JEANNE D'ARC 32 place Jeanne d'Arc", "32 place Jeanne d'Arc")).toBe(
      "École maternelle Place Jeanne d'Arc"
    );
    expect(name("E.P.PU LAC 118 Boulevard du Lac", "118 bd du Lac")).toBe("École primaire Lac");
    expect(name("E.P.PR ST LAMBERT", "2 rue du Lac")).toBe("École primaire St Lambert");
  });
});

describe("schoolSheets", () => {
  it("gathers what each table says about a school, by department", () => {
    const sheets = schoolSheets(
      tables({
        directory: [
          school("0920001A", "Ecole primaire publique du Lac", {
            ecole_maternelle: 1,
            telephone: "0102030405",
            restauration: 1,
            appartenance_education_prioritaire: "REP",
          }),
          school("0750002B", "Collège du Parc", {
            type_etablissement: "Collège",
            ecole_elementaire: null,
            web: "https://college.example",
            telephone: "01 02 03 04 06",
            nom_commune: "Paris  4e  Arrondissement",
          }),
          school("0750003C", "Section d'enseignement général et professionnel adapté du Collège du Parc"),
        ],
        classes: [
          {
            uai: "0920001A",
            annee: "2025",
            esurc_ecole_preel: 25.83,
            esurc_ecole_elem: 22.04,
            esurc_dep_preel: 22.6,
            esurc_dep_elem: 22.79,
          },
        ],
        socialPrimary: [
          { uai: "0920001A", rentree_scolaire: "2023-2024", ips: "80", ips_national: "105" },
          { uai: "0920001A", rentree_scolaire: "2024-2025", ips: "92.8", ips_national: "105.8" },
        ],
        socialCollege: [{ uai: "0750002B", rentree_scolaire: "2025-2026", ips: "NS", ips_national: 106 }],
        brevet: [
          { uai: "0750002B", session: "2024", taux_de_reussite_g: 90, va_du_taux_de_reussite_g: 2 },
          { uai: "0750002B", session: "2025", taux_de_reussite_g: 71, va_du_taux_de_reussite_g: -11 },
        ],
      })
    );
    expect(sheets).toEqual({
      92: {
        "0920001A": {
          name: "École primaire du Lac",
          lat: 48.85,
          lon: 2.25,
          type: "École primaire publique",
          address: "7 rue du Lac",
          town: "Ville",
          phone: "01 02 03 04 05",
          canteen: true,
          priority: "REP",
          classSizes: { maternelle: [25.8, 22.6], elementaire: [22, 22.8] },
          social: [93, 106],
        },
      },
      75: {
        "0750002B": {
          name: "Collège du Parc",
          lat: 48.85,
          lon: 2.25,
          type: "Collège public",
          address: "7 rue du Lac",
          town: "Paris 4e",
          phone: "01 02 03 04 06",
          web: "https://college.example",
          results: [{ exam: "Brevet", year: 2025, rate: 71, added: -11 }],
        },
      },
    });
  });

  it("says when a private school has no contract, and compares a lycée with its kind", () => {
    const lycee = { type_etablissement: "Lycée", ecole_elementaire: null, statut_public_prive: "Privé" };
    const sheets = schoolSheets(
      tables({
        directory: [
          school("0920003C", "Lycée Un", { ...lycee, type_contrat_prive: "HORS CONTRAT" }),
          school("0920004D", "Lycée Deux", { ...lycee, type_contrat_prive: "CONTRAT D'ASSOCIATION TOUTES CLASSES" }),
        ],
        socialLycee: [
          {
            uai: "0920004D",
            rentree_scolaire: "2025-2026",
            type_de_lycee: "LPO",
            ips_etab: "119.8",
            ips_national_legt: 118.5,
            ips_national_lpo: 103.5,
          },
        ],
        bac: [{ uai: "0920004D", annee: "2025", taux_reu_total: 95, va_reu_total: null }],
        bacPro: [
          { uai: "0920004D", annee: "2025", taux_reu_total: 80, va_reu_total: 3 },
          // The school no longer prepares for it.
          { uai: "0920003C", annee: "2016", taux_reu_total: 70, va_reu_total: 0 },
        ],
      })
    )[92];
    expect(sheets["0920003C"].type).toBe("Lycée privé hors contrat");
    expect(sheets["0920003C"]).not.toHaveProperty("results");
    expect(sheets["0920004D"]).toMatchObject({
      type: "Lycée privé sous contrat",
      social: [120, 104],
      results: [
        { exam: "Bac général et technologique", year: 2025, rate: 95 },
        { exam: "Bac professionnel", year: 2025, rate: 80, added: 3 },
      ],
    });
  });
});

describe("schoolRows", () => {
  const sheets = schoolSheets(
    tables({ directory: [school("0920001A", "Ecole du Lac"), school("0920002B", "Ecole du Parc")] })
  );

  it("lists the schools of the directory, where and as OpenStreetMap has them", () => {
    const rows = schoolRows(
      [
        [48.851, 2.251, "École élémentaire du Lac", "0920001A"],
        [48.9, 2.3, "Centre de formation", null],
      ],
      sheets
    );
    expect(rows).toEqual([
      [48.851, 2.251, "École élémentaire du Lac", "0920001A"],
      [48.85, 2.25, "École du Parc", "0920002B"],
    ]);
    // Those already published.
    expect(schoolRows(rows, sheets)).toEqual(rows);
  });

  it("does not follow a wrong code, nor a place without a name of its own", () => {
    expect(schoolRows([[48.85, 2.25, "École Maternelle", "0920001A"]], sheets)[0][2]).toBe("École du Lac");
    expect(schoolRows([[48.95, 2.25, "Ailleurs", "0920001A"]], sheets)[0]).toEqual([
      48.85, 2.25, "École du Lac", "0920001A",
    ]);
    expect(schoolRows([[48.851, 2.25, null, "0920002B;0920001A"]], sheets)).toEqual([
      [48.851, 2.25, "École du Lac", "0920001A"],
      [48.851, 2.25, "École du Parc", "0920002B"],
    ]);
  });
});

describe("addSchools", () => {
  it("gives a school the same name and place in both files", () => {
    const files = { school: [[48.851, 2.251, "École du Lac et du Parc", "0920001A"]], parks: [] };
    const sectors = { colleges: {}, primary: [] };
    const schools = {
      "schools-92": schoolSheets(tables({ directory: [school("0920001A", "Ecole du Lac")] }))[92],
      "sectors-92": sectors,
    };
    const added = addSchools(files, schools);
    expect(added).toMatchObject({ ...files, "sectors-92": sectors });
    expect(added["schools-92"]["0920001A"]).toMatchObject({
      lat: 48.851,
      lon: 2.251,
      name: "École du Lac et du Parc",
      type: "École élémentaire publique",
    });
    // Nothing is known: the ministry did not answer the first time.
    expect(addSchools(files, {})).toEqual(files);
  });
});

describe("collegeSectors", () => {
  const street = (type_et_libelle: string | null, code_rne: string, over: object = {}) => ({
    code_insee: "92999",
    libelle_commune: "VILLE SUR LAC",
    type_et_libelle,
    n_de_voie_debut: 1,
    n_de_voie_fin: 9999,
    parite: "PI",
    code_rne,
    secteur_unique: "N",
    ...over,
  });

  it("keeps the numbers of a street only when it is shared", () => {
    expect(
      collegeSectors([
        street("RUE DU LAC", "A"),
        street("RUE DU PARC", "A", { n_de_voie_fin: 90, parite: "P" }),
        street("RUE DU PARC", "B", { n_de_voie_debut: 92, parite: "P" }),
        street("RUE DU PARC", "B", { parite: "I" }),
        street(null, "A"),
        street(null, "C", { code_insee: "77999", libelle_commune: "BOURG", secteur_unique: "O" }),
        street("RUE DE RIVOLI", "D", { code_insee: "75104", libelle_commune: "PARIS 4E  ARRONDISSEMENT" }),
      ])
    ).toEqual({
      92: {
        "ville sur lac": {
          "rue lac": "A",
          "rue parc": [["A", 1, 90, "P"], ["B", 92, 9999, "P"], ["B", 1, 9999, "I"]],
        },
      },
      77: { bourg: { "": "C" } },
      75: { "paris 4": { "rue rivoli": "D" } },
    });
  });
});

describe("primaryAreas", () => {
  const SQUARE = [[[2.2, 48.8], [2.2, 48.9], [2.3, 48.9], [2.3, 48.8], [2.2, 48.8]]];
  const area = (properties: object) => ({ properties, geometry: { type: "Polygon", coordinates: SQUARE } });
  const both = { ecole_maternelle: 1 };
  const directory = [
    school("0920001A", "Ecole élémentaire publique Victor Hugo A"),
    school("0920002B", "Ecole élémentaire publique Victor Hugo B"),
    school("0920003C", "Ecole maternelle publique Victor Hugo", { ...both, ecole_elementaire: 0 }),
    school("0920004D", "Ecole élémentaire privée Victor Hugo", { statut_public_prive: "Privé" }),
    school("0920005E", "Ecole élémentaire publique Victor Hugo", { code_commune: "92998", nom_commune: "Autre" }),
    school("0920006F", "Ecole maternelle publique Marie Lac", { ...both, ecole_elementaire: 0 }),
    school("0920007G", "Ecole primaire publique du Parc", { ...both, adresse_1: "12 bis rue du Parc" }),
  ];
  const source = {
    town: "Ville",
    year: () => "2023",
    labels: ({ nom }: { nom: string }) => [nom],
  };
  const found = (nom: string, over: object = {}) =>
    primaryAreas([area({ nom })], { ...source, ...over }, directory).map((a) => [a.level, a.schools, a.name]);

  it("finds the public schools of the town that have this name, for each level", () => {
    expect(found("VICTOR HUGO")).toEqual([
      ["maternelle", ["0920003C"], undefined],
      ["elementaire", ["0920001A", "0920002B"], undefined],
    ]);
    expect(found("Victor Hugo B", { level: "elementaire" })).toEqual([
      ["elementaire", ["0920002B"], undefined],
    ]);
    expect(found("Lac-Parc", { level: "maternelle" })).toEqual([
      ["maternelle", ["0920006F", "0920007G"], undefined],
    ]);
  });

  it("accepts a name that is written in another way when it is for one school", () => {
    const quatre = school("0920008H", "Ecole élémentaire publique les 4 Vents");
    const other = school("0920009J", "Ecole élémentaire publique Les Augustins");
    const find = (nom: string) =>
      primaryAreas([area({ nom })], { ...source, level: "elementaire" }, [quatre, other])[0].schools;
    expect([find("QUATRE VENTS"), find("AUGUSTIN")]).toEqual([["0920008H"], ["0920009J"]]);
  });

  it("keeps the name of an area whose school is not known", () => {
    expect(found("Marie Lac")).toEqual([
      ["maternelle", ["0920006F"], undefined],
      ["elementaire", [], "Marie Lac"],
    ]);
  });

  it("finds a school by the short address that Paris gives", () => {
    const inParis = (uai: string, name: string, adresse_1: string) =>
      school(uai, name, { adresse_1, nom_commune: "Paris  4e  Arrondissement" });
    const find = (nom: string) => {
      const [{ schools, name }] = primaryAreas(
        [area({ nom })],
        { ...source, town: "Paris", level: "elementaire" },
        [
          inParis("0750001A", "E.E.PU RENTIERS 37 rue Château des Rentiers", "37 rue Château des Rentiers"),
          inParis("0750002B", "E.E.PU RENTIERS 173 rue Château des Rentiers", "173 rue Château des Rentiers"),
          inParis("0750003C", "E.E.PU TORCY EA 5 rue de Torcy", "5 rue de Torcy"),
          inParis("0750004D", "E.E.PU TORCY EB 5 rue de Torcy", "5 rue de Torcy"),
        ]
      );
      return name ?? schools;
    };
    expect(find("CHAT.DES RENTIERS (175-177) ELEM")).toEqual(["0750002B"]);
    expect(find("TORCY (5-7) ELEM B")).toEqual(["0750004D"]);
    expect(find("TORCY (5-7) ELEM")).toEqual(["0750003C", "0750004D"]);
    expect(find("RENTIERS (90) ELEM")).toBe("90 RENTIERS");
  });

  it("keeps where, since when, and only once", () => {
    const twice = [area({ nom: "Victor Hugo" }), area({ nom: "Victor Hugo" })];
    const areas = primaryAreas(twice, source, directory);
    expect(areas).toHaveLength(2);
    expect(areas[0]).toMatchObject({ town: "Ville", year: "2023", polygons: [SQUARE] });
  });
});
