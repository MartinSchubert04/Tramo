// Busquedas vigiladas: se guardan con su historial del precio mas barato y se vuelven a correr solas
// (al abrir la app, al volver a ella y cada tanto mientras sigue abierta o en segundo plano) o a
// mano. Asi se ve si un viaje bajo o subio. Cada una puede tener una alerta: si el mas barato baja
// del precio elegido, llega una notificacion del sistema (una vez por cada baja, no en cada
// revision). Si Android cierra la app, se revisa al volver a abrirla.
import { applyFilters } from "./filters";
import { money } from "./format";
import { notify } from "./native";
import { title } from "./query";
import { combine, search, sourcesFor } from "./search";
import { app } from "./store.svelte";
import type { Money, Query, Watch } from "./types";

/** Cada cuanto se revisa una vigilada: mas seguido si tiene alerta. */
const STALE = 12 * 3600_000;
const STALE_ALERT = 3 * 3600_000;
const KEEP = 30;

export const sameQuery = (a: Query, b: Query) => JSON.stringify(a) === JSON.stringify(b);

export const watchOf = (q: Query) => app.data.watches.find((w) => sameQuery(w.query, q));

/** Lo que cambio el ultimo precio respecto del anterior (negativo: bajo). null sin dos datos. */
export function delta(w: Watch): number | null {
  const h = w.history;
  if (h.length < 2) return null;
  const [a, b] = h.slice(-2);
  return a.currency === b.currency ? b.total - a.total : null;
}

export const lastPrice = (w: Watch) => w.history.at(-1) ?? null;

/** Anota el precio mas barato de una corrida. */
export function record(w: Watch, total: number, currency: string, at = Date.now()) {
  w.history = [...w.history, { at, total, currency }].slice(-KEEP);
}

/**
 * Si un precio nuevo merece aviso: esta por debajo de la alerta (misma moneda) y es la primera
 * vez o bajo mas que el ultimo aviso. Devuelve el `notified` que queda: el precio avisado, el
 * anterior si no hay aviso, o null si volvio a subir por encima de la alerta (para avisar de nuevo
 * la proxima vez que baje).
 */
export function alertFor(target: Money | null, notified: number | null, total: number, currency: string): { send: boolean; notified: number | null } {
  if (!target || target.currency !== currency) return { send: false, notified };
  if (total > target.price) return { send: false, notified: null };
  if (notified != null && total >= notified) return { send: false, notified };
  return { send: true, notified: total };
}

/** Pone o saca la alerta de una vigilada. */
export function setTarget(w: Watch, target: Money | null) {
  w.target = target;
  w.notified = null;
}

export function addWatch(q: Query, cheapest: { total: number; currency: string } | null): Watch {
  const w: Watch = { id: crypto.randomUUID(), query: structuredClone($state.snapshot(q)), created: Date.now(), history: [], target: null, notified: null };
  if (cheapest) record(w, cheapest.total, cheapest.currency);
  app.data.watches = [w, ...app.data.watches];
  return app.data.watches[0];
}

export function removeWatch(id: string) {
  app.data.watches = app.data.watches.filter((w) => w.id !== id);
}

export const running = $state<{ ids: string[] }>({ ids: [] });

/** Vuelve a correr una vigilada, anota el mas barato que pasa sus filtros y avisa si bajo. */
export async function refresh(w: Watch): Promise<number | null> {
  running.ids = [...running.ids, w.id];
  try {
    const s = app.data.settings;
    const r = await search(w.query, s, sourcesFor(s));
    const best = applyFilters(combine(r, w.query, w.query.filters), { ...w.query.filters, sort: "total" }).find((t) => !t.estimate);
    if (!best) return null;
    record(w, best.total, best.currency);
    const a = alertFor(w.target, w.notified, best.total, best.currency);
    w.notified = a.notified;
    if (a.send) await notify("Bajó el precio", `${title(w.query)}: ${money(best.total, best.currency)} (tu alerta: ${money(w.target!.price, w.target!.currency)})`);
    return best.total;
  } finally {
    running.ids = running.ids.filter((id) => id !== w.id);
  }
}

let sweeping = false;

/** Las vigiladas que hace rato no se revisan, de a una. */
export async function refreshStale() {
  if (sweeping) return;
  sweeping = true;
  try {
    for (const w of app.data.watches) {
      const last = w.history.at(-1)?.at ?? 0;
      if (Date.now() - last > (w.target ? STALE_ALERT : STALE)) await refresh(w).catch(() => null);
    }
  } finally {
    sweeping = false;
  }
}

/** Los puntos de la linea de tendencia (SVG "x,y x,y"), del precio mas viejo al mas nuevo. */
export function sparkline(w: Watch, width: number, height: number): string {
  const v = w.history.map((h) => h.total);
  if (v.length < 2) return "";
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  const y = (x: number) => (hi === lo ? height / 2 : 2 + (1 - (x - lo) / (hi - lo)) * (height - 4));
  return v.map((x, i) => `${Math.round((i / (v.length - 1)) * width)},${Math.round(y(x))}`).join(" ");
}
