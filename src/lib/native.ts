// Lo que cambia entre el navegador (npm run dev / preview) y el APK. Los sitios y las cotizaciones
// no aceptan pedidos desde un navegador (CORS): en el APK salen por plugin-http (Rust, sin CORS) y
// en el navegador por el proxy de Vite (vite.config.ts). Los links se abren en el navegador del
// celular con plugin-opener y los avisos de precio salen como notificaciones del sistema con
// plugin-notification (en el navegador, con la Notification API). Los plugins se cargan solo
// dentro del APK. Los sitios que necesitan un navegador de verdad (anti-bots, tokens) van por
// sites/scraper.ts.

export const isApp = () => typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;

export type Api = "fx" | "bcra" | "jetsmart" | "almundo";

/** Donde vive cada API. Tienen que coincidir con el proxy de vite.config.ts y la capability http. */
export const BASES: Record<Api, string> = {
  fx: "https://api.frankfurter.dev",
  bcra: "https://api.bcra.gob.ar",
  jetsmart: "https://origin.jsrtff.it.jetsm.art",
  almundo: "https://almundo.com.ar",
};

/** Nombre de cada API en los mensajes. */
const NAMES: Record<Api, string> = {
  fx: "Cotizaciones",
  bcra: "BCRA",
  jetsmart: "JetSMART",
  almundo: "Almundo",
};

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/** Pide JSON a una API y lo devuelve; si responde con error, tira HttpError con su mensaje. */
export async function http<T>(api: Api, path: string, init: RequestInit = {}, timeoutMs = 30_000): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const opts = { ...init, signal: ctrl.signal };
  try {
    let res: Response;
    if (isApp()) {
      const { fetch } = await import("@tauri-apps/plugin-http");
      res = await fetch(BASES[api] + path, opts);
    } else {
      res = await fetch(`/proxy/${api}${path}`, opts);
    }
    const text = await res.text();
    const body = text ? safeJson(text) : null;
    if (res.status === 401 || res.status === 403) throw new HttpError(res.status, `${NAMES[api]} no dejó consultar (error ${res.status}). Probá de nuevo más tarde.`);
    if (!res.ok) throw new HttpError(res.status, `${NAMES[api]}: ${errorText(body)?.trim() || `error ${res.status}`}`);
    return body as T;
  } catch (e) {
    if (e instanceof HttpError) throw e;
    if ((e as Error).name === "AbortError") throw new HttpError(0, `${NAMES[api]} tardó demasiado en responder`);
    throw new HttpError(0, `No se pudo conectar con ${NAMES[api]}: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return { message: text.slice(0, 200) };
  }
}

/** El mensaje de error de cada API, que lo pone en un lugar distinto. */
export function errorText(body: unknown): string | null {
  if (!body || typeof body !== "object") return null;
  const b = body as Record<string, unknown>;
  const errors = b.errors as { message?: string; title?: string }[] | undefined;
  if (Array.isArray(errors) && errors[0]) return errors[0].message ?? errors[0].title ?? null;
  const err = b.error as { message?: string; description?: string } | string | undefined;
  if (typeof err === "string") return err;
  if (err && typeof err === "object") return err.message ?? err.description ?? null;
  return typeof b.message === "string" ? b.message : null;
}

/** Abre un link afuera de la app (el sitio de la aerolinea, el hotel). */
export async function openUrl(url: string) {
  if (isApp()) {
    const { openUrl } = await import("@tauri-apps/plugin-opener");
    await openUrl(url);
  } else {
    window.open(url, "_blank", "noopener");
  }
}

/** Si se pueden mandar notificaciones; con `ask`, pide el permiso si todavia no se dio. */
export async function canNotify(ask = false): Promise<boolean> {
  if (isApp()) {
    const n = await import("@tauri-apps/plugin-notification");
    if (await n.isPermissionGranted()) return true;
    return ask && (await n.requestPermission()) === "granted";
  }
  if (typeof Notification === "undefined") return false;
  if (Notification.permission === "granted") return true;
  return ask && (await Notification.requestPermission()) === "granted";
}

/** Una notificacion del sistema (si hay permiso; si no, nada). */
export async function notify(title: string, body: string) {
  if (!(await canNotify())) return;
  if (isApp()) {
    const { sendNotification } = await import("@tauri-apps/plugin-notification");
    sendNotification({ title, body });
  } else {
    new Notification(title, { body });
  }
}
