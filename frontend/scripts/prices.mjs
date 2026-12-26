// What flats were sold for around each place of Île-de-France, for build-places.mjs.
//
// Source: "Demandes de valeurs foncières géolocalisées", DGFiP and Etalab, Licence Ouverte
// 2.0. Its conditions forbid telling who sold what: no sale is published, only what 30 of
// them have in common.
import { MARKETS, middleOfSquare, SALES, SIZES, squareKey, squareOf } from "../lib/price-grid.ts";
import { townKey } from "../lib/street.ts";
import { DEPARTMENTS } from "./schools.mjs";

const DATASET =
  "https://www.data.gouv.fr/api/1/datasets/demandes-de-valeurs-foncieres-geolocalisees/";
// To change when the files are not made in the same way any more.
const FORMAT = "2";

const NAMES = {
  75: "Paris",
  77: "Seine-et-Marne",
  78: "Yvelines",
  91: "Essonne",
  92: "Hauts-de-Seine",
  93: "Seine-Saint-Denis",
  94: "Val-de-Marne",
  95: "Val-d'Oise",
};

const SOLD_NEW = "Vente en l'état futur d'achèvement";
// By year. With fewer, the change of the median price is off by more than 1.5 points.
const TREND_SALES = 500;
// Outside of these, by m², it is not the price of a flat: a gift, a share, a whole building.
const [MIN_PRICE, MAX_PRICE] = [1000, 25000];

const splitLine = (line) =>
  line.includes('"')
    ? [...line.matchAll(/(?:^|,)(?:"((?:[^"]|"")*)"|([^,]*))/g)].map(([, quoted, plain]) => quoted ?? plain)
    : line.split(",");

// Null unless the rows of a sale are about one flat, with nothing else but a cellar or a
// parking space.
function flatOf(rows) {
  const isNew = rows[0].nature_mutation === SOLD_NEW;
  if (!isNew && rows[0].nature_mutation !== "Vente") return null;
  const others = rows.filter(({ type_local }) => type_local && type_local !== "Dépendance");
  // The same flat has several rows when it has several plots.
  const homes = new Set(
    others.map((row) =>
      [row.id_parcelle, row.lot1_numero, row.type_local, row.surface_reelle_bati, row.adresse_numero].join()
    )
  );
  const [flat] = others;
  if (homes.size !== 1 || flat.type_local !== "Appartement" || !flat.latitude) return null;
  const built = Number(flat.surface_reelle_bati);
  // The surface of its main lot, when it is about the same.
  const measured = Math.max(...[1, 2, 3, 4, 5].map((n) => Number(flat[`lot${n}_surface_carrez`] ?? 0)));
  const surface = built > 0.7 * measured && built < 1.4 * measured ? measured : built;
  const price = Number(flat.valeur_fonciere) / surface;
  if (!(surface >= 9 && price > MIN_PRICE && price < MAX_PRICE)) return null;
  return {
    month: flat.date_mutation.slice(0, 7),
    price,
    surface,
    lat: Number(flat.latitude),
    lon: Number(flat.longitude),
    code: flat.code_commune,
    town: flat.nom_commune,
    isNew,
  };
}

// `lines` are those of a file of the source, where the rows of a sale follow each other.
export async function salesOf(lines) {
  const sales = [];
  let columns = null;
  let codeAt = 0;
  let rows = [];
  const end = () => {
    const flat = rows.length ? flatOf(rows) : null;
    if (flat) sales.push(flat);
    rows = [];
  };
  for await (const line of lines) {
    const values = splitLine(line);
    if (!columns) {
      columns = values;
      codeAt = columns.indexOf("code_commune");
      continue;
    }
    if (!DEPARTMENTS.includes(values[codeAt]?.slice(0, 2))) continue;
    const row = Object.fromEntries(columns.map((name, i) => [name, values[i]]));
    if (row.id_mutation !== rows[0]?.id_mutation) end();
    rows.push(row);
  }
  end();
  return sales;
}

// Of sorted numbers.
function quantile(numbers, share) {
  const at = (numbers.length - 1) * share;
  const before = Math.floor(at);
  const after = numbers[before + 1] ?? numbers[before];
  return numbers[before] + (at - before) * (after - numbers[before]);
}

const median = (prices) => quantile(prices.toSorted((a, b) => a - b), 0.5);

function monthsBefore(month, count) {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number - 1 - count)).toISOString().slice(0, 7);
}

const metersFrom = ([lat, lon]) => {
  const width = Math.cos((lat * Math.PI) / 180);
  return (sale) => 111195 * Math.hypot(sale.lat - lat, (sale.lon - lon) * width);
};

// `bySquare` holds the sales of a range of sizes.
function pricesAt([row, column], bySquare, { side, meters: furthest }) {
  const metersTo = metersFrom(middleOfSquare([row, column], side));
  let near = [];
  // Wider and wider, as there are thousands of sales within 1 km in Paris.
  for (const meters of [furthest / 4, furthest / 2, furthest]) {
    const reach = Math.ceil(meters / (190 * side));
    near = [];
    for (let i = -reach; i <= reach; i++) {
      for (let j = -reach; j <= reach; j++) {
        for (const sale of bySquare.get(squareKey([row + i, column + j])) ?? []) {
          const distance = metersTo(sale);
          if (distance <= meters) near.push({ price: sale.price, distance });
        }
      }
    }
    if (near.length >= SALES) break;
  }
  if (near.length < SALES) return 0;
  const nearest = near.sort((a, b) => a.distance - b.distance).slice(0, SALES);
  const prices = nearest.map(({ price }) => price).sort((a, b) => a - b);
  return [
    ...[0.25, 0.5, 0.75].map((share) => Math.round(quantile(prices, share) / 10)),
    Math.ceil(nearest.at(-1).distance / 10),
  ];
}

// "Paris 09" is the 9th arrondissement.
const townName = (town) => town.replace(/^Paris 0?(\d+)$/, (_, n) => `Paris ${n}${n === "1" ? "er" : "e"}`);

// The change of the median price between two years, for each town, or its department.
function trendsOf(sales, middle) {
  const changeOf = (list) => {
    const [after, before] = [true, false].map((isAfter) =>
      list.filter(({ month }) => month >= middle === isAfter).map(({ price }) => price)
    );
    return {
      count: Math.min(after.length, before.length),
      percent: Math.round((median(after) / median(before) - 1) * 100),
    };
  };
  const departments = Map.groupBy(sales, ({ code }) => code.slice(0, 2));
  const ofDepartments = new Map([...departments].map(([d, list]) => [d, [NAMES[d], changeOf(list).percent]]));
  return new Map(
    [...Map.groupBy(sales, ({ code }) => code)].map(([code, list]) => {
      const { count, percent } = changeOf(list);
      return [code, count >= TREND_SALES ? [townName(list[0].town), percent] : ofDepartments.get(code.slice(0, 2))];
    })
  );
}

const MARKET_FILES = Object.entries(MARKETS).flatMap(([market, { prefix }]) =>
  DEPARTMENTS.map((department) => ({ market, department, name: `${prefix}-${department}` }))
);
export const PRICE_FILES = ["prices", ...MARKET_FILES.map(({ name }) => name)];

// The squares of a department to give prices for: each one with a sale and those around, with
// the town of the nearest square.
function townsOf(sales, side) {
  const towns = new Map();
  const own = Map.groupBy(sales, ({ lat, lon }) => squareKey(squareOf(lat, lon, side)));
  for (const [key, [{ code }]] of own) towns.set(key, code);
  for (const [key, [{ code }]] of own) {
    const [row, column] = key.split("_").map(Number);
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        const around = squareKey([row + i, column + j]);
        if (!towns.has(around)) towns.set(around, code);
      }
    }
  }
  return towns;
}

// The content of PRICE_FILES, from the last two years of sales.
/** @returns {Record<string, any>} */
export function pricesOf(allSales, source = "") {
  const until = allSales.reduce((last, { month }) => (month > last ? month : last), "");
  const from = monthsBefore(until, 23);
  const sales = allSales.filter(({ month }) => month >= from);
  const { old = [], new: ofNew = [] } = Object.groupBy(sales, ({ isNew }) => (isNew ? "new" : "old"));
  const trends = trendsOf(old, monthsBefore(until, 11));
  const bySizes = Object.fromEntries(
    Object.entries({ old, new: ofNew }).map(([market, list]) => [
      market,
      SIZES.map((size) =>
        Map.groupBy(
          list.filter(({ surface }) => surface >= size.from && surface < size.to),
          ({ lat, lon }) => squareKey(squareOf(lat, lon, MARKETS[market].side))
        )
      ),
    ])
  );

  const files = { prices: { from, until, source } };
  for (const { market, department, name } of MARKET_FILES) {
    // New flats are for sale where only old ones were sold so far.
    const inDepartment = (market === "old" ? old : sales).filter(({ code }) => code.startsWith(department));
    const list = [];
    const squares = {};
    for (const [key, code] of townsOf(inDepartment, MARKETS[market].side)) {
      const square = key.split("_").map(Number);
      const prices = bySizes[market].map((bySquare) => pricesAt(square, bySquare, MARKETS[market]));
      if (prices.every((price) => price === 0)) continue;
      let index = 0;
      if (market === "old") {
        const trend = trends.get(code);
        index = list.findIndex(([town]) => town === trend[0]);
        if (index < 0) index = list.push(trend) - 1;
      }
      squares[key] = [index, ...prices];
    }
    files[name] = { trends: list, squares };
  }
  return files;
}

// The sales have no accents: the names are those of the files of the schools, where they are
// the same otherwise.
export function spellTowns(prices, schools) {
  const names = new Map(
    Object.entries(schools)
      .filter(([name]) => name.startsWith("schools-"))
      .flatMap(([, sheets]) => Object.values(sheets).map(({ town }) => [townKey(town), town]))
  );
  return Object.fromEntries(
    Object.entries(prices).map(([file, content]) => {
      const trends = content.trends?.map(([name, percent]) => [names.get(townKey(name)) ?? name, percent]);
      return [file, trends ? { ...content, trends } : content];
    })
  );
}

async function download(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response;
}

async function* linesOf(url) {
  const { body } = await download(url);
  const text = body.pipeThrough(new DecompressionStream("gzip")).pipeThrough(new TextDecoderStream());
  let rest = "";
  try {
    for await (const chunk of text) {
      const lines = (rest + chunk).split("\n");
      rest = lines.pop();
      yield* lines;
    }
  } catch (cause) {
    // Its own message is empty.
    throw new Error(`${url}: cut`, { cause });
  }
  if (rest) yield rest;
}

// The content of PRICE_FILES. The sales are 300 MB and change twice a year: while they are
// the same, what is online is kept. `published(name)` gives it.
export async function priceFiles(published) {
  const { resources } = await (await download(DATASET)).json();
  const years = resources.flatMap(({ url }) => {
    const [, year] = url.match(/\/full-(\d{4})[^/]*\.csv\.gz$/) ?? [];
    return year ? [{ year: Number(year), url }] : [];
  });
  const last = Math.max(...years.map(({ year }) => year));
  const urls = years
    .filter(({ year }) => year >= last - 2)
    .sort((a, b) => a.year - b.year)
    .map(({ url }) => url);
  if (!urls.length) throw new Error("Prices: no file of sales");

  const source = [FORMAT, ...urls].join(" ");
  const online = await published("prices").catch(() => null);
  if (online?.source === source) {
    return Object.fromEntries(await Promise.all(PRICE_FILES.map(async (name) => [name, await published(name)])));
  }
  const files = pricesOf((await Promise.all(urls.map((url) => salesOf(linesOf(url))))).flat(), source);
  const empty = DEPARTMENTS.filter((d) => !Object.keys(files[`prices-${d}`].squares).length);
  if (empty.length) throw new Error(`Prices: nothing found in ${empty}`);
  return files;
}
