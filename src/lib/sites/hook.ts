// El script que se inyecta en las paginas de los sitios (aerolineas, agencias) antes de que corra
// su propio codigo. Envuelve fetch y XMLHttpRequest: cada respuesta cuya URL coincide con el patron
// que dio la app se la pasa a window.TramoSink.capture (Scraper.kt), y guarda los headers de
// autorizacion que use la pagina (window.__tramoHeaders, por host) para que la app pueda hacer sus
// propias consultas con la misma sesion. Es texto: lo mismo corre en el WebView del APK y en el
// Chrome de scripts/ (para probar y mantener los adaptadores).

export const HOOK = String.raw`(() => {
  if (window.__tramoHook) return;
  window.__tramoHook = true;
  const sink = window.TramoSink;
  if (!sink) return;
  window.__tramoHeaders = {};
  const abs = (u) => { try { return new URL(String(u), location.href).href; } catch (e) { return String(u); } };
  const host = (u) => { try { return new URL(u).host; } catch (e) { return ""; } };
  const pattern = () => { try { return new RegExp(sink.pattern()); } catch (e) { return null; } };
  const wanted = (u) => { const p = pattern(); return !!p && p.test(u); };
  const keep = (u, k, v) => {
    if (!/^(authorization|x-channel-id|x-api-key|x-access-token|token)$/i.test(k)) return;
    (window.__tramoHeaders[host(u)] = window.__tramoHeaders[host(u)] || {})[k] = v;
  };
  const keepAll = (u, h) => {
    if (!h) return;
    if (typeof h.forEach === "function" && !Array.isArray(h)) h.forEach((v, k) => keep(u, k, v));
    else if (Array.isArray(h)) h.forEach(([k, v]) => keep(u, k, v));
    else Object.keys(h).forEach((k) => keep(u, k, h[k]));
  };
  const send = (u, text) => { try { sink.capture(u, text); } catch (e) {} };

  const ofetch = window.fetch;
  window.fetch = function (input, init) {
    const u = abs(typeof input === "string" || input instanceof URL ? input : input.url);
    keepAll(u, (init && init.headers) || (input && input.headers));
    const p = ofetch.apply(this, arguments);
    if (wanted(u)) p.then((r) => r.clone().text().then((t) => send(u, t))).catch(() => {});
    return p;
  };

  const X = XMLHttpRequest.prototype;
  const oopen = X.open, osend = X.send, oset = X.setRequestHeader;
  X.open = function (m, u) { this.__tramoUrl = abs(u); return oopen.apply(this, arguments); };
  X.setRequestHeader = function (k, v) { keep(this.__tramoUrl, k, v); return oset.apply(this, arguments); };
  X.send = function () {
    if (wanted(this.__tramoUrl)) {
      this.addEventListener("load", () => {
        if (this.responseType === "" || this.responseType === "text") send(this.__tramoUrl, this.responseText);
        else if (this.responseType === "json") send(this.__tramoUrl, JSON.stringify(this.response));
      });
    }
    return osend.apply(this, arguments);
  };
})();`;
