// Correr una busqueda desde la interfaz: guarda el resultado en app.last, sigue el avance para la
// barra de Results, la suma a las recientes y avisa los errores de las fuentes.
import { applyFilters } from "./filters";
import { nav } from "./nav.svelte";
import { problem } from "./query";
import { combine, search, sourcesFor } from "./search";
import { app } from "./store.svelte";
import { toast } from "./ui.svelte";
import type { Query } from "./types";

export const progress = $state({ busy: false, done: 0, total: 0, what: "" });

let seq = 0;

export async function run(q: Query) {
  const err = problem(q);
  if (err) return void toast(err, "bad");
  const id = ++seq;
  const query = structuredClone($state.snapshot(q));
  Object.assign(progress, { busy: true, done: 0, total: 0, what: "Empezando" });
  app.remember(query);
  nav.go("results");
  try {
    const s = app.data.settings;
    const result = await search(query, s, sourcesFor(s), (done, total, what) => {
      if (id === seq) Object.assign(progress, { done, total, what });
    });
    if (id !== seq) return;
    const count = applyFilters(combine(result, query, query.filters), query.filters).length;
    app.last = { query, result, count };
    if (result.errors.length && !count) toast(result.errors[0], "bad", 6000);
  } catch (e) {
    if (id === seq) toast(`La búsqueda falló: ${(e as Error).message}`, "bad", 6000);
  } finally {
    if (id === seq) progress.busy = false;
  }
}
