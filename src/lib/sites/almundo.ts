// Almundo: vuelos para fechas exactas y hoteles, desde las APIs de resultados que usa
// almundo.com.ar, con el precio final. Responden a un pedido comun, sin navegador.
//
// Hoteles: la ciudad se busca por nombre en su autocompletado (da un id como "NEW2198") y con ese
// id se piden los alojamientos. Se piden siempre en pesos: en dolares la API falla para ciudades
// argentinas (medido el 2026-12-02); el buscador los pasa a la moneda de Ajustes.
import { airlineName } from "../links";
import { http } from "../native";
import { cityCode, countryName, place } from "../places";
import type { ExactQuery, Flight, Segment, Stay, StaySearch } from "../types";
import { hhmm } from "./legs";

interface ALeg {
  marketingCarrier: { code: string };
  number: number;
  departure: string;
  arrival: string;
  origin: { code: string };
  destination: { code: string };
}

interface AChoice {
  legs: ALeg[];
  departure: string;
  flightDuration?: string;
}

export interface AlmundoCluster {
  id: string;
  segments: { choices: AChoice[] }[];
  price: { total: number; currency: { code: string } };
  validatingCarrier?: string;
}

function search(q: ExactQuery): string {
  const o = cityCode(q.origin);
  const d = cityCode(q.destination);
  const p = new URLSearchParams({
    from: q.ret ? `${o},${d}` : o,
    to: q.ret ? `${d},${o}` : d,
    date: q.ret ? `${q.depart.slice(0, 10)},${q.ret.slice(0, 10)}` : q.depart.slice(0, 10),
    adults: String(q.adults),
    currencyCode: q.currency === "ARS" ? "ARS" : "USD",
  });
  if (q.children.length) p.set("children", String(q.children.length));
  return p.toString().replaceAll("%2C", ",");
}

/** La pagina de resultados de Almundo para esas fechas (donde se compra). */
export const almundoLink = (q: ExactQuery) => `https://almundo.com.ar/flights/results?${search(q)}`;
export const almundoPath = (q: ExactQuery) => `/flights/results/api/clusters?${search(q)}`;

/**
 * Almundo da las horas en UTC ("Z"). Las de aeropuertos argentinos se pasan a hora local (UTC-3 todo
 * el año, sin horario de verano); las demas quedan en UTC porque no se sabe su zona.
 */
export function localTime(utc: string, airport: string): string {
  if (place(airport)?.country !== "AR") return utc.slice(0, 19);
  return new Date(Date.parse(utc) - 3 * 3600_000).toISOString().slice(0, 19);
}

const seg = (l: ALeg): Segment => ({
  from: l.origin.code,
  to: l.destination.code,
  depart: localTime(l.departure, l.origin.code),
  arrive: localTime(l.arrival, l.destination.code),
  carrier: l.marketingCarrier.code,
  number: `${l.marketingCarrier.code}${l.number}`,
});

export function parseAlmundo(body: { payload?: { clusters?: AlmundoCluster[] } }, q: ExactQuery): Flight[] {
  const link = almundoLink(q);
  const out: Flight[] = [];
  for (const c of body.payload?.clusters ?? []) {
    const go = c.segments[0]?.choices[0];
    const back = c.segments[1]?.choices[0];
    if (!go?.legs.length) continue;
    const segs = go.legs.map(seg);
    const carrier = c.validatingCarrier ?? segs[0].carrier;
    out.push({
      id: `almundo:${c.id}`,
      source: "almundo",
      origin: segs[0].from,
      destination: segs.at(-1)!.to,
      depart: segs[0].depart,
      ret: back ? localTime(back.legs[0].departure, back.legs[0].origin.code) : null,
      price: c.price.total,
      currency: c.price.currency.code,
      stops: go.legs.length - 1,
      returnStops: back ? back.legs.length - 1 : null,
      minutes: hhmm(go.flightDuration),
      returnMinutes: back ? hhmm(back.flightDuration) : null,
      airline: carrier,
      airlineName: airlineName(carrier),
      live: true,
      segments: segs,
      returnSegments: back ? back.legs.map(seg) : [],
      refundable: null,
      link,
    });
  }
  return out.filter((f) => q.maxStops == null || f.stops <= q.maxStops);
}

export async function almundoExact(q: ExactQuery): Promise<Flight[]> {
  return parseAlmundo(await http("almundo", almundoPath(q), { headers: { Accept: "application/json" } }, 45_000), q);
}

// ---------- hoteles ----------

interface ACity {
  group: string;
  entities: { id: string; name: string; country_code: string | null }[];
}

/** El id de ciudad de Almundo para un lugar: la primera ciudad del autocompletado de su pais. */
export function pickCity(groups: ACity[], country: string): string | null {
  const cities = groups.find((g) => g.group === "city")?.entities ?? [];
  const inCountry = cities.find((c) => c.name.endsWith(`, ${country}`));
  return (inCountry ?? cities[0])?.id ?? null;
}

export interface AHotel {
  id: string;
  name: string;
  stars: number;
  address: string;
  slug: string;
  images?: { url: string }[];
  rate: {
    price: { total_with_service_fee: number; currency: { code: string } };
    meal_plan?: { code: string; description: string };
    refundable?: boolean;
  } | null;
}

/** Habitaciones como las pide Almundo: "2!1-7" (dos adultos; un adulto con un menor de 7). */
export function rooms(adults: number, children: number[], n: number): string {
  const k = Math.max(1, Math.min(n, adults));
  return Array.from({ length: k }, (_, i) => {
    const a = Math.floor(adults / k) + (i < adults % k ? 1 : 0);
    const kids = children.filter((_, j) => j % k === i);
    return [a, ...kids].join("-");
  }).join("!");
}

const slugName = (name: string) => name.split(",")[0].normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-");

function hotelQuery(s: StaySearch): string {
  return `date=${s.checkin},${s.checkout}&rooms=${rooms(s.adults, s.children, s.rooms)}&type=CITY&brand=almundo&currencyCode=ARS`;
}

/** La pagina de resultados de hoteles de Almundo (donde se compra). */
export const almundoHotelsLink = (id: string, name: string, s: StaySearch) => `https://almundo.com.ar/hotels/results/${slugName(name)}-${id.toLowerCase()}?${hotelQuery(s)}`;
export const almundoHotelsPath = (id: string, name: string, s: StaySearch) => `/hotels/results/api/search/${id}?id=${id}&name=${slugName(name)}&${hotelQuery(s)}&isLanding=false`;

export function parseHotels(body: { hotels?: AHotel[] }, s: StaySearch, nights: number, link: string): Stay[] {
  const out: Stay[] = [];
  for (const h of body.hotels ?? []) {
    const p = h.rate?.price;
    if (!p || !(h.stars >= s.minStars)) continue;
    const meal = h.rate?.meal_plan?.code;
    out.push({
      id: `almundo:${h.id}:${s.checkin}:${s.checkout}`,
      source: "almundo",
      name: h.name,
      city: s.place.city,
      stars: h.stars,
      price: Math.round(p.total_with_service_fee),
      currency: p.currency.code,
      checkin: s.checkin,
      checkout: s.checkout,
      nights,
      board: meal === "ROOM_ONLY" ? "Solo habitación" : (h.rate?.meal_plan?.description ?? ""),
      refundable: h.rate?.refundable ?? null,
      address: h.address,
      photo: h.images?.[0]?.url ?? "",
      link,
    });
  }
  return out.sort((a, b) => a.price - b.price);
}

const cityIds = new Map<string, Promise<{ id: string; name: string } | null>>();

/** El id de Almundo de la ciudad de un lugar (se guarda mientras la app esta abierta). */
function cityId(s: StaySearch): Promise<{ id: string; name: string } | null> {
  const key = s.place.code;
  let hit = cityIds.get(key);
  if (!hit) {
    const name = s.place.city.replace(/ \(.*\)$/, "");
    hit = http<ACity[]>("almundo", `/bff/home/components/autocomplete/hotels/${encodeURIComponent(name)}?brand=almundo`).then((groups) => {
      const id = pickCity(groups, countryName(s.place.country));
      return id ? { id, name } : null;
    });
    hit.catch(() => cityIds.delete(key));
    cityIds.set(key, hit);
  }
  return hit;
}

/** Los hoteles de una ciudad para esas fechas, del mas barato al mas caro. */
export async function almundoStays(s: StaySearch, nights: number): Promise<Stay[]> {
  const city = await cityId(s);
  if (!city) return [];
  const body = await http<{ hotels?: AHotel[] }>("almundo", almundoHotelsPath(city.id, city.name, s), { headers: { Accept: "application/json" } }, 45_000);
  return parseHotels(body, s, nights, almundoHotelsLink(city.id, city.name, s));
}
