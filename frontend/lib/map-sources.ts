// Their licences ask for a visible mention on the map.
export const MAP_SOURCES = {
  osm: { name: "OpenStreetMap", url: "https://www.openstreetmap.org/copyright" },
  transit: { name: "Île-de-France Mobilités", url: "https://data.iledefrance-mobilites.fr" },
  timetables: { name: "Transitous", url: "https://transitous.org/sources/" },
  roads: { name: "IGN", url: "https://geoservices.ign.fr" },
} as const;

export type MapSource = (typeof MAP_SOURCES)[keyof typeof MAP_SOURCES];

export function attributionHtml({ name, url }: MapSource): string {
  return `&copy; <a href="${url}">${name}</a>`;
}
