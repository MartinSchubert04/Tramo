// Busquedas vigiladas: se guardan con su historial del precio mas barato y se vuelven a correr al
// abrir la app (si pasaron mas de 12 horas) o a mano. Asi se ve si un viaje bajo o subio.
import { applyFilters } from "./filters";
import { combine, search, sourcesFor } from "./search";
import { app } from "./store.svelte";
import type { Query, Watch } from "./types";

const STALE = 12 * 3600_000;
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

export function addWatch(q: Query, cheapest: { total: number; currency: string } | null): Watch {
  const w: Watch = { id: crypto.randomUUID(), query: structuredClone($state.snapshot(q)), created: Date.now(), history: [] };
  if (cheapest) record(w, cheapest.total, cheapest.currency);
  app.data.watches = [w, ...app.data.watches];
  return app.data.watches[0];
}

export function removeWatch(id: string) {
  app.data.watches = app.data.watches.filter((w) => w.id !== id);
}

export const running = $state<{ ids: string[] }>({ ids: [] });

/** Vuelve a correr una vigilada y anota el mas barato que pasa sus filtros. */
export async function refresh(w: Watch): Promise<number | null> {
  running.ids = [...running.ids, w.id];
  try {
    const s = app.data.settings;
    const r = await search(w.query, s, sourcesFor(s));
    const best = applyFilters(combine(r, w.query, w.query.filters), { ...w.query.filters, sort: "total" }).find((t) => !t.estimate);
    if (best) record(w, best.total, best.currency);
    return best?.total ?? null;
  } finally {
    running.ids = running.ids.filter((id) => id !== w.id);
  }
}

/** Al abrir: las vigiladas con datos de hace mas de 12 horas, de a una. */
export async function refreshStale() {
  for (const w of app.data.watches) {
    const last = w.history.at(-1)?.at ?? 0;
    if (Date.now() - last > STALE) await refresh(w).catch(() => null);
  }
}
