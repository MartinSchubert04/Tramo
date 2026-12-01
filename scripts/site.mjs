// Banco de pruebas de los adaptadores de sitios: abre una pagina en el Chrome con DevTools
// (CDP_PORT, 9222 por defecto) con el mismo HOOK que inyecta el APK, espera y muestra lo que
// capturo para el patron. Con un tercer argumento corre ese JS en la pagina (como Scraper.run) y
// muestra lo que devuelve. Con SITE_OUT guarda las capturas completas (fixtures de los tests).
//
//   node scripts/site.mjs <url> <patron> [js] [segundos]
import { writeFileSync } from "node:fs";
import { HOOK } from "../src/lib/sites/hook.ts";

const [url, pattern, js, secs = "20"] = process.argv.slice(2);
const port = process.env.CDP_PORT ?? 9222;
const target = await (await fetch(`http://localhost:${port}/json/new?about:blank`, { method: "PUT" })).json();
const ws = new WebSocket(target.webSocketDebuggerUrl);
let id = 0;
const pending = new Map();
const send = (method, params = {}) =>
  new Promise((res) => {
    const i = ++id;
    pending.set(i, res);
    ws.send(JSON.stringify({ id: i, method, params }));
  });
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) pending.get(d.id)(d.result ?? d.error);
};
await new Promise((r) => (ws.onopen = r));
await send("Page.enable");
// Lo mismo que hace Scraper.kt: la "bandeja" de la app y el hook, antes que el codigo del sitio.
const sink = `window.TramoSink = { pattern: () => ${JSON.stringify(pattern)}, capture: (u, t) => (window.__caps = window.__caps || []).push({ url: u, body: t }) };`;
await send("Page.addScriptToEvaluateOnNewDocument", { source: sink + HOOK });
await send("Page.navigate", { url });
await new Promise((r) => setTimeout(r, Number(secs) * 1000));

const caps = (await send("Runtime.evaluate", { expression: "JSON.stringify(window.__caps || [])", returnByValue: true })).result.value;
const list = JSON.parse(caps);
const info = (await send("Runtime.evaluate", { expression: "JSON.stringify({ title: document.title, headers: window.__tramoHeaders })", returnByValue: true })).result.value;
console.log("PAGE", info);
for (const c of list) console.log(`CAPTURE ${c.url.slice(0, 160)} (${c.body.length}) ${c.body.slice(0, 200)}`);
if (js) {
  const r = await send("Runtime.evaluate", { expression: js, awaitPromise: true, returnByValue: true, timeout: 60000 });
  const v = r.result?.value ?? r.exceptionDetails?.exception?.description ?? JSON.stringify(r);
  console.log("RUN", typeof v === "string" ? v.slice(0, 1500) : JSON.stringify(v).slice(0, 1500));
  if (process.env.SITE_OUT) writeFileSync(process.env.SITE_OUT.replace(/\.json$/, ".run.txt"), typeof v === "string" ? v : JSON.stringify(v));
}
if (process.env.SITE_OUT) writeFileSync(process.env.SITE_OUT, JSON.stringify(list));
await send("Page.close").catch(() => {});
ws.close();
process.exit(0);
