// El buscador: decide que fuente usar para cada parte, barre los meses, cotiza estadias para los
// mejores vuelos, pasa todo a la moneda de Ajustes y estima los meses que todavia no se venden.
// combine() arma los viajes (vuelo + hotel) desde lo encontrado segun los filtros, asi cambiar un
// filtro no vuelve a pedir nada.
//
// Quien da que:
//   calendario (rangos y "proximos N meses")  Aviasales Data API, una llamada por mes
//   fechas exactas y "Check live price"       Duffel (aerolineas, en vivo)
//   hoteles                                   LiteAPI
//   sin ninguna clave                         demo.ts (marcado "Demo")
import { addDays, addMonths, diffDays, fits, month, sampleCheckins, scanMonths, today } from "./dates";
import { passes } from "./filters";
import { convert, rates, type Rates } from "./fx";
import { HttpError } from "./native";
import { place } from "./places";
import { demoMonth, demoOffers, demoStays } from "./providers/demo";
import { duffelOffers, type DuffelSearch } from "./providers/duffel";
import { liteStays, type LiteSearch } from "./providers/liteapi";
import { tpMonth, type TpMonth } from "./providers/travelpayouts";
import { hasReturn, needsFlight, needsStay, travellers } from "./query";
import type { DayPrice, Filters, Flight, Query, SearchResult, Settings, SourceId, Stay, Trip } from "./types";

/** Las fuentes de una busqueda. Las que faltan (sin clave) quedan en null. */
export interface Sources {
  month: ((q: TpMonth, travellers: number) => Promise<Flight[]>) | null;
  offers: ((s: DuffelSearch) => Promise<Flight[]>) | null;
  stays: ((s: LiteSearch, nights: number) => Promise<Stay[]>) | null;
  rates: () => Promise<Rates>;
  ids: { month: SourceId; offers: SourceId; stays: SourceId };
}

/** Sin ninguna clave (o con "Demo data" prendido) todo sale de demo.ts. */
export const isDemo = (s: Settings) => s.demo || !(s.keys.duffel || s.keys.travelpayouts || s.keys.liteapi);

export function sourcesFor(s: Settings): Sources {
  if (isDemo(s)) {
    return {
      month: async (q, n) => demoMonth(q, n),
      offers: async (q) => demoOffers(q),
      stays: async (q, n) => demoStays(q, n),
      rates: () => rates().catch(() => ({ USD: 1.08, EUR: 1 })),
      ids: { month: "demo", offers: "demo", stays: "demo" },
    };
  }
  const k = s.keys;
  return {
    month: k.travelpayouts ? (q, n) => tpMonth(k.travelpayouts, q, n) : null,
    offers: k.duffel ? (q) => duffelOffers(k.duffel, q) : null,
    stays: k.liteapi ? (q, n) => liteStays(k.liteapi, q, n) : null,
    rates,
    ids: { month: "travelpayouts", offers: "duffel", stays: "liteapi" },
  };
}

/** Cuantos vuelos distintos (destino y fechas) se cotizan con hotel. */
export const STAY_CANDIDATES = 16;

/** Corre `fn` sobre todos los items, de a `n` a la vez. */
export async function pool<T, R>(items: T[], n: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, worker));
  return out;
}

export const stayKey = (dest: string, checkin: string, checkout: string) => `${dest}|${checkin}|${checkout}`;

/** Noches de estadia para un vuelo: hasta la vuelta, o las minimas si es solo ida. */
export function stayDates(q: Query, f: Pick<Flight, "depart" | "ret">): [string, string] {
  const checkin = f.depart.slice(0, 10);
  if (f.ret) return [checkin, f.ret.slice(0, 10)];
  if (q.when === "exact") return [checkin, q.ret > checkin ? q.ret : addDays(checkin, q.nightsMin)];
  return [checkin, addDays(checkin, Math.max(1, q.nightsMin))];
}

/** Pasa el precio a la moneda de destino; si no hay cotizacion lo deja como esta. */
function inCurrency<T extends Flight | Stay>(x: T, to: string, table: Rates): T {
  if (x.currency === to) return x;
  const p = convert(x.price, x.currency, to, table);
  return p == null ? x : { ...x, price: Math.round(p), currency: to, original: { price: x.price, currency: x.currency } };
}

/** De cada grupo (misma clave) deja el mas barato. */
function cheapestBy<T extends { price: number }>(list: T[], key: (x: T) => string): T[] {
  const m = new Map<string, T>();
  for (const x of list) {
    const k = key(x);
    const cur = m.get(k);
    if (!cur || x.price < cur.price) m.set(k, x);
  }
  return [...m.values()].sort((a, b) => a.price - b.price);
}

/** Fechas de ida y vuelta para muestrear con Duffel cuando no hay calendario (sin clave de Aviasales). */
export function samplePairs(q: Query, max = 6, now = today()): [string, string | null][] {
  const nights = Math.round((q.nightsMin + q.nightsMax) / 2);
  return sampleCheckins(q, max, now).map((d) => [d, hasReturn(q) ? addDays(d, nights) : null]);
}

export interface Progress {
  (done: number, total: number, what: string): void;
}

export async function search(q: Query, settings: Settings, src: Sources, onProgress: Progress = () => {}, now = today()): Promise<SearchResult> {
  const currency = settings.currency;
  const result: SearchResult = {
    flights: [],
    stays: {},
    staysPriced: false,
    estimates: [],
    currency,
    notOnSale: [],
    sources: [],
    notes: [],
    errors: [],
    at: Date.now(),
  };
  const used = new Set<SourceId>();
  // Un mismo error en varios meses (una clave mala) sale una sola vez; uno de clave, sin el mes.
  const fail = (what: string, e: unknown) => {
    const msg = (e as Error).message ?? String(e);
    if (result.errors.some((x) => x.endsWith(msg))) return;
    const keyError = e instanceof HttpError && (e.status === 401 || e.status === 403);
    result.errors.push(keyError ? msg : `${what}: ${msg}`);
  };

  let table: Rates = {};
  try {
    table = await src.rates();
  } catch {
    result.notes.push("Couldn't get exchange rates: prices stay in each source's currency.");
  }

  const n = travellers(q);
  const direct = q.filters.maxStops === 0;
  const { onSale, later } = scanMonths(q, now);
  if (q.when !== "exact") result.notOnSale = later;

  // ---------- vuelos ----------
  if (needsFlight(q)) {
    let flights: Flight[] = [];
    if (q.when === "exact") {
      const ret = hasReturn(q) ? q.ret : null;
      if (src.offers && q.destination) {
        try {
          onProgress(0, 1, "Live fares");
          flights = await src.offers({ origin: q.origin, destination: q.destination, depart: q.depart, ret, adults: q.adults, children: q.children, maxStops: q.filters.maxStops });
          used.add(src.ids.offers);
        } catch (e) {
          fail("Live fares", e);
        }
      } else if (src.month) {
        try {
          onProgress(0, 1, "Recent fares");
          const all = await src.month({ origin: q.origin, destination: q.destination, month: month(q.depart), roundTrip: q.roundTrip, direct, currency }, n);
          flights = all.filter((f) => fits(q, f.depart, f.ret, now));
          used.add(src.ids.month);
        } catch (e) {
          fail("Recent fares", e);
        }
      } else result.errors.push("Add a Duffel or Aviasales key in Settings to search flights to anywhere.");
    } else if (src.month) {
      let done = 0;
      const months = await pool(onSale, 3, async (m) => {
        try {
          const list = await src.month!({ origin: q.origin, destination: q.destination, month: m, roundTrip: q.roundTrip, direct, currency }, n);
          return list.filter((f) => fits(q, f.depart, f.ret, now));
        } catch (e) {
          fail(`Fares for ${m}`, e);
          return [];
        } finally {
          onProgress(++done, onSale.length, "Scanning months");
        }
      });
      flights = months.flat();
      if (onSale.length) used.add(src.ids.month);
    } else if (src.offers && q.destination) {
      // Sin calendario: unas pocas fechas repartidas en el rango, en vivo.
      const pairs = samplePairs(q, 6, now).filter(([d]) => d <= addDays(now, 330));
      let done = 0;
      const lists = await pool(pairs, 2, async ([d, r]) => {
        try {
          const offers = await src.offers!({ origin: q.origin, destination: q.destination, depart: d, ret: r, adults: q.adults, children: q.children, maxStops: q.filters.maxStops });
          return offers.slice(0, 5);
        } catch (e) {
          fail(`Live fares for ${d}`, e);
          return [];
        } finally {
          onProgress(++done, pairs.length, "Sampling dates");
        }
      });
      flights = lists.flat();
      used.add(src.ids.offers);
      result.notes.push(`Checked ${pairs.length} sample dates with live fares. Add an Aviasales key to scan every day.`);
    } else {
      result.errors.push(q.destination ? "Add an Aviasales or Duffel key in Settings to search flights." : "Searching anywhere needs an Aviasales key (Settings).");
    }
    result.flights = cheapestBy(
      flights.map((f) => inCurrency(f, currency, table)),
      (f) => `${f.origin}${f.destination}${f.depart}${f.ret}${f.airline}${f.stops}`,
    );
  }

  // ---------- estadias ----------
  if (needsStay(q)) {
    if (!src.stays) {
      if (q.kind === "stay") result.errors.push("Add a LiteAPI key in Settings to search stays.");
      else result.notes.push("Stays not priced: add a LiteAPI key in Settings. Showing flights only.");
    } else {
      const wanted: { dest: string; checkin: string; checkout: string }[] = [];
      if (q.kind === "stay") {
        for (const d of sampleCheckins(q, 6, now)) {
          const nights = q.when === "exact" ? diffDays(q.depart, q.ret) : q.nightsMin;
          wanted.push({ dest: q.destination, checkin: d, checkout: addDays(d, nights) });
        }
      } else {
        // Los vuelos mas baratos de destinos y fechas distintos que pasan los filtros de vuelo.
        const seen = new Set<string>();
        for (const f of result.flights) {
          if (!passes(flightTrip(f, currency), q.filters)) continue;
          const [checkin, checkout] = stayDates(q, f);
          const k = stayKey(f.destination, checkin, checkout);
          if (seen.has(k) || !place(f.destination)) continue;
          seen.add(k);
          wanted.push({ dest: f.destination, checkin, checkout });
          if (wanted.length >= STAY_CANDIDATES) break;
        }
      }
      let done = 0;
      await pool(wanted, 3, async (w) => {
        const nights = diffDays(w.checkin, w.checkout);
        try {
          const list = await src.stays!(
            { place: place(w.dest)!, checkin: w.checkin, checkout: w.checkout, adults: q.adults, children: q.children, rooms: q.rooms, currency, nationality: settings.nationality, minStars: q.filters.minStars },
            nights,
          );
          result.stays[stayKey(w.dest, w.checkin, w.checkout)] = list.map((s) => inCurrency(s, currency, table));
        } catch (e) {
          fail(`Stays in ${w.dest} ${w.checkin}`, e);
        } finally {
          onProgress(++done, wanted.length, "Pricing stays");
        }
      });
      result.staysPriced = true;
      if (q.kind === "flight+stay" && wanted.length >= STAY_CANDIDATES) {
        result.notes.push(`Stays priced for the ${STAY_CANDIDATES} cheapest flights with different dates. Narrow the dates or add filters to see others.`);
      }
      if (wanted.length) used.add(src.ids.stays);
    }
  }

  // ---------- meses que todavia no se venden ----------
  if (needsFlight(q) && later.length) {
    result.estimates = seasonalEstimates(q, combine(result, q, q.filters), later);
    if (result.estimates.length) {
      result.notes.push("Months more than ~11 months out aren't on sale yet: they show a seasonal estimate from the same month a year earlier.");
    }
  }

  result.sources = [...used];
  return result;
}

function flightTrip(f: Flight, currency: string): Trip {
  return {
    id: f.id,
    flight: f,
    stay: null,
    total: f.price,
    flightPrice: f.price,
    stayPrice: null,
    currency,
    depart: f.depart.slice(0, 10),
    ret: f.ret?.slice(0, 10) ?? null,
    nights: f.ret ? diffDays(f.depart.slice(0, 10), f.ret.slice(0, 10)) : null,
    destination: f.destination,
    estimate: false,
  };
}

function stayTrip(s: Stay, dest: string, currency: string): Trip {
  return {
    id: s.id,
    flight: null,
    stay: s,
    total: s.price,
    flightPrice: null,
    stayPrice: s.price,
    currency,
    depart: s.checkin,
    ret: s.checkout,
    nights: s.nights,
    destination: dest,
    estimate: false,
  };
}

const stayOk = (s: Stay, f: Filters) => s.stars >= f.minStars && (!f.minRating || (s.rating ?? 0) >= f.minRating) && !(f.refundable && s.refundable === false);

/** Los viajes de un resultado segun los filtros: cada vuelo con el hotel mas barato que los pasa. */
export function combine(r: SearchResult, q: Query, f: Filters): Trip[] {
  const out: Trip[] = [];
  if (q.kind === "stay") {
    for (const [key, list] of Object.entries(r.stays)) {
      const dest = key.split("|")[0];
      for (const s of list.filter((s) => stayOk(s, f)).slice(0, 12)) out.push(stayTrip(s, dest, r.currency));
    }
    return out;
  }
  for (const fl of r.flights) {
    const t = flightTrip(fl, r.currency);
    if (q.kind === "flight+stay" && r.staysPriced) {
      const [checkin, checkout] = stayDates(q, fl);
      const best = r.stays[stayKey(fl.destination, checkin, checkout)]?.find((s) => stayOk(s, f));
      if (!best) continue;
      Object.assign(t, { id: `${fl.id}+${best.id}`, stay: best, stayPrice: best.price, total: fl.price + best.price, nights: diffDays(checkin, checkout) });
    }
    out.push(t);
  }
  return [...out, ...r.estimates];
}

/**
 * Para cada mes que todavia no se vende, el viaje mas barato del mismo mes un año antes, corrido
 * doce meses. Es una referencia de temporada, no un precio: sale marcado como estimacion.
 */
export function seasonalEstimates(q: Query, trips: Trip[], later: string[]): Trip[] {
  const out: Trip[] = [];
  for (const m of later) {
    const prev = month(addMonths(`${m}-01`, -12));
    const best = trips.filter((t) => !t.estimate && month(t.depart) === prev).sort((a, b) => a.total - b.total)[0];
    if (!best) continue;
    const depart = addMonths(best.depart, 12);
    out.push({ ...best, id: `est:${m}:${best.id}`, depart, ret: best.ret ? addMonths(best.ret, 12) : null, estimate: true });
  }
  return q.destination ? out : out.slice(0, 6);
}

/** El total mas barato de cada dia de salida, para el calendario. */
export function calendar(trips: Trip[]): DayPrice[] {
  const m = new Map<string, number>();
  for (const t of trips) {
    const cur = m.get(t.depart);
    if (cur == null || t.total < cur) m.set(t.depart, t.total);
  }
  return [...m.entries()].map(([date, total]) => ({ date, total })).sort((a, b) => a.date.localeCompare(b.date));
}

/** Las demas estadias para el viaje de un vuelo (la hoja de detalle deja elegir otra). */
export function staysFor(r: SearchResult, q: Query, t: Trip): Stay[] {
  if (!t.flight) return t.stay ? [t.stay] : [];
  const [checkin, checkout] = stayDates(q, t.flight);
  return r.stays[stayKey(t.flight.destination, checkin, checkout)] ?? [];
}

/**
 * Cotiza hoteles para vuelos que todavia no los tienen (al tocar un dia del calendario en vuelo +
 * hotel): hasta `max` fechas distintas. Escribe en `r.stays`; devuelve cuantas cotizo.
 */
export async function priceStaysFor(r: SearchResult, q: Query, flights: Flight[], settings: Settings, src = sourcesFor(settings), max = 3): Promise<number> {
  if (!src.stays) return 0;
  const wanted: [string, string, string][] = [];
  for (const f of flights) {
    const [checkin, checkout] = stayDates(q, f);
    const k = stayKey(f.destination, checkin, checkout);
    if (k in r.stays || wanted.some((w) => stayKey(...w) === k) || !place(f.destination)) continue;
    wanted.push([f.destination, checkin, checkout]);
    if (wanted.length >= max) break;
  }
  const table = await src.rates().catch(() => ({}) as Rates);
  await pool(wanted, 3, async ([dest, checkin, checkout]) => {
    const list = await src.stays!(
      { place: place(dest)!, checkin, checkout, adults: q.adults, children: q.children, rooms: q.rooms, currency: r.currency, nationality: settings.nationality, minStars: q.filters.minStars },
      diffDays(checkin, checkout),
    );
    r.stays[stayKey(dest, checkin, checkout)] = list.map((s) => inCurrency(s, r.currency, table));
  });
  return wanted.length;
}

/** "Check live price": las ofertas en vivo para la ruta y las fechas de un viaje, en la moneda de Ajustes. */
export async function liveFares(t: Trip, q: Query, settings: Settings, src = sourcesFor(settings)): Promise<Flight[]> {
  if (!src.offers || !t.flight) return [];
  const table = await src.rates().catch(() => ({}) as Rates);
  const list = await src.offers({
    origin: t.flight.origin,
    destination: t.flight.destination,
    depart: t.depart,
    ret: t.flight.ret ? t.ret : null,
    adults: q.adults,
    children: q.children,
    maxStops: q.filters.maxStops,
  });
  return list.map((f) => inCurrency(f, settings.currency, table));
}
