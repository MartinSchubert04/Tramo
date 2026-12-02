// Estado de la app que se guarda en el celular (localStorage del WebView, dentro de los datos de
// la app): Ajustes, la busqueda que se esta armando, las recientes y las vigiladas. El ultimo
// resultado vive solo en memoria. normalize() acepta datos de versiones anteriores: un campo nuevo
// necesita su valor por defecto aca.
//
// v1.0.0 saco las APIs con clave (Duffel, Aviasales, LiteAPI) y con ellas "a cualquier lado": las
// claves guardadas se descartan y las busquedas sin destino dejan de estar en recientes y
// vigiladas (no se pueden correr); el borrador queda sin destino para elegir uno.
import { defaultQuery, normalize as normalizeQuery } from "./query";
import type { Query, SearchResult, Settings, Watch } from "./types";

const KEY = "tramo.v1";

export interface Data {
  settings: Settings;
  draft: Query;
  recent: Query[];
  watches: Watch[];
}

export function defaultSettings(): Settings {
  return {
    theme: "neovim",
    currency: "USD",
    home: "BUE",
    sites: { turismocity: true, aerolineas: true, jetsmart: true, despegar: true, almundo: true },
    demo: false,
  };
}

export function normalize(raw: unknown): Data {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  const s = defaultSettings();
  // Campo por campo: lo que ya no existe (las claves, la nacionalidad) queda afuera.
  const old: Partial<Settings> = r.settings ?? {};
  const settings: Settings = {
    theme: old.theme ?? s.theme,
    currency: old.currency ?? s.currency,
    home: old.home ?? s.home,
    sites: { ...s.sites, ...(old.sites ?? {}) },
    demo: old.demo ?? s.demo,
  };
  return {
    settings,
    draft: r.draft ? normalizeQuery(r.draft) : defaultQuery(settings.home),
    recent: (r.recent ?? []).map((q) => normalizeQuery(q)).filter((q) => q.destination),
    watches: (r.watches ?? [])
      .map((w) => ({ ...w, query: normalizeQuery(w.query), history: w.history ?? [], target: w.target ?? null, notified: w.notified ?? null }))
      .filter((w) => w.query.destination),
  };
}

class App {
  data = $state<Data>(normalize(null));
  /** Lo ultimo que se busco, su resultado y cuantos viajes pasan sus filtros. */
  last = $state<{ query: Query; result: SearchResult; count: number } | null>(null);

  init() {
    try {
      this.data = normalize(JSON.parse(localStorage.getItem(KEY) ?? "null"));
    } catch {
      this.data = normalize(null);
    }
    // Guarda cada cambio (un efecto fuera de componentes).
    $effect.root(() => {
      $effect(() => {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      });
    });
  }

  /** Suma una busqueda a las recientes (sin repetir, las 8 ultimas). */
  remember(q: Query) {
    const key = JSON.stringify(q);
    this.data.recent = [structuredClone($state.snapshot(q)), ...this.data.recent.filter((r) => JSON.stringify(r) !== key)].slice(0, 8);
  }
}

export const app = new App();
