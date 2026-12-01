// Para mantener los scrapers de sitios argentinos: abre una pagina en el Chrome con DevTools
// (puerto CDP_PORT, 9222 por defecto), espera y lista los pedidos JSON que hizo la pagina, con un
// pedazo de cada respuesta. Asi se ve de donde saca los precios un sitio cuando cambia.
//
//   node scripts/sniff.mjs <url> [segundos] [filtro]
import { writeFileSync } from "node:fs";

const [url, secs = "20", filter = ""] = process.argv.slice(2);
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
const reqs = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.id && pending.has(d.id)) return pending.get(d.id)(d.result ?? d.error);
  if (d.method === "Network.requestWillBeSent") {
    const r = d.params.request;
    reqs.set(d.params.requestId, { url: r.url, method: r.method, post: r.postData?.slice(0, 600), headers: r.headers });
  } else if (d.method === "Network.responseReceived") {
    const x = reqs.get(d.params.requestId);
    if (x) Object.assign(x, { status: d.params.response.status, mime: d.params.response.mimeType });
  } else if (d.method === "Network.loadingFinished") {
    const x = reqs.get(d.params.requestId);
    if (x) x.done = true;
  }
};
await new Promise((r) => (ws.onopen = r));
await send("Network.enable", { maxPostDataSize: 4096 });
await send("Page.enable");
await send("Page.navigate", { url });
await new Promise((r) => setTimeout(r, Number(secs) * 1000));

const out = [];
for (const [rid, x] of reqs) {
  if (!x.mime || !/json|javascript\+json|graphql/.test(x.mime)) continue;
  if (filter && !x.url.includes(filter)) continue;
  const body = await send("Network.getResponseBody", { requestId: rid });
  out.push({ ...x, body: body?.body });
}
const title = await send("Runtime.evaluate", { expression: "document.title + ' | ' + document.body.innerText.slice(0, 300)", returnByValue: true });
console.log("PAGE:", title.result?.value);
for (const x of out) console.log(`\n${x.method} ${x.status} ${x.url}\n  post: ${x.post ?? ""}\n  body: ${(x.body ?? "").slice(0, 400)}`);
writeFileSync(process.env.SNIFF_OUT ?? "sniff.json", JSON.stringify(out, null, 1));
await send("Page.close").catch(() => {});
ws.close();
process.exit(0);
