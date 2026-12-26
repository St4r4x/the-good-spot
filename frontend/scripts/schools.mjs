// What is known about each school of Île-de-France, and which one an address belongs to.
// Used by build-places.mjs.
//
// Sources: the open data of the Ministry of Education, and of the few towns that publish
// the catchment areas of their maternelles and élémentaires (see TOWNS).
import * as turf from "@turf/turf";
import { streetKey, townKey, words } from "../lib/street.ts";

// "0920001A" is in 92.
export const departmentOf = (uai) => String(Number(uai.slice(0, 3)));

const capitalized = (word) => word.charAt(0).toUpperCase() + word.slice(1);
const SMALL = /^(au|aux|de|des|du|en|et|la|le|les|sur)$/;

// "PLACE JEANNE D'ARC" as "Place Jeanne d'Arc".
function withoutCapitals(text) {
  const spelled = text
    .toLowerCase()
    .split(/(\s+|-)/)
    .map((word) => (SMALL.test(word) ? word : capitalized(word).replace(/^([dl])'(.)/i, (_, a, b) => `${a.toLowerCase()}'${b.toUpperCase()}`)))
    .join("");
  return capitalized(spelled);
}

const KINDS = { E: "élémentaire", M: "maternelle", P: "primaire" };

export function schoolName({ nom_etablissement, adresse_1 }) {
  let name = nom_etablissement.replace(/\s+/g, " ").trim();
  // Paris: "E.E.PU BAUDRICOURT EB 55 rue Baudricourt".
  const paris = name.match(/^E\.([EMP])\.(?:[A-Z]\.)?P[UR] (.+)$/);
  if (paris) {
    const [, kind, rest] = paris;
    const end = ` ${adresse_1}`.replace(/[\s-]+/g, " ");
    const short = rest.replace(/[\s-]+/g, " ").endsWith(end)
      ? rest.slice(0, -end.length)
      : rest.replace(/ \d+ (?:bis |ter )?(?:rue|avenue|boulevard|place|quai) .*$/i, "");
    name = `Ecole ${KINDS[kind]} ${withoutCapitals(short.replace(/ E([A-Z])$/, " $1").replace(/ - Ecole.*$/, ""))}`;
  } else if (name === name.toUpperCase()) {
    name = withoutCapitals(name);
  }
  return name
    .replace(/^Ecole\b/i, "École")
    .replace(/^(École (?:maternelle|primaire|élémentaire)) publique\b/i, "$1")
    .replace(/^(École) elementaire\b/i, "$1 élémentaire");
}

// The rows of the last year of a table, by school.
function latest(rows, year, isKnown = () => true) {
  const known = rows.filter(isKnown);
  const last = known.reduce((max, row) => (row[year] > max ? row[year] : max), "");
  return new Map(known.filter((row) => row[year] === last).map((row) => [row.uai, row]));
}

const isNumber = (value) => value !== null && value !== "" && Number.isFinite(Number(value));
const round = (n, digits = 0) => Math.round(n * 10 ** digits) / 10 ** digits;

function typeOf(school) {
  const { type_etablissement: type, type_contrat_prive: contract } = school;
  const isPublic = school.statut_public_prive === "Public";
  const isPrimary = type === "Ecole";
  const feminine = isPrimary ? "e" : "";
  const levels = { 10: " maternelle", "01": " élémentaire", 11: " primaire" };
  const level = isPrimary && levels[`${school.ecole_maternelle ?? 0}${school.ecole_elementaire ?? 0}`];
  const kind = isPrimary ? `École${level || ""}` : type;
  if (isPublic) return `${kind} ${isPrimary ? "publique" : "public"}`;
  // The directory also has "C0NTRAT".
  const status = /^HORS/.test(contract) ? " hors contrat" : /C[O0]NTRAT/.test(contract) ? " sous contrat" : "";
  return `${kind} privé${feminine}${status}`;
}

const phoneOf = (text) =>
  /^\d{10}$/.test(text?.replace(/\s/g, "") ?? "") ? text.replace(/\s/g, "").match(/../g).join(" ") : undefined;

// Without the fields that are not known.
const clean = (object) => Object.fromEntries(Object.entries(object).filter(([, value]) => value !== undefined));

// What to show about each school, by department then by code.
export function schoolSheets(tables) {
  const classes = latest(tables.classes, "annee");
  const primary = latest(tables.socialPrimary, "rentree_scolaire");
  const college = latest(tables.socialCollege, "rentree_scolaire");
  const lycee = latest(tables.socialLycee, "rentree_scolaire");
  const exams = [
    ["Brevet", tables.brevet, "session", "taux_de_reussite_g", "va_du_taux_de_reussite_g"],
    ["Bac général et technologique", tables.bac, "annee", "taux_reu_total", "va_reu_total"],
    ["Bac professionnel", tables.bacPro, "annee", "taux_reu_total", "va_reu_total"],
  ].map(([exam, rows, year, rate, added]) => ({ exam, rows: latest(rows, year), year, rate, added }));

  // [this school, those like it in France]
  function socialOf(uai) {
    const row = primary.get(uai) ?? college.get(uai);
    const inLycee = lycee.get(uai);
    const pair = row
      ? [row.ips, row.ips_national]
      : inLycee && [inLycee.ips_etab, inLycee[`ips_national_${inLycee.type_de_lycee.toLowerCase()}`]];
    return pair?.every(isNumber) ? pair.map((value) => round(Number(value))) : undefined;
  }

  // For each level, [pupils in a class, average of the department].
  function classSizesOf(uai) {
    const row = classes.get(uai);
    const sizes = clean({
      maternelle: isNumber(row?.esurc_ecole_preel ?? null) ? [row.esurc_ecole_preel, row.esurc_dep_preel] : undefined,
      elementaire: isNumber(row?.esurc_ecole_elem ?? null) ? [row.esurc_ecole_elem, row.esurc_dep_elem] : undefined,
    });
    const levels = Object.entries(sizes).map(([level, values]) => [level, values.map((n) => round(n, 1))]);
    return levels.length ? Object.fromEntries(levels) : undefined;
  }

  function resultsOf(uai) {
    const results = exams.flatMap(({ exam, rows, year, rate, added }) => {
      const row = rows.get(uai);
      if (!isNumber(row?.[rate] ?? null)) return [];
      return [clean({ exam, year: Number(row[year]), rate: row[rate], added: row[added] ?? undefined })];
    });
    return results.length ? results : undefined;
  }

  /** @type {Record<string, Record<string, Record<string, unknown>>>} */
  const sheets = {};
  for (const school of tables.directory) {
    // Classes of a collège or a lycée that is there too.
    if (/^Section d'enseignement/.test(school.nom_etablissement)) continue;
    const uai = school.identifiant_de_l_etablissement;
    (sheets[departmentOf(uai)] ??= {})[uai] = clean({
      name: schoolName(school),
      lat: round(school.latitude, 5),
      lon: round(school.longitude, 5),
      type: typeOf(school),
      address: school.adresse_1 ?? undefined,
      town: school.nom_commune.replace(/\s+/g, " ").replace(/ Arrondissement$/, ""),
      phone: phoneOf(school.telephone),
      web: /^https?:\/\//.test(school.web ?? "") ? school.web : undefined,
      canteen: school.restauration === 1 ? true : undefined,
      priority: school.appartenance_education_prioritaire ?? undefined,
      classSizes: classSizesOf(uai),
      social: socialOf(uai),
      results: resultsOf(uai),
    });
  }
  return sheets;
}

// Further, the code written in OpenStreetMap is another school's.
const SAME_SCHOOL_METERS = 1000;

// "École maternelle" does not tell which one.
const COMMON_WORDS = "ecole maternelle elementaire primaire publique groupe scolaire college lycee".split(" ");
const isPrecise = (name) => words(name ?? "").some((word) => !COMMON_WORDS.includes(word));

// The file of schools, [lat, lon, name, code], from the ones of OpenStreetMap: where they
// put a school is better than its address. The others there are closed, or no school.
export function schoolRows(places, sheets) {
  const known = new Map();
  for (const [lat, lon, name, codes] of places) {
    const list = (codes ?? "").toUpperCase().match(/\d{7}[A-Z]/g) ?? [];
    for (const uai of list) {
      // One building for several schools has one name.
      const place = { lat, lon, name: list.length === 1 && isPrecise(name) ? name : null };
      known.set(uai, [...(known.get(uai) ?? []), place]);
    }
  }
  return Object.values(sheets).flatMap((schools) =>
    Object.entries(schools).map(([uai, { name, lat, lon }]) => {
      const meters = (place) => turf.distance([place.lon, place.lat], [lon, lat], { units: "meters" });
      const [place] = (known.get(uai) ?? [])
        .filter((p) => meters(p) <= SAME_SCHOOL_METERS)
        .sort((a, b) => meters(a) - meters(b));
      return [place?.lat ?? lat, place?.lon ?? lon, place?.name ?? name, uai];
    })
  );
}

// Which collège each street belongs to, by department then town: a code, or a list of
// [code, first number, last number, side] when the street is shared. The street is "" for
// a whole town. Sides: even "P", odd "I", both "PI".
export function collegeSectors(streets) {
  const sectors = {};
  for (const row of streets) {
    const town = ((sectors[row.code_insee.slice(0, 2)] ??= {})[townKey(row.libelle_commune)] ??= {});
    // A mistake in the table.
    if (!row.type_et_libelle && row.secteur_unique !== "O") continue;
    const street = row.secteur_unique === "O" ? "" : streetKey(row.type_et_libelle);
    (town[street] ??= []).push([
      row.code_rne,
      row.n_de_voie_debut ?? 1,
      row.n_de_voie_fin ?? 9999,
      row.parite ?? "PI",
    ]);
  }
  for (const town of Object.values(sectors).flatMap(Object.values)) {
    for (const [street, ranges] of Object.entries(town)) {
      const [first] = ranges[0];
      if (ranges.every(([uai]) => uai === first)) town[street] = first;
    }
  }
  return sectors;
}

const LEVELS = { maternelle: "ecole_maternelle", elementaire: "ecole_elementaire" };

// Paris names its schools after their address, "CHAT.DES RENTIERS (9 B) MAT", or
// "TORCY (10-12) ELEM B": the street without its type, the numbers, one of several schools.
const PARIS_LABEL = /^(.+?) ?\(([^)]+)\) ?[A-Z]+(?: ([A-Z])\b)?/;
// Towns and the directory do not always give the same number.
const SAME_ADDRESS_NUMBERS = 10;

// Outlines follow every building: 10 m is precise enough, as streets separate them.
const OUTLINE_DEGREES = 1e-4;

function outlineOf(geometry) {
  const simple = turf.truncate(turf.simplify(geometry, { tolerance: OUTLINE_DEGREES }), { precision: 5 });
  return simple.type === "Polygon" ? [simple.coordinates] : simple.coordinates;
}

// The areas that a town publishes, with the codes of their schools. `source` tells how to
// read them: `labels` gives the schools of an area, and `level` is there when an area is not
// for both.
export function primaryAreas(features, source, directory) {
  const town = streetKey(source.town);
  const schools = directory
    .filter((s) => s.type_etablissement === "Ecole" && s.statut_public_prive === "Public")
    .filter((s) => townKey(s.nom_commune).replace(/^paris \d+$/, "paris") === town)
    .map((s) => ({
      ...s,
      name: words(schoolName(s)),
      street: words(s.adresse_1 ?? ""),
      number: parseInt(s.adresse_1, 10),
    }));

  function atAddress([, street, numbers, letter], among) {
    const parts = words(street.replace(/\S+\./g, " ")).filter((word) => word.length > 1);
    const gap = ({ number }) => Math.min(...numbers.match(/\d+/g).map((n) => Math.abs(n - number)));
    const inStreet = among.filter((s) => parts.every((w) => s.street.includes(w)));
    const nearest = Math.min(SAME_ADDRESS_NUMBERS, ...inStreet.map(gap));
    const found = inStreet.filter((s) => gap(s) === nearest);
    const one = found.filter((s) => letter && s.name.at(-1) === letter.toLowerCase());
    return one.length ? one : found;
  }

  function withName(name, among) {
    const having = (list) => among.filter((s) => list.length && list.every((w) => s.name.includes(w)));
    const whole = having(words(name));
    if (whole.length) return whole;
    // "Lac-Parc" is for two schools.
    const parts = name.split(/[-/]/).flatMap((part) => having(words(part)));
    if (parts.length) return parts;
    // "QUATRE VENTS" is "Les 4 vents", and "AUGUSTIN" is "Les Augustins".
    const plain = (word) => word?.replace(/s$/, "");
    const last = among.filter((s) => s.name.some((w) => plain(w) === plain(words(name).at(-1))));
    return last.length === 1 ? last : [];
  }

  const areas = features.flatMap(({ properties, geometry }) =>
    (source.level ? [source.level] : Object.keys(LEVELS)).map((level) => {
      const among = schools.filter((s) => s[LEVELS[level]] === 1);
      const labels = source.labels(properties);
      const found = labels.flatMap((label) => {
        const address = label.match(PARIS_LABEL);
        return address ? atAddress(address, among) : withName(label, among);
      });
      return clean({
        level,
        town: source.town,
        year: source.year?.(properties),
        schools: [...new Set(found.map((s) => s.identifiant_de_l_etablissement))],
        // What the town calls a school that is not in the directory.
        name: found.length ? undefined : labels.map((label) => label.replace(PARIS_LABEL, "$2 $1")).join(", "),
        polygons: outlineOf(geometry),
      });
    })
  );
  return [...new Map(areas.map((area) => [JSON.stringify(area), area])).values()];
}

const OPENDATASOFT = "api/explore/v2.1/catalog/datasets";
const MINISTRY = `https://data.education.gouv.fr/${OPENDATASOFT}`;
const PARIS = `https://data.iledefrance.fr/${OPENDATASOFT}`;
const MEUDON = `https://data.meudon.fr/${OPENDATASOFT}`;
const ARGENTEUIL = "https://services.arcgis.com/r0pok8eBaO080DqT/arcgis/rest/services";
const ALL = "query?where=1%3D1&outFields=*&outSR=4326&f=geojson";

const parisLabels = (area) => [1, 2, 3, 4].map((i) => area[`lib_etab_${i}`]).filter(Boolean);
const paris = {
  town: "Paris",
  department: "75",
  year: (area) => area.annee_scol,
  labels: parisLabels,
};

// The towns that publish their areas with a licence to use them. Each decides on its own:
// there is no list for the whole region.
const TOWNS = [
  { ...paris, level: "maternelle", url: `${PARIS}/secteurs-scolaires-ecoles-maternelles-paris/exports/geojson` },
  { ...paris, level: "elementaire", url: `${PARIS}/secteurs-scolaires/exports/geojson` },
  {
    town: "Argenteuil",
    department: "95",
    level: "maternelle",
    labels: ({ nom }) => [nom],
    url: `${ARGENTEUIL}/CARTE_SCOLAIRE_MATER/FeatureServer/1/${ALL}`,
  },
  {
    town: "Argenteuil",
    department: "95",
    level: "elementaire",
    labels: ({ nom }) => [nom],
    url: `${ARGENTEUIL}/CARTE_SCOLAIRE_ELEM/FeatureServer/1/${ALL}`,
  },
  {
    town: "Clichy",
    department: "92",
    year: () => "2023",
    labels: ({ secteur }) => [secteur],
    url: `https://opendata.hauts-de-seine.fr/${OPENDATASOFT}/fr-219200243-carte-scolaire/exports/geojson`,
  },
  {
    town: "Meudon",
    department: "92",
    level: "maternelle",
    labels: ({ ecole_matern }) => [ecole_matern],
    url: `${MEUDON}/sectorisation-scolaire-surface-maternelle/exports/geojson`,
  },
  {
    town: "Meudon",
    department: "92",
    level: "elementaire",
    labels: ({ ecole_elem }) => [ecole_elem],
    url: `${MEUDON}/sectorisation-scolaire-surface-elementaire/exports/geojson`,
  },
  {
    town: "Sèvres",
    department: "92",
    labels: ({ ecole }) => [ecole],
    url: `https://sevres-seineouest.opendatasoft.com/${OPENDATASOFT}/secteurs-des-ecoles/exports/geojson`,
  },
];

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

function ministryTable(name, where, fields) {
  const params = new URLSearchParams({ where, select: fields.join(",") });
  return fetchJson(`${MINISTRY}/${name}/exports/json?${params}`);
}

async function ministryTables() {
  const academies = '("PARIS","CRETEIL","VERSAILLES")';
  const results = (name, academy, year) =>
    ministryTable(name, `${academy} in ${academies}`, ["uai", year, "taux_reu_total", "va_reu_total"]);
  const [directory, classes, socialPrimary, socialCollege, socialLycee, brevet, bac, bacPro, streets] =
    await Promise.all([
      ministryTable(
        "fr-en-annuaire-education",
        'code_region="11" and etat="OUVERT" and latitude is not null and type_etablissement in ("Ecole","Collège","Lycée","EREA")',
        [
          "identifiant_de_l_etablissement",
          "nom_etablissement",
          "type_etablissement",
          "statut_public_prive",
          "type_contrat_prive",
          "adresse_1",
          "nom_commune",
          "ecole_maternelle",
          "ecole_elementaire",
          "telephone",
          "web",
          "restauration",
          "appartenance_education_prioritaire",
          "latitude",
          "longitude",
        ]
      ),
      ministryTable("fr-en-taille-moyenne-classes-premier-degre", `libelle_academie in ${academies}`, [
        "uai",
        "annee",
        "esurc_ecole_preel",
        "esurc_ecole_elem",
        "esurc_dep_preel",
        "esurc_dep_elem",
      ]),
      ministryTable("fr-en-ips-ecoles-ap2022", `academie in ${academies}`, [
        "uai",
        "rentree_scolaire",
        "ips",
        "ips_national",
      ]),
      ministryTable("fr-en-ips-colleges-ap2023", `academie in ${academies}`, [
        "uai",
        "rentree_scolaire",
        "ips",
        "ips_national",
      ]),
      ministryTable("fr-en-ips-lycees-ap2023", `academie in ${academies}`, [
        "uai",
        "rentree_scolaire",
        "type_de_lycee",
        "ips_etab",
        "ips_national_legt",
        "ips_national_lpo",
        "ips_national_lp",
      ]),
      ministryTable("fr-en-indicateurs-valeur-ajoutee-colleges", `academie in ${academies}`, [
        "uai",
        "session",
        "taux_de_reussite_g",
        "va_du_taux_de_reussite_g",
      ]),
      results("fr-en-indicateurs-de-resultat-des-lycees-gt_v2", "libelle_academie", "annee"),
      results("fr-en-indicateurs-de-resultat-des-lycees-pro_v2", "libelle_academie", "annee"),
      ministryTable("fr-en-carte-scolaire-colleges-publics", 'code_region="11"', [
        "code_insee",
        "libelle_commune",
        "type_et_libelle",
        "n_de_voie_debut",
        "n_de_voie_fin",
        "parite",
        "code_rne",
        "secteur_unique",
      ]),
    ]);
  return { directory, classes, socialPrimary, socialCollege, socialLycee, brevet, bac, bacPro, streets };
}

async function townAreas(source, directory) {
  let { features } = await fetchJson(source.url);
  if (source.year) {
    // Paris keeps those of the previous years.
    const last = features.map(({ properties }) => source.year(properties)).sort().at(-1);
    features = features.filter(({ properties }) => source.year(properties) === last);
  }
  const areas = primaryAreas(features, source, directory);
  if (!areas.some(({ schools }) => schools.length)) throw new Error(`${source.town}: no school was found`);
  return areas;
}

const DEPARTMENTS = ["75", "77", "78", "91", "92", "93", "94", "95"];

export const SCHOOL_FILES = DEPARTMENTS.flatMap((d) => [`schools-${d}`, `sectors-${d}`]);

// The content of SCHOOL_FILES. `published(name)` gives what is online, for a town that does
// not answer, and `warn(message, error)` says so.
export async function schoolFiles(published, warn) {
  const { streets, ...tables } = await ministryTables();
  const sheets = schoolSheets(tables);
  const colleges = collegeSectors(streets);
  const missing = DEPARTMENTS.filter((d) => !sheets[d] || !colleges[d]);
  if (missing.length) throw new Error(`Schools: nothing found in ${missing}`);

  const areas = await Promise.all(
    TOWNS.map(async (source) => {
      const { town, level, department } = source;
      const found = await townAreas(source, tables.directory).catch(async (error) => {
        warn(`School areas of ${town} not updated, the published ones are kept`, error);
        const { primary } = await published(`sectors-${department}`).catch(() => ({ primary: [] }));
        return primary.filter((area) => area.town === town && (!level || area.level === level));
      });
      return found.map((area) => [department, area]);
    })
  );
  const inDepartment = (department) =>
    areas.flat().flatMap(([d, area]) => (d === department ? [area] : []));
  return Object.fromEntries(
    DEPARTMENTS.flatMap((d) => [
      [`schools-${d}`, sheets[d]],
      [`sectors-${d}`, { colleges: colleges[d], primary: inDepartment(d) }],
    ])
  );
}

// The files of build-places.mjs with those of the schools, which have the same name and are
// at the same place in both.
export function addSchools(files, schools) {
  const sheets = Object.fromEntries(
    Object.entries(schools).flatMap(([name, content]) =>
      name.startsWith("schools-") ? [[name, structuredClone(content)]] : []
    )
  );
  if (!Object.keys(sheets).length) return files;
  const rows = schoolRows(files.school, sheets);
  const known = Object.assign({}, ...Object.values(sheets));
  for (const [lat, lon, name, uai] of rows) Object.assign(known[uai], { lat, lon, name });
  return { ...files, ...schools, ...sheets, school: rows };
}
