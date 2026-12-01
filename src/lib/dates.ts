// Fechas como texto YYYY-MM-DD, calculadas en UTC para que la zona horaria del celular no corra
// un dia. Tambien que meses barre una busqueda y hasta cuando venden las aerolineas.
import type { Query } from "./types";

/** Las aerolineas abren la venta unos 330 a 360 dias antes: despues de eso no hay precios. */
export const SALE_DAYS = 330;

const DAY = 86_400_000;

export const iso = (d: Date) => d.toISOString().slice(0, 10);
export const parse = (s: string) => new Date(`${s.slice(0, 10)}T00:00:00Z`);
export const today = () => iso(new Date());
export const addDays = (s: string, n: number) => iso(new Date(parse(s).getTime() + n * DAY));
export const diffDays = (a: string, b: string) => Math.round((parse(b).getTime() - parse(a).getTime()) / DAY);
export const weekday = (s: string) => parse(s).getUTCDay();
export const month = (s: string) => s.slice(0, 7);

export function addMonths(s: string, n: number): string {
  const d = parse(s);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d.getUTCDate(), last));
  return iso(target);
}

/** Ultimo dia de un mes (YYYY-MM). */
export function monthEnd(m: string): string {
  const [y, mo] = m.split("-").map(Number);
  return iso(new Date(Date.UTC(y, mo, 0)));
}

/** Los meses (YYYY-MM) entre dos fechas, ambas incluidas. */
export function monthsBetween(a: string, b: string): string[] {
  const out: string[] = [];
  let cur = `${month(a)}-01`;
  while (month(cur) <= month(b)) {
    out.push(month(cur));
    cur = addMonths(cur, 1);
  }
  return out;
}

/** Ultima fecha con precios a la venta, contando desde hoy. */
export const saleLimit = (now = today()) => addDays(now, SALE_DAYS);

/** Rango de salidas posibles de una busqueda: [primera, ultima]. */
export function departWindow(q: Query, now = today()): [string, string] {
  const first = addDays(now, 1);
  if (q.when === "exact") return [q.depart, q.depart];
  if (q.when === "range") {
    // La ultima salida tiene que dejar lugar para las noches minimas antes de la vuelta.
    const last = q.roundTrip || q.kind !== "flight" ? addDays(q.to, -q.nightsMin) : q.to;
    return [q.from < first ? first : q.from, last];
  }
  return [first, addDays(addMonths(now, q.horizon), -1)];
}

/** Meses a barrer, separados en los que ya se venden y los que todavia no. */
export function scanMonths(q: Query, now = today()): { onSale: string[]; later: string[] } {
  const [a, b] = departWindow(q, now);
  if (b < a) return { onSale: [], later: [] };
  const limit = saleLimit(now);
  const all = monthsBetween(a, b);
  return { onSale: all.filter((m) => `${m}-01` <= limit), later: all.filter((m) => `${m}-01` > limit) };
}

/** Si una salida (y su vuelta) entran en la busqueda. */
export function fits(q: Query, depart: string, ret: string | null, now = today()): boolean {
  const [a, b] = departWindow(q, now);
  const d = depart.slice(0, 10);
  if (d < a || d > b) return false;
  if (q.when === "exact") {
    return !q.roundTrip || q.kind === "stay" || !ret || ret.slice(0, 10) === q.ret;
  }
  if (!ret) return !q.roundTrip || q.kind === "stay";
  const n = diffDays(d, ret.slice(0, 10));
  if (n < q.nightsMin || n > q.nightsMax) return false;
  return q.when !== "range" || ret.slice(0, 10) <= q.to;
}

/**
 * Fechas de entrada para buscar solo estadias en un rango: hasta `max` salidas repartidas en la
 * ventana, preferentemente viernes (empiezan un fin de semana).
 */
export function sampleCheckins(q: Query, max = 6, now = today()): string[] {
  const [a, b] = departWindow(q, now);
  if (q.when === "exact") return [q.depart];
  const span = diffDays(a, b);
  if (span < 0) return [];
  const out: string[] = [];
  for (let i = 0; i < max; i++) {
    let d = addDays(a, Math.round((span * i) / Math.max(1, max - 1)));
    const shift = (5 - weekday(d) + 7) % 7;
    if (diffDays(d, b) >= shift) d = addDays(d, shift);
    if (!out.includes(d)) out.push(d);
  }
  return out;
}
