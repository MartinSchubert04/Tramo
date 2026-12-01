// Datos de ejemplo para usar Tramo sin claves (y para los tests): precios inventados pero
// creibles, que dependen de la distancia, la temporada y el dia de la semana, y que salen siempre
// iguales para la misma ruta y fecha. Todo lo que viene de aca se marca "Demo" en la interfaz.
import { addDays, monthEnd, weekday } from "../dates";
import { airlineName } from "../links";
import { distanceKm, PLACES, place } from "../places";
import type { Flight, Segment, Stay } from "../types";
import type { DuffelSearch } from "./duffel";
import type { LiteSearch } from "./liteapi";
import type { TpMonth } from "./travelpayouts";

/** Numero entre 0 y 1 que depende solo del texto (FNV-1a). */
export function noise(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10_000) / 10_000;
}

const CARRIERS = ["AR", "LA", "JA", "FO", "G3", "AV", "CM", "IB", "UX", "AF", "KL", "AA", "UA", "TK", "EK"];

/** Destinos de ejemplo para "a cualquier lado": aeropuertos grandes. */
const ANYWHERE = PLACES.filter((p) => p.big && !p.members);

/** Temporada (hemisferio sur primero si el destino esta al sur): verano y fiestas mas caros. */
function season(dest: string, date: string): number {
  const m = Number(date.slice(5, 7));
  const south = (place(dest)?.lat ?? 0) < 0;
  const peak = south ? [1, 2, 7, 12] : [6, 7, 8, 12];
  const shoulder = south ? [3, 11] : [4, 5, 9];
  return peak.includes(m) ? 1.35 : shoulder.includes(m) ? 1.1 : 0.9;
}

function fare(origin: string, dest: string, date: string): { price: number; minutes: number; stops: number; airline: string } {
  const km = distanceKm(origin, dest) ?? 2000;
  const n = noise(`${origin}${dest}${date}`);
  const wd = weekday(date);
  const dayFactor = wd === 2 || wd === 3 ? 0.88 : wd === 5 || wd === 0 ? 1.12 : 1;
  const stops = km < 1500 ? (n < 0.8 ? 0 : 1) : km < 6000 ? (n < 0.45 ? 0 : 1) : n < 0.25 ? 1 : 2;
  const base = 45 + km * 0.075;
  const price = Math.round(base * season(dest, date) * dayFactor * (0.75 + n * 0.6) * (stops ? 0.9 : 1));
  const minutes = Math.round((km / 780) * 60 + 30 + stops * (80 + n * 140));
  const airline = CARRIERS[(Math.floor(noise(`${origin}${dest}`) * CARRIERS.length) + Math.floor(noise(`${date}a`) * 4)) % CARRIERS.length];
  return { price, minutes, stops, airline };
}

/** Una hora de salida creible para ese vuelo. */
const hour = (key: string) => {
  const h = 5 + Math.floor(noise(key) * 18);
  const m = Math.floor(noise(`${key}m`) * 12) * 5;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:00`;
};

function flight(origin: string, dest: string, depart: string, ret: string | null, travellers: number, live: boolean, tag = ""): Flight {
  const out = fare(origin, dest, depart);
  const back = ret ? fare(dest, origin, ret) : null;
  const price = Math.round((out.price + (back?.price ?? 0)) * travellers * (live ? 1.04 : 1) * (tag ? 0.95 + noise(tag) * 0.3 : 1));
  const dt = `${depart}T${hour(`${origin}${dest}${depart}${tag}`)}`;
  const rt = ret ? `${ret}T${hour(`${dest}${origin}${ret}${tag}`)}` : null;
  return {
    id: `demo:${origin}-${dest}-${depart}-${ret ?? ""}${tag}`,
    source: "demo",
    origin,
    destination: dest,
    depart: dt,
    ret: rt,
    price,
    currency: "USD",
    stops: out.stops,
    returnStops: back ? back.stops : null,
    minutes: out.minutes,
    returnMinutes: back?.minutes ?? null,
    airline: out.airline,
    airlineName: airlineName(out.airline),
    live,
    segments: live ? segments(origin, dest, dt, out.minutes, out.stops, out.airline) : [],
    returnSegments: live && rt && back ? segments(dest, origin, rt, back.minutes, back.stops, out.airline) : [],
    refundable: live ? noise(`${tag}r`) < 0.3 : null,
    link: null,
  };
}

/** Tramos inventados para un vuelo con escalas (la escala en un aeropuerto grande cualquiera). */
function segments(from: string, to: string, start: string, minutes: number, stops: number, carrier: string): Segment[] {
  const hubs = ["LIM", "BOG", "PTY", "GRU", "MIA", "MAD", "IST"].filter((h) => h !== from && h !== to);
  const points = [from, ...hubs.slice(0, stops), to];
  const leg = minutes / (stops + 1);
  let t = new Date(`${start}Z`).getTime();
  const out: Segment[] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const dep = new Date(t).toISOString().slice(0, 19);
    t += leg * 60_000;
    out.push({ from: points[i], to: points[i + 1], depart: dep, arrive: new Date(t).toISOString().slice(0, 19), carrier, number: `${carrier}${100 + Math.floor(noise(dep) * 8800)}` });
  }
  return out;
}

/** Como tpMonth: los vuelos de un mes, uno por dia que haya precio. */
export function demoMonth(q: TpMonth, travellers: number): Flight[] {
  const dests = q.destination ? [q.destination] : ANYWHERE.filter((p) => p.code !== q.origin && noise(`${q.origin}${p.code}`) < 0.012).map((p) => p.code);
  const out: Flight[] = [];
  const end = monthEnd(q.month);
  for (const dest of dests) {
    for (let d = `${q.month}-01`; d <= end; d = addDays(d, 1)) {
      if (noise(`${q.origin}${dest}${d}has`) < 0.25) continue;
      const nights = 3 + Math.floor(noise(`${dest}${d}n`) * 19);
      const f = flight(q.origin, dest, d, q.roundTrip ? addDays(d, nights) : null, travellers, false);
      if (!q.direct || (f.stops === 0 && !f.returnStops)) out.push(f);
    }
  }
  return out.sort((a, b) => a.price - b.price);
}

/** Como duffelOffers: unas ofertas para fechas exactas. */
export function demoOffers(s: DuffelSearch): Flight[] {
  const travellers = s.adults + s.children.length;
  return Array.from({ length: 8 }, (_, i) => flight(s.origin, s.destination, s.depart.slice(0, 10), s.ret?.slice(0, 10) ?? null, travellers, true, `#${i}`))
    .filter((f) => s.maxStops == null || f.stops <= s.maxStops)
    .sort((a, b) => a.price - b.price);
}

const HOTEL_NAMES = ["Grand Plaza", "Casa del Sol", "Hotel Central", "The Harbor", "Boutique Alameda", "Park Inn", "Riverside Suites", "Hostal La Esquina", "Mirador", "Old Town Rooms", "Hotel Imperial", "Atlántico"];

/** Como liteStays: doce hoteles con precio para esas fechas. */
export function demoStays(s: LiteSearch, nights: number): Stay[] {
  const km = distanceKm("EZE", s.place.code) ?? 3000;
  const cityFactor = 0.7 + Math.min(1, km / 12000) * 0.6 + noise(s.place.code) * 0.5;
  return HOTEL_NAMES.map((name, i) => {
    const key = `${s.place.code}${name}`;
    const stars = 2 + Math.floor(noise(key) * 4);
    const perNight = (25 + stars * stars * 9) * cityFactor * season(s.place.code, s.checkin) * (0.8 + noise(`${key}${s.checkin}`) * 0.5);
    const guests = s.adults + s.children.length;
    return {
      id: `demo:${s.place.code}:${i}:${s.checkin}:${s.checkout}`,
      source: "demo" as const,
      name: `${name} ${s.place.city.replace(/ \(.*\)$/, "")}`,
      city: s.place.city,
      stars,
      rating: Math.round((6 + noise(`${key}r`) * 3.8) * 10) / 10,
      price: Math.round(perNight * nights * Math.max(1, Math.ceil(guests / 2), s.rooms)),
      currency: "USD",
      checkin: s.checkin,
      checkout: s.checkout,
      nights,
      board: noise(`${key}b`) < 0.4 ? "Desayuno incluido" : "Solo habitación",
      refundable: noise(`${key}f`) < 0.5,
      address: `${s.place.city}`,
      photo: "",
    };
  })
    .filter((h) => h.stars >= s.minStars)
    .sort((a, b) => a.price - b.price);
}
