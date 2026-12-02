// Aerolineas Argentinas, desde su propia API (la que usa aerolineas.com.ar): con flexDates da el
// precio mas barato de cada dia del mes, por tramo, en pesos y con impuestos. La API pide un token
// anonimo que saca la pagina: se abre una busqueda en el WebView, el HOOK guarda el token
// (window.__tramoHeaders) y las demas consultas se hacen desde ahi con el.
//
// Se piden calendarios de solo ida por direccion y mes y los ida y vuelta se arman aca: el
// calendario de ida y vuelta solo cotiza vueltas posteriores a la ida elegida. Cada calendario se
// guarda 15 minutos (un mes de vuelta sirve para dos meses de ida).
//
// La API frena a quien consulta rapido: despues de unas 6 consultas seguidas responde sin CORS (en
// la pagina se ve como "Failed to fetch") durante uno o dos minutos. Medido el 2026-12-02: a una
// cada 6 segundos aguanta 14 seguidas. Por eso van 4 de entrada y despues una cada 6 segundos; si
// igual frena, se espera un minuto y se reintenta una vez.
import { addMonths, diffDays, month } from "../dates";
import { cityCode } from "../places";
import type { ExactQuery, Flight, MonthQuery, Segment } from "../types";
import { oneWay, pairLegs, type Leg } from "./legs";
import { capture, pageFetch, run, serial } from "./scraper";

export const SITE = "aerolineas";
const API = "https://api.aerolineas.com.ar/v1/flights/offers";
const HEADERS = 'Object.assign({ "X-Channel-Id": "WEB_AR" }, (window.__tramoHeaders || {})["api.aerolineas.com.ar"] || {})';

interface ArSegment {
  flightNumber: number;
  airline: string;
  departure: string;
  arrival: string;
  origin: string;
  destination: string;
}

interface ArDay {
  departure: string;
  leg?: { segments: ArSegment[]; stops: number; totalDuration: number };
  offerDetails?: { fare: { total: number } };
  soldOut?: boolean;
}

export interface ArCalendar {
  searchMetadata?: { currency?: string };
  calendarOffers?: Record<string, ArDay[]>;
}

interface Trip {
  origin: string;
  destination: string;
  depart: string;
  ret: string | null;
  adults: number;
  children: number;
}

const ymd = (d: string) => d.slice(0, 10).replaceAll("-", "");

function params(t: Trip, flex: boolean): string {
  const o = cityCode(t.origin);
  const d = cityCode(t.destination);
  const legs = [`leg=${o}-${d}-${ymd(t.depart)}`, ...(t.ret ? [`leg=${d}-${o}-${ymd(t.ret)}`] : [])];
  return `adt=${t.adults}&inf=0&chd=${t.children}&flexDates=${flex}&cabinClass=Economy&flightType=${t.ret ? "ROUND_TRIP" : "ONE_WAY"}&${legs.join("&")}`;
}

/** La busqueda en aerolineas.com.ar (donde se compra), con esas fechas. */
export const arLink = (t: Trip) => `https://www.aerolineas.com.ar/flights-offers?${params(t, false)}`;
export const arApi = (t: Trip) => `${API}?${params(t, true)}`;

const seg = (s: ArSegment): Segment => ({ from: s.origin, to: s.destination, depart: s.departure, arrive: s.arrival, carrier: s.airline, number: `${s.airline}${s.flightNumber}` });

/** Los dias con precio de un tramo del calendario ("0" ida, "1" vuelta). */
export function arLegs(cal: ArCalendar, index: string, travellers: number): Leg[] {
  const currency = cal.searchMetadata?.currency ?? "ARS";
  return (cal.calendarOffers?.[index] ?? [])
    .filter((d) => !d.soldOut && d.leg?.segments.length && d.offerDetails)
    .map((d) => {
      const segs = d.leg!.segments.map(seg);
      return {
        from: segs[0].from,
        to: segs.at(-1)!.to,
        depart: segs[0].depart,
        // El calendario cotiza por pasajero.
        price: d.offerDetails!.fare.total * travellers,
        currency,
        stops: d.leg!.stops,
        minutes: d.leg!.totalDuration,
        airline: segs[0].carrier,
        segments: segs,
      };
    });
}

const BURST = 4;
const GAP = 6_000;
const COOLDOWN = 60_000;

/** Cubeta de consultas: cuantas se pueden hacer ya y desde cuando se cuenta. */
export interface Pace {
  tokens: number;
  at: number;
}

/** Cuanto esperar antes de la proxima consulta, y la cubeta despues de hacerla. */
export function nextSlot(p: Pace, now: number): { wait: number; pace: Pace } {
  const tokens = Math.min(BURST, p.tokens + (now - p.at) / GAP);
  if (tokens >= 1) return { wait: 0, pace: { tokens: tokens - 1, at: now } };
  const wait = Math.ceil((1 - tokens) * GAP);
  return { wait, pace: { tokens: 0, at: now + wait } };
}

/** Si el error es el freno de la API (la respuesta llega sin CORS). */
export const isThrottled = (e: unknown) => e instanceof Error && /failed to fetch|load failed|networkerror/i.test(e.message);

export const THROTTLED = "Aerolíneas Argentinas frenó las consultas por un rato (fueron muchas seguidas). Probá de nuevo en unos minutos.";

let pace: Pace = { tokens: BURST, at: 0 };
let blockedUntil = 0;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Espera su turno (las consultas ya van de a una por serial). */
async function slot() {
  const next = nextSlot(pace, Date.now());
  pace = next.pace;
  if (next.wait) await sleep(next.wait);
}

let ready = false;

async function fetchCalendar(t: Trip): Promise<ArCalendar> {
  if (Date.now() < blockedUntil) throw new Error(THROTTLED);
  try {
    return await fetchOnce(t);
  } catch (e) {
    if (!isThrottled(e)) throw e;
    // Frenado: un minuto quieto y otra vez; si sigue, se deja Aerolineas por esta busqueda.
    pace = { tokens: 0, at: Date.now() + COOLDOWN };
    await sleep(COOLDOWN);
    try {
      return await fetchOnce(t);
    } catch (e2) {
      if (!isThrottled(e2)) throw e2;
      blockedUntil = Date.now() + 2 * COOLDOWN;
      throw new Error(THROTTLED);
    }
  }
}

async function fetchOnce(t: Trip): Promise<ArCalendar> {
  await slot();
  if (!ready) {
    // La pagina hace la primera consulta (y saca el token); esa misma respuesta sirve.
    const body = await capture(SITE, `https://www.aerolineas.com.ar/flights-offers?${params(t, true)}`, String.raw`api\.aerolineas\.com\.ar/v1/flights/offers`);
    ready = true;
    return JSON.parse(body) as ArCalendar;
  }
  try {
    return JSON.parse(await run(SITE, pageFetch(arApi(t), HEADERS))) as ArCalendar;
  } catch (e) {
    // Token vencido: se vuelve a abrir la pagina.
    if (!(e instanceof Error) || !/HTTP 40[13]/.test(e.message)) throw e;
    ready = false;
    return fetchOnce(t);
  }
}

const TTL = 15 * 60_000;
const cache = new Map<string, { at: number; legs: Promise<Leg[]> }>();

/** El calendario de solo ida de una direccion en un mes (por viajero se multiplica en arLegs). */
function calendar(from: string, to: string, m: string, adults: number, children: number): Promise<Leg[]> {
  const key = `${cityCode(from)}-${cityCode(to)}-${m}-${adults}-${children}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.legs;
  const legs = serial(SITE, () => fetchCalendar({ origin: from, destination: to, depart: `${m}-15`, ret: null, adults, children })).then((cal) =>
    arLegs(cal, "0", adults + children).filter((l) => month(l.depart) === m),
  );
  legs.catch(() => cache.delete(key));
  cache.set(key, { at: Date.now(), legs });
  return legs;
}

/** Un mes: las idas del mes y, con vuelta, las vueltas del mismo mes y del siguiente, por noches. */
export async function arMonth(q: MonthQuery): Promise<Flight[]> {
  const ok = (l: Leg) => !q.direct || l.stops === 0;
  const chd = q.children.length;
  const outs = (await calendar(q.origin, q.destination, q.month, q.adults, chd)).filter(ok);
  const link = (o: Leg, r: Leg | null) => arLink({ origin: q.origin, destination: q.destination, depart: o.depart, ret: r?.depart ?? null, adults: q.adults, children: chd });
  if (!q.roundTrip) return oneWay(outs, "aerolineas", true, (l) => link(l, null));
  const next = month(addMonths(`${q.month}-01`, 1));
  const rets = (await Promise.all([q.month, next].map((m) => calendar(q.destination, q.origin, m, q.adults, chd)))).flat().filter(ok);
  return pairLegs(outs, rets, q.nightsMin, q.nightsMax, "aerolineas", true, link);
}

/** Fechas exactas: el dia pedido de cada calendario. */
export async function arExact(q: ExactQuery): Promise<Flight[]> {
  const chd = q.children.length;
  const ok = (l: Leg, d: string) => l.depart.slice(0, 10) === d.slice(0, 10) && (q.maxStops == null || l.stops <= q.maxStops);
  const t: Trip = { origin: q.origin, destination: q.destination, depart: q.depart, ret: q.ret, adults: q.adults, children: chd };
  const outs = (await calendar(q.origin, q.destination, month(q.depart), q.adults, chd)).filter((l) => ok(l, q.depart));
  if (!q.ret) return oneWay(outs, "aerolineas", true, () => arLink(t));
  const rets = (await calendar(q.destination, q.origin, month(q.ret), q.adults, chd)).filter((l) => ok(l, q.ret!));
  const nights = diffDays(q.depart.slice(0, 10), q.ret.slice(0, 10));
  return pairLegs(outs, rets, nights, nights, "aerolineas", true, () => arLink(t));
}
