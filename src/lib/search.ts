// El buscador: junta todas las fuentes prendidas (los sitios argentinos y las APIs con clave),
// barre los meses en paralelo, cotiza estadias para los mejores vuelos, pasa todo a la moneda de
// Ajustes y estima los meses que todavia no se venden. combine() arma los viajes (vuelo + hotel)
// desde lo encontrado segun los filtros, asi cambiar un filtro no vuelve a pedir nada.
//
// Quien da que (sites/ y providers/):
//   calendario (rangos y "proximos N meses")  Turismo City, Aerolineas, JetSMART; Aviasales con clave
//   fechas exactas y "Check live price"       Aerolineas, Despegar, Almundo; Duffel con clave
//   a cualquier lado                          Aviasales (con clave)
//   hoteles                                   LiteAPI (con clave)
//   "Use demo data" o sin ninguna fuente      demo.ts (marcado "Demo")
import { addDays, addMonths, diffDays, fits, month, sampleCheckins, scanMonths, today } from "./dates";
import { passes } from "./filters";
import { convert, rates, type Rates } from "./fx";
import { HttpError } from "./native";
import { place } from "./places";
import { demoMonth, demoOffers, demoStays } from "./providers/demo";
import { duffelOffers } from "./providers/duffel";
import { liteStays, type LiteSearch } from "./providers/liteapi";
import { tpMonth } from "./providers/travelpayouts";
import { hasReturn, needsFlight, needsStay, travellers } from "./query";
import { almundoExact } from "./sites/almundo";
import { arExact, arMonth } from "./sites/aerolineas";
import { despegarExact } from "./sites/despegar";
import { jsMonth } from "./sites/jetsmart";
import { canScrape, ChallengeError } from "./sites/scraper";
import { tcMonth } from "./sites/turismocity";
import type { DayPrice, ExactQuery, Filters, Flight, MonthQuery, Query, SearchResult, Settings, SiteId, SourceId, Stay, Trip } from "./types";

/** Una fuente de vuelos: un mes (calendario), fechas exactas, o las dos. */
export interface FlightProvider {
  id: SourceId;
  month?: (q: MonthQuery) => Promise<Flight[]>;
  exact?: (q: ExactQuery) => Promise<Flight[]>;
  /** Sirve sin destino ("a cualquier lado"). */
  anywhere?: boolean;
}

/** Las fuentes de una busqueda. */
export interface Sources {
  flights: FlightProvider[];
  stays: ((s: LiteSearch, nights: number) => Promise<Stay[]>) | null;
  staysId: SourceId;
  rates: () => Promise<Rates>;
}

/** Los sitios argentinos: si necesitan el WebView del APK y que dan. */
export const SITES: { id: SiteId; name: string; browser: boolean; url: string; gives: string }[] = [
  { id: "turismocity", name: "Turismo City", browser: true, url: "https://www.turismocity.com.ar/", gives: "Calendario: lo más barato que venden las agencias y aerolíneas del país, día por día y con meses de anticipación" },
  { id: "aerolineas", name: "Aerolíneas Argentinas", browser: true, url: "https://www.aerolineas.com.ar/", gives: "Las tarifas de la aerolínea para cada día del mes, precio final en pesos" },
  { id: "jetsmart", name: "JetSMART", browser: false, url: "https://jetsmart.com/ar/es/", gives: "Su calendario de tarifas, con impuestos" },
  { id: "despegar", name: "Despegar", browser: true, url: "https://www.despegar.com.ar/", gives: "Fechas exactas: lo que vende Despegar, precio final" },
  { id: "almundo", name: "Almundo", browser: false, url: "https://almundo.com.ar/", gives: "Fechas exactas: lo que vende Almundo, precio final" },
];

export const siteName = (id: SourceId) => SITES.find((s) => s.id === id)?.name ?? SOURCE_NAME[id] ?? id;

const SOURCE_NAME: Partial<Record<SourceId, string>> = { duffel: "Duffel", travelpayouts: "Aviasales", liteapi: "LiteAPI", demo: "Datos de ejemplo" };

/** De donde sale un precio, para el detalle. */
export const SOURCE_LABEL: Record<SourceId, string> = {
  turismocity: "Tarifa vista en Turismo City (agencias y aerolíneas del país)",
  aerolineas: "Tarifa de Aerolíneas Argentinas, precio final",
  jetsmart: "Calendario de tarifas de JetSMART, con impuestos",
  despegar: "Despegar, precio final",
  almundo: "Almundo, precio final",
  duffel: "Tarifa de la aerolínea en el momento (Duffel)",
  travelpayouts: "Tarifa vista en los últimos días (datos de Aviasales)",
  liteapi: "Tarifa del hotel (LiteAPI)",
  demo: "Datos de ejemplo",
};

/** Si un sitio se puede usar aca: prendido y, si necesita navegador, dentro del APK. */
export const siteOn = (s: Settings, id: SiteId) => s.sites[id] && (!SITES.find((x) => x.id === id)!.browser || canScrape());

function demoSources(): Sources {
  return {
    flights: [{ id: "demo", month: async (q) => demoMonth(q, q.adults + q.children.length), exact: async (q) => demoOffers(q), anywhere: true }],
    stays: async (q, n) => demoStays(q, n),
    staysId: "demo",
    rates: () => rates().catch(() => ({ USD: 1.08, EUR: 1, ARS: 1750 })),
  };
}

export function sourcesFor(s: Settings): Sources {
  if (s.demo) return demoSources();
  const k = s.keys;
  const flights: FlightProvider[] = [];
  if (siteOn(s, "turismocity")) flights.push({ id: "turismocity", month: tcMonth });
  if (siteOn(s, "aerolineas")) flights.push({ id: "aerolineas", month: arMonth, exact: arExact });
  if (siteOn(s, "jetsmart")) flights.push({ id: "jetsmart", month: jsMonth });
  if (siteOn(s, "despegar")) flights.push({ id: "despegar", exact: despegarExact });
  if (siteOn(s, "almundo")) flights.push({ id: "almundo", exact: almundoExact });
  if (k.travelpayouts) flights.push({ id: "travelpayouts", month: (q) => tpMonth(k.travelpayouts, q, q.adults + q.children.length), anywhere: true });
  if (k.duffel) flights.push({ id: "duffel", exact: (q) => duffelOffers(k.duffel, q) });
  if (!flights.length && !k.liteapi) return demoSources();
  return { flights, stays: k.liteapi ? (q, n) => liteStays(k.liteapi, q, n) : null, staysId: "liteapi", rates };
}

/** Todo sale de demo.ts ("Use demo data" o ninguna fuente disponible). */
export const isDemo = (s: Settings) => sourcesFor(s).flights.some((p) => p.id === "demo");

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

/** Fechas de ida y vuelta para muestrear con fuentes de fechas exactas cuando no hay calendario. */
export function samplePairs(q: Query, max = 6, now = today()): [string, string | null][] {
  const nights = Math.round((q.nightsMin + q.nightsMax) / 2);
  return sampleCheckins(q, max, now).map((d) => [d, hasReturn(q) ? addDays(d, nights) : null]);
}

export interface Progress {
  (done: number, total: number, what: string): void;
}

export const monthQuery = (q: Query, m: string, currency: string): MonthQuery => ({
  origin: q.origin,
  destination: q.destination,
  month: m,
  roundTrip: q.roundTrip,
  direct: q.filters.maxStops === 0,
  currency,
  nightsMin: q.nightsMin,
  nightsMax: q.nightsMax,
  adults: q.adults,
  children: q.children,
});

const exactQuery = (q: Query, depart: string, ret: string | null, currency: string): ExactQuery => ({
  origin: q.origin,
  destination: q.destination,
  depart,
  ret,
  adults: q.adults,
  children: q.children,
  maxStops: q.filters.maxStops,
  currency,
});

type Task = { p: FlightProvider; what: string; run: () => Promise<Flight[]> };

/** Que pedirle a cada fuente segun la busqueda. */
function flightTasks(q: Query, providers: FlightProvider[], onSale: string[], currency: string, now: string, notes: string[]): Task[] {
  const tasks: Task[] = [];
  const keep = (list: Flight[]) => list.filter((f) => fits(q, f.depart, f.ret, now));
  if (q.when === "exact") {
    const ret = hasReturn(q) ? q.ret : null;
    for (const p of providers) {
      if (p.exact) tasks.push({ p, what: siteName(p.id), run: () => p.exact!(exactQuery(q, q.depart, ret, currency)) });
      else if (p.month) tasks.push({ p, what: siteName(p.id), run: async () => keep(await p.month!(monthQuery(q, month(q.depart), currency))) });
    }
  } else if (providers.some((p) => p.month)) {
    for (const p of providers.filter((x) => x.month)) {
      for (const m of onSale) tasks.push({ p, what: `${siteName(p.id)} ${m}`, run: async () => keep(await p.month!(monthQuery(q, m, currency))) });
    }
  } else {
    // Sin calendario: unas pocas fechas repartidas en el rango, con las fuentes de fechas exactas.
    const pairs = samplePairs(q, 6, now).filter(([d]) => d <= addDays(now, 330));
    for (const p of providers) for (const [d, r] of pairs) tasks.push({ p, what: `${siteName(p.id)} ${d}`, run: async () => (await p.exact!(exactQuery(q, d, r, currency))).slice(0, 5) });
    notes.push(`Se probaron ${pairs.length} fechas sueltas. Prendé un sitio con calendario (Turismo City, Aerolíneas, JetSMART) para ver todos los días.`);
  }
  return tasks;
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
    blocked: [],
    notes: [],
    errors: [],
    at: Date.now(),
  };
  // Un mismo error en varios meses (una clave mala, un desafio) sale una sola vez, sin el mes.
  const fail = (what: string, e: unknown) => {
    if (e instanceof ChallengeError && !result.blocked.includes(e.site as SiteId)) result.blocked.push(e.site as SiteId);
    const msg = (e as Error).message ?? String(e);
    if (result.errors.some((x) => x.endsWith(msg))) return;
    const whole = e instanceof ChallengeError || (e instanceof HttpError && (e.status === 401 || e.status === 403));
    result.errors.push(whole ? msg : `${what}: ${msg}`);
  };

  let table: Rates = {};
  try {
    table = await src.rates();
  } catch {
    result.notes.push("No se pudieron traer las cotizaciones: los precios quedan en la moneda de cada sitio.");
  }

  const { onSale, later } = scanMonths(q, now);
  if (q.when !== "exact") result.notOnSale = later;

  // ---------- vuelos ----------
  if (needsFlight(q)) {
    const providers = src.flights.filter((p) => q.destination || p.anywhere);
    if (!providers.length) {
      result.errors.push(q.destination ? "No hay ningún sitio de vuelos prendido: prendé uno en Ajustes." : "Para buscar a cualquier lado hace falta la clave de Aviasales (Ajustes → APIs).");
    }
    const tasks = flightTasks(q, providers, onSale, currency, now, result.notes);
    const byProvider = new Map<FlightProvider, Task[]>();
    for (const t of tasks) byProvider.set(t.p, [...(byProvider.get(t.p) ?? []), t]);
    let done = 0;
    // Las fuentes van en paralelo; dentro de cada una, de a tres (las del WebView, de a una).
    const lists = await Promise.all(
      [...byProvider.values()].map((list) =>
        pool(list, 3, async (t) => {
          try {
            return await t.run();
          } catch (e) {
            fail(t.what, e);
            return [];
          } finally {
            onProgress(++done, tasks.length, byProvider.size > 1 ? `Buscando en ${byProvider.size} sitios` : `Buscando en ${siteName(list[0].p.id)}`);
          }
        }),
      ),
    );
    result.flights = cheapestBy(
      lists.flat(2).map((f) => inCurrency(f, currency, table)),
      (f) => `${f.origin}${f.destination}${f.depart}${f.ret}${f.airline}${f.stops}`,
    );
  }

  // ---------- estadias ----------
  if (needsStay(q)) {
    if (!src.stays) {
      if (q.kind === "stay") result.errors.push("Para buscar estadías hace falta la clave de LiteAPI (Ajustes → APIs).");
      else result.notes.push("Sin precios de estadía: hace falta la clave de LiteAPI (Ajustes → APIs). Se muestran solo los vuelos.");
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
          fail(`Estadías en ${w.dest} ${w.checkin}`, e);
        } finally {
          onProgress(++done, wanted.length, "Cotizando estadías");
        }
      });
      result.staysPriced = true;
      if (q.kind === "flight+stay" && wanted.length >= STAY_CANDIDATES) {
        result.notes.push(`Estadías cotizadas para los ${STAY_CANDIDATES} vuelos más baratos con fechas distintas. Acotá las fechas o usá filtros para ver otros.`);
      }
    }
  }

  // ---------- meses que todavia no se venden ----------
  if (needsFlight(q) && later.length) {
    result.estimates = seasonalEstimates(q, combine(result, q, q.filters), later);
    if (result.estimates.length) {
      result.notes.push("Los meses a más de ~11 meses todavía no están a la venta: se muestra una estimación con el mismo mes un año antes.");
    }
  }

  // De donde salio lo que se muestra.
  const used = new Set<SourceId>([...result.flights.map((f) => f.source), ...Object.values(result.stays).flat().map((x) => x.source)]);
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

/** Las fuentes que cotizan fechas exactas en el momento ("Check live price"). */
export const liveSources = (src: Sources) => src.flights.filter((p) => p.exact);

/**
 * "Check live price": lo que venden ahora las fuentes de fechas exactas (Aerolineas, Despegar,
 * Almundo, Duffel) para la ruta y las fechas de un viaje, en la moneda de Ajustes, del mas barato
 * al mas caro. Una fuente que falla no corta a las demas.
 */
export async function liveFares(t: Trip, q: Query, settings: Settings, src = sourcesFor(settings)): Promise<Flight[]> {
  if (!t.flight) return [];
  const table = await src.rates().catch(() => ({}) as Rates);
  const ex = exactQuery({ ...q, origin: t.flight.origin, destination: t.flight.destination }, t.depart, t.flight.ret ? t.ret : null, settings.currency);
  const lists = await Promise.all(liveSources(src).map((p) => p.exact!(ex).catch(() => [] as Flight[])));
  return lists
    .flat()
    .map((f) => inCurrency(f, settings.currency, table))
    .sort((a, b) => a.price - b.price);
}
