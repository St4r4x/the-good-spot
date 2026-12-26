// The opening hours of OpenStreetMap, "Mo-Sa 08:30-20:00; Su 09:00-13:00", as lines to show.
// Used by build-places.mjs.
//
// Only reads the common way to write them, for 97 % of the places. The others depend on the
// season, or are sentences: nothing is said about them.
const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
const NAMES = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"];
const NIGHT = 24 * 60;

const DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH|SH)";
const RANGE = "\\d{1,2}:\\d\\d ?- ?\\d{1,2}:\\d\\d";
const list = (item) => `${item}(?: ?, ?${item})*`;
// The days, then the times. More days can follow a comma: they are added to the first ones.
const PART = new RegExp(`^(?:(${list(`${DAY}(?: ?- ?${DAY})?`)}) ?:? ?)?(${list(RANGE)}|off|closed)(?: ?, ?|$)`);
// "Jan 01 off", "2026 Dec 24 09:00-17:00", "Aug closed": not a usual week.
const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)";
const EXCEPTION = new RegExp(`^(?:\\d{4} )?${MONTH}\\b(?:.*(?:off|closed)| \\d{1,2} ${list(RANGE)})$`);

function daysOf(text = "Mo-Su") {
  return text.split(",").flatMap((item) => {
    const [first, last = first] = item.split("-").map((day) => DAYS.indexOf(day.trim()));
    // Public and school holidays.
    if (first < 0 || last < 0) return [];
    const count = ((last - first + 7) % 7) + 1;
    return Array.from({ length: count }, (_, i) => (first + i) % 7);
  });
}

// In minutes, [from, to]. After midnight, `to` is over 24 h.
function rangeOf(text) {
  const [from, to] = text.split("-").map((time) => {
    const [hours, minutes] = time.split(":").map(Number);
    return hours <= 24 && minutes < 60 ? hours * 60 + minutes : NaN;
  });
  return [from, to <= from ? to + NIGHT : to];
}

const overlap = (some, others) => some.some(([a, b]) => others.some(([c, d]) => a < d && c < b));

// In order, those that overlap as one.
function merged(ranges) {
  const result = [];
  for (const [from, to] of ranges.toSorted((a, b) => a[0] - b[0])) {
    const last = result.at(-1);
    if (last && from <= last[1]) last[1] = Math.max(last[1], to);
    else result.push([from, to]);
  }
  return result;
}

// The times of each day of a usual week, from Monday. Null when it is not clear.
function weekOf(text) {
  const week = DAYS.map(() => []);
  if (text === "24/7") return week.map(() => [[0, NIGHT]]);
  for (const rule of text.split(/ ?; ?/).filter(Boolean)) {
    if (EXCEPTION.test(rule)) continue;
    let rest = rule;
    while (rest) {
      const [part, days, times] = rest.match(PART) ?? [];
      if (!part) return null;
      const ranges = /^\d/.test(times) ? times.split(",").map(rangeOf) : [];
      if (ranges.flat().some(Number.isNaN)) return null;
      for (const day of daysOf(days)) {
        // A second rule replaces the first one, but people also write one for lunch and one
        // for dinner.
        const isAdded = ranges.length > 0 && (rest !== rule || !overlap(week[day], ranges));
        week[day] = merged(isAdded ? [...week[day], ...ranges] : ranges);
      }
      rest = rest.slice(part.length);
    }
  }
  return week;
}

// These must stay on one line.
const SPACE = "\u00a0";

function timeLabel(minutes) {
  const time = minutes % NIGHT;
  if (time === 0) return "minuit";
  const rest = time % 60;
  return [Math.floor(time / 60), "h", ...(rest ? [String(rest).padStart(2, "0")] : [])].join(SPACE);
}

const rangeLabel = ([from, to]) => [timeLabel(from), "–", timeLabel(to)].join(SPACE);

function timesLabel(ranges) {
  if (!ranges.length) return "fermé";
  const [[from, to]] = ranges;
  return to - from >= NIGHT ? "24 h sur 24".replace(/ /g, SPACE) : ranges.map(rangeLabel).join(", ");
}

// "Lun – mar, jeu". `days` are in order.
function daysLabel(days) {
  if (days.length === 7) return "Tous les jours";
  const runs = [];
  for (const day of days) {
    if (runs.at(-1)?.at(-1) === day - 1) runs.at(-1).push(day);
    else runs.push([day]);
  }
  const label = runs
    .map((run) => (run.length > 1 ? `${NAMES[run[0]]}${SPACE}–${SPACE}${NAMES[run.at(-1)]}` : NAMES[run[0]]))
    .join(", ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}

// [days, times] for each group of days that are the same, the closed ones last.
export function openingHours(text) {
  const week = weekOf(text.replace(/\s+/g, " ").trim());
  if (!week?.some((ranges) => ranges.length)) return null;
  const groups = new Map();
  week.forEach((ranges, day) => {
    const times = timesLabel(ranges);
    groups.set(times, [...(groups.get(times) ?? []), day]);
  });
  const isClosed = ([times]) => Number(times === timesLabel([]));
  return [...groups]
    .sort((a, b) => isClosed(a) - isClosed(b))
    .map(([times, days]) => [daysLabel(days), times]);
}
