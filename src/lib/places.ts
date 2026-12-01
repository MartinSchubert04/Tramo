// Aeropuertos y codigos de ciudad (places.data.json, generado por scripts/places.mjs) y el
// buscador del selector, al estilo Telescope: por codigo, ciudad, nombre o pais, sin acentos y
// tolerando letras salteadas ("bsas" no, pero "bue aires" y "ezeiza" si).
import data from "./places.data.json";
import type { Place } from "./types";

export const PLACES = data.places as Place[];
export const COUNTRIES = data.countries as Record<string, string>;

const byCode = new Map(PLACES.map((p) => [p.code, p]));

export const place = (code: string): Place | undefined => byCode.get(code.toUpperCase());

/** "Madrid" para MAD; el codigo si no se conoce. */
export const cityOf = (code: string) => place(code)?.city.replace(/ \(.*\)$/, "") ?? code;

export const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Letras de `needle` en orden dentro de `hay` (como fzf). */
function subsequence(needle: string, hay: string): boolean {
  let i = 0;
  for (const c of hay) if (c === needle[i]) i++;
  return i === needle.length;
}

function score(p: Place, q: string, words: string[]): number {
  const code = p.code.toLowerCase();
  const city = fold(p.city);
  const name = fold(p.name);
  const country = fold(COUNTRIES[p.country] ?? p.country);
  const all = `${code} ${city} ${name} ${country}`;
  let s = 0;
  if (code === q) s = 1000;
  else if (city === q) s = 800;
  else if (code.startsWith(q)) s = 600;
  else if (city.startsWith(q)) s = 500;
  else if (words.every((w) => all.split(/[\s,()-]+/).some((t) => t.startsWith(w)))) s = 300;
  else if (all.includes(q)) s = 150;
  else if (q.length >= 3 && subsequence(q.replace(/\s/g, ""), `${city}${name}`)) s = 40;
  else return 0;
  return s + p.big * 20 + (p.members ? 25 : 0);
}

/** Los `limit` lugares que mejor coinciden con lo escrito. */
export function searchPlaces(text: string, limit = 40): Place[] {
  const q = fold(text.trim());
  if (!q) return [];
  const words = q.split(/\s+/);
  const scored: [number, Place][] = [];
  for (const p of PLACES) {
    const s = score(p, q, words);
    if (s) scored.push([s, p]);
  }
  return scored
    .sort((a, b) => b[0] - a[0] || a[1].code.localeCompare(b[1].code))
    .slice(0, limit)
    .map(([, p]) => p);
}

/** El codigo de ciudad de un aeropuerto (EZE → BUE), o el mismo si no esta en ninguna. */
export const cityCode = (code: string) => PLACES.find((p) => p.members?.includes(code))?.code ?? code;

/** Los aeropuertos de un codigo de ciudad (BUE → AEP, EZE), o el mismo si es un aeropuerto. */
export const airportsOf = (code: string) => place(code)?.members ?? [code];

/** Distancia en km entre dos lugares (haversine). null si falta alguno. */
export function distanceKm(a: string, b: string): number | null {
  const p = place(a);
  const q = place(b);
  if (!p || !q) return null;
  const rad = Math.PI / 180;
  const dLat = (q.lat - p.lat) * rad;
  const dLon = (q.lon - p.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(p.lat * rad) * Math.cos(q.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
