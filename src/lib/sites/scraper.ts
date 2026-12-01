// Puente con Scraper.kt: un WebView oculto por sitio (Despegar, Turismo City, Aerolineas) que carga
// sus paginas como un navegador comun (pasa los anti-bots y saca los tokens solo), con HOOK
// inyectado para capturar el JSON que recibe la pagina. Tambien corre consultas propias dentro de
// la pagina (con su sesion) y, si un sitio pide verificar que sos humano o iniciar sesion, lo muestra
// en pantalla para hacerlo una vez: las cookies quedan guardadas (como el perfil de Job-autoapply).
// Fuera del APK no existe: esos sitios no estan disponibles en el navegador.
import { isApp } from "../native";
import { HOOK } from "./hook";

interface Bridge {
  open(site: string, url: string, pattern: string, hook: string): void;
  run(site: string, id: string, js: string): void;
  show(site: string, title: string): void;
  hide(): void;
}

declare global {
  interface Window {
    TramoScraper?: Bridge;
    __trScraper?: (event: string, data: Record<string, unknown>) => void;
  }
}

/** El sitio mostro un desafio anti-bots o pide iniciar sesion: hay que abrirlo a mano una vez. */
export class ChallengeError extends Error {
  constructor(readonly site: string) {
    super(`${site} pide verificar que no sos un robot. Abrilo en Ajustes → Sitios, resolvelo una vez y volvé a buscar.`);
  }
}

const bridge = () => (isApp() ? window.TramoScraper : undefined);
export const canScrape = () => !!bridge();

type Listener = (event: string, data: Record<string, unknown>) => void;
const listeners = new Set<Listener>();
let seq = 0;

function listen() {
  if (window.__trScraper) return;
  window.__trScraper = (event, data) => listeners.forEach((l) => l(event, data));
}

/** Titulos de las paginas de desafio de Cloudflare, DataDome y compania. */
export const looksLikeChallenge = (title: string) => /just a moment|un momento|attention required|captcha|access denied|verif/i.test(title);

/**
 * Carga una pagina del sitio y devuelve el primer cuerpo capturado cuya URL coincide con
 * `pattern`. Tira ChallengeError si la pagina es un desafio, o un error al pasar `timeoutMs`.
 */
export function capture(site: string, url: string, pattern: string, timeoutMs = 75_000): Promise<string> {
  const b = bridge();
  if (!b) return Promise.reject(new Error(`${site} solo funciona en la app de Android`));
  listen();
  return new Promise((resolve, reject) => {
    let title = "";
    const done = (fn: () => void) => {
      clearTimeout(timer);
      listeners.delete(on);
      fn();
    };
    const on: Listener = (event, d) => {
      if (d.site !== site) return;
      if (event === "capture" && new RegExp(pattern).test(String(d.url))) done(() => resolve(String(d.body)));
      else if (event === "loaded") {
        title = String(d.title ?? "");
        if (looksLikeChallenge(title)) done(() => reject(new ChallengeError(site)));
      }
    };
    const timer = setTimeout(() => done(() => reject(looksLikeChallenge(title) ? new ChallengeError(site) : new Error(`${site} no respondió a tiempo`))), timeoutMs);
    listeners.add(on);
    b.open(site, url, pattern, HOOK);
  });
}

/**
 * Carga una pagina del sitio y resuelve cuando termino de cargar (con su sesion lista para run()).
 * Tira ChallengeError si la pagina es un desafio. El primer arranque del WebView puede tardar.
 */
export function load(site: string, url: string, timeoutMs = 75_000): Promise<void> {
  const b = bridge();
  if (!b) return Promise.reject(new Error(`${site} solo funciona en la app de Android`));
  listen();
  return new Promise((resolve, reject) => {
    const on: Listener = (event, d) => {
      if (event !== "loaded" || d.site !== site) return;
      clearTimeout(timer);
      listeners.delete(on);
      if (looksLikeChallenge(String(d.title ?? ""))) reject(new ChallengeError(site));
      else resolve();
    };
    const timer = setTimeout(() => {
      listeners.delete(on);
      reject(new Error(`${site} no cargó a tiempo`));
    }, timeoutMs);
    listeners.add(on);
    b.open(site, url, "(?!)", HOOK);
  });
}

/**
 * Corre `js` (una expresion, puede ser una promesa) en la pagina abierta del sitio y devuelve el
 * resultado como texto. La pagina tiene que estar abierta (capture antes).
 */
export function run(site: string, js: string, timeoutMs = 40_000): Promise<string> {
  const b = bridge();
  if (!b) return Promise.reject(new Error(`${site} solo funciona en la app de Android`));
  listen();
  const id = `r${++seq}`;
  return new Promise((resolve, reject) => {
    const on: Listener = (event, d) => {
      if (event !== "result" || d.id !== id) return;
      clearTimeout(timer);
      listeners.delete(on);
      if (d.ok) resolve(String(d.body));
      else reject(new Error(String(d.body)));
    };
    const timer = setTimeout(() => {
      listeners.delete(on);
      reject(new Error(`${site} no respondió a tiempo`));
    }, timeoutMs);
    listeners.add(on);
    b.run(site, id, js);
  });
}

/**
 * Un fetch hecho desde la pagina del sitio (su origen y, si se pasan, sus headers). Sin
 * credentials "include": sus APIs responden con Access-Control-Allow-Origin "*", que el navegador
 * rechaza cuando se mandan cookies (paso en el emulador con Turismo City y Aerolineas).
 */
export const pageFetch = (url: string, headersExpr = "{}") =>
  `fetch(${JSON.stringify(url)}, { headers: ${headersExpr} }).then(async (r) => { const t = await r.text(); if (!r.ok) throw new Error("HTTP " + r.status + " " + t.slice(0, 120)); return t; })`;

/** Muestra la pagina del sitio para iniciar sesion o resolver un desafio; resuelve al cerrarla. */
export function showSite(site: string, url: string, title: string): Promise<void> {
  const b = bridge();
  if (!b) return Promise.resolve();
  listen();
  return new Promise((resolve) => {
    const on: Listener = (event) => {
      if (event !== "closed") return;
      listeners.delete(on);
      resolve();
    };
    listeners.add(on);
    b.open(site, url, "(?!)", HOOK);
    b.show(site, title);
  });
}

/** Las consultas a un mismo sitio van de a una (un solo WebView por sitio). */
const queues = new Map<string, Promise<unknown>>();
export function serial<T>(site: string, fn: () => Promise<T>): Promise<T> {
  const prev = queues.get(site) ?? Promise.resolve();
  const next = prev.then(fn, fn);
  queues.set(site, next.catch(() => {}));
  return next;
}
