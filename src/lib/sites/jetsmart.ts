// JetSMART: su cache de tarifas (la que usa jetsmart.com para el calendario) da el precio mas
// barato de cada vuelo por fecha, con impuestos, en pesos y en dolares. Responde a un pedido comun,
// sin navegador: va por http() como las APIs. Vuela entre aeropuertos (AEP, EZE), no ciudades: un
// codigo de ciudad se abre en sus aeropuertos.
import { addMonths, month, monthEnd } from "../dates";
import { http } from "../native";
import { airportsOf } from "../places";
import type { Flight, MonthQuery } from "../types";
import { oneWay, pairLegs, type Leg } from "./legs";

type Money = Record<string, number>;

export interface JsFare {
  dep: string;
  arr: string;
  date: string;
  fn: string;
  cc: string;
  /** Precio con impuestos, por moneda. */
  pi: Money;
}

export const jsPath = (dep: string, arr: string, m: string) =>
  `/availability/plain?_agg=&_meta=&bt_date=${m}-01+00%3A00%3A00&bt_date=${monthEnd(m)}+24%3A00%3A00&pov_c=AR&dep=${dep}&arr=${arr}`;

/** JetSMART da pesos y dolares; para otra moneda, dolares (despues se convierten). */
const jsCurrency = (c: string) => (c === "ARS" ? "ars" : "usd");

export const jsLink = () => "https://jetsmart.com/ar/es/";

export function jsLegs(body: { availability?: JsFare[] }, currency: string, travellers: number): Leg[] {
  const cur = jsCurrency(currency);
  return (body.availability ?? [])
    .filter((f) => f.pi?.[cur] > 0)
    .map((f) => {
      const depart = f.date.replace(" ", "T");
      return {
        from: f.dep,
        to: f.arr,
        depart,
        price: f.pi[cur] * travellers,
        currency: cur.toUpperCase(),
        stops: 0,
        minutes: null,
        airline: f.cc || "JA",
        segments: [{ from: f.dep, to: f.arr, depart, arrive: "", carrier: f.cc || "JA", number: `JA${f.fn}` }],
      };
    });
}

async function legs(from: string, to: string, m: string, currency: string, n: number): Promise<Leg[]> {
  const pairs = airportsOf(from).flatMap((a) => airportsOf(to).map((b) => [a, b] as const));
  const lists = await Promise.all(pairs.map(([a, b]) => http<{ availability?: JsFare[] }>("jetsmart", jsPath(a, b, m)).then((r) => jsLegs(r, currency, n))));
  return lists.flat();
}

export async function jsMonth(q: MonthQuery): Promise<Flight[]> {
  const n = q.adults + q.children.length;
  const outs = await legs(q.origin, q.destination, q.month, q.currency, n);
  if (!q.roundTrip) return oneWay(outs, "jetsmart", false, jsLink);
  // Las vueltas pueden caer el mes siguiente.
  const next = month(addMonths(`${q.month}-01`, 1));
  const rets = (await Promise.all([q.month, next].map((m) => legs(q.destination, q.origin, m, q.currency, n)))).flat();
  return pairLegs(outs, rets, q.nightsMin, q.nightsMax, "jetsmart", false, jsLink);
}
