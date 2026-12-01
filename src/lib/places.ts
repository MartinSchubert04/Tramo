// Aeropuertos y codigos de ciudad (places.data.json, generado por scripts/places.mjs) y el
// buscador del selector, al estilo Telescope: por codigo, ciudad, nombre o pais, sin acentos y
// tolerando letras salteadas. Entiende paises en español y en ingles, con alias ("inglaterra",
// "eeuu", "holanda"): escribir un pais lista sus aeropuertos. Tambien nombres en español de
// ciudades grandes que en los datos estan en ingles ("londres", "nueva york").
import data from "./places.data.json";
import type { Place } from "./types";

export const PLACES = data.places as Place[];
/** Nombres de paises en ingles (OurAirports). */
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

const regionEs = (() => {
  try {
    return new Intl.DisplayNames(["es"], { type: "region" });
  } catch {
    return null;
  }
})();

/** El nombre del pais en español ("Reino Unido" para GB); el de los datos si no hay. */
export function countryName(code: string): string {
  try {
    return regionEs?.of(code) ?? COUNTRIES[code] ?? code;
  } catch {
    return COUNTRIES[code] ?? code;
  }
}

/** Otras formas de decir un pais (ademas del nombre en español y en ingles). */
const COUNTRY_ALIASES: Record<string, string[]> = {
  GB: ["inglaterra", "england", "escocia", "scotland", "gales", "wales", "irlanda del norte", "gran bretaña", "great britain", "uk", "britain"],
  US: ["eeuu", "ee uu", "usa", "estados unidos de america", "united states of america", "america", "yanquilandia"],
  NL: ["holanda", "holland", "the netherlands"],
  CZ: ["republica checa", "chequia", "czech republic"],
  AE: ["emiratos", "emiratos arabes", "uae", "dubai"],
  KR: ["corea", "korea", "corea del sur"],
  RU: ["rusia"],
  CN: ["china continental"],
  DO: ["republica dominicana", "dominicana"],
  BO: ["bolivia"],
  VE: ["venezuela"],
  CH: ["suiza", "switzerland"],
  TR: ["turquia", "turkiye"],
  ZA: ["sudafrica"],
  NZ: ["nueva zelanda"],
};

/** Nombres en español de ciudades que en los datos estan en ingles o en su idioma. */
const CITY_ALIASES: Record<string, string[]> = {
  LON: ["londres"],
  NYC: ["nueva york"],
  ROM: ["roma"],
  MIL: ["milan"],
  MUC: ["munich"],
  FLR: ["florencia"],
  VCE: ["venecia"],
  NAP: ["napoles"],
  BRU: ["bruselas"],
  CPH: ["copenhague"],
  STO: ["estocolmo"],
  MOW: ["moscu"],
  BJS: ["pekin"],
  TYO: ["tokio"],
  OSA: ["osaka"],
  SEL: ["seul"],
  CPT: ["ciudad del cabo"],
  CAI: ["el cairo"],
  ATH: ["atenas"],
  PRG: ["praga"],
  VIE: ["viena"],
  WAW: ["varsovia"],
  GVA: ["ginebra"],
  ZRH: ["zurich"],
  IST: ["estambul"],
  SAO: ["san pablo", "sao paulo"],
  EDI: ["edimburgo"],
  BOD: ["burdeos"],
  MRS: ["marsella"],
  NCE: ["niza"],
  PHL: ["filadelfia"],
  MSY: ["nueva orleans"],
  HAV: ["la habana"],
  LIS: ["lisboa"],
  OPO: ["oporto"],
  AMS: ["amsterdam"],
  BER: ["berlin"],
  DUB: ["dublin"],
  WAS: ["washington"],
  CHI: ["chicago"],
  YTO: ["toronto"],
  MEX: ["ciudad de mexico", "df"],
  SCL: ["santiago de chile", "santiago"],
  ASU: ["asuncion"],
  MVD: ["montevideo"],
  BUE: ["buenos aires", "bs as", "capital federal"],
};

const countryNames = Object.keys(COUNTRIES).map((code) => ({
  code,
  names: [...new Set([countryName(code), COUNTRIES[code], ...(COUNTRY_ALIASES[code] ?? [])].map(fold))],
}));

/**
 * Los paises que coinciden con lo escrito: el nombre o un alias completo ("uk", "eeuu"), o desde 4
 * letras el principio del nombre o de una de sus palabras ("reino" → Reino Unido). Con 3 letras no:
 * "mad" es Madrid, no Madagascar.
 */
export function matchCountries(text: string): string[] {
  const q = fold(text.trim());
  if (!q) return [];
  return countryNames
    .filter(({ names }) => names.some((n) => n === q || (q.length >= 4 && (n.startsWith(q) || n.split(/\s+/).some((w) => w.length > 3 && w.startsWith(q))))))
    .map((c) => c.code);
}

/** Los aeropuertos de un pais: primero los codigos de ciudad y los grandes, despues por ciudad. */
export function airportsIn(country: string): Place[] {
  return PLACES.filter((p) => p.country === country).sort((a, b) => Number(!!b.members) - Number(!!a.members) || b.big - a.big || a.city.localeCompare(b.city));
}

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
  const aliases = (CITY_ALIASES[p.code] ?? []).map(fold);
  const country = `${fold(countryName(p.country))} ${fold(COUNTRIES[p.country] ?? p.country)}`;
  const all = `${code} ${city} ${aliases.join(" ")} ${name} ${country}`;
  let s = 0;
  if (code === q) s = 1000;
  else if (city === q || aliases.includes(q)) s = 800;
  else if (code.startsWith(q)) s = 600;
  else if (city.startsWith(q) || aliases.some((a) => a.startsWith(q))) s = 500;
  else if (words.every((w) => all.split(/[\s,()-]+/).some((t) => t.startsWith(w)))) s = 300;
  else if (all.includes(q)) s = 150;
  else if (q.length >= 3 && subsequence(q.replace(/\s/g, ""), `${city}${name}`)) s = 40;
  else return 0;
  return s + p.big * 20 + (p.members ? 25 : 0);
}

/**
 * Los `limit` lugares que mejor coinciden con lo escrito: primero los exactos (codigo o ciudad: MAD,
 * "roma"), despues los aeropuertos de los paises que coinciden (hasta 80 por pais, los grandes
 * primero) y despues lo demas.
 */
export function searchPlaces(text: string, limit = 60): Place[] {
  const q = fold(text.trim());
  if (!q) return [];
  const fromCountries = matchCountries(text).flatMap((c) => airportsIn(c).slice(0, 80));
  const seen = new Set(fromCountries.map((p) => p.code));
  const words = q.split(/\s+/);
  const scored: [number, Place][] = [];
  for (const p of PLACES) {
    if (seen.has(p.code)) continue;
    const s = score(p, q, words);
    if (s) scored.push([s, p]);
  }
  scored.sort((a, b) => b[0] - a[0] || a[1].code.localeCompare(b[1].code));
  const exact = scored.filter(([s]) => s >= 800).map(([, p]) => p);
  const rest = scored.filter(([s]) => s < 800).map(([, p]) => p);
  return [...exact, ...fromCountries, ...rest].slice(0, Math.max(limit, exact.length + fromCountries.length));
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
