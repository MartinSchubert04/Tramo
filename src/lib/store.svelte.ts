// Estado de la app que se guarda en el celular (localStorage del WebView, dentro de los datos de
// la app): Ajustes con las claves, la busqueda que se esta armando, las recientes y las
// vigiladas. El ultimo resultado vive solo en memoria. normalize() acepta datos de versiones
// anteriores: un campo nuevo necesita su valor por defecto aca.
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
    nationality: "AR",
    home: "BUE",
    keys: { duffel: "", travelpayouts: "", liteapi: "" },
    sites: { turismocity: true, aerolineas: true, jetsmart: true, despegar: true, almundo: true },
    demo: false,
  };
}

export function normalize(raw: unknown): Data {
  const r = (raw && typeof raw === "object" ? raw : {}) as Partial<Data>;
  const s = defaultSettings();
  const settings: Settings = {
    ...s,
    ...(r.settings ?? {}),
    keys: { ...s.keys, ...(r.settings?.keys ?? {}) },
    sites: { ...s.sites, ...(r.settings?.sites ?? {}) },
  };
  return {
    settings,
    draft: r.draft ? normalizeQuery(r.draft) : defaultQuery(settings.home),
    recent: (r.recent ?? []).map((q) => normalizeQuery(q)),
    watches: (r.watches ?? []).map((w) => ({ ...w, query: normalizeQuery(w.query), history: w.history ?? [] })),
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
