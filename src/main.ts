// Arranque: fuentes, estilos, datos guardados, tema, Atras del celular y la app. Despues busca
// una version nueva (en el APK) y revisa las busquedas vigiladas viejas: al abrir, al volver a la
// app y cada media hora mientras siga viva (tambien en segundo plano, hasta que Android la cierre).
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/700.css";
import "./styles/themes.css";
import "./styles/base.css";
import { mount } from "svelte";
import App from "./App.svelte";
import { app } from "./lib/store.svelte";
import { nav } from "./lib/nav.svelte";
import { applyTheme } from "./lib/ui.svelte";
import { initUpdater } from "./lib/updater.svelte";
import { refreshStale } from "./lib/watch.svelte";

app.init();
applyTheme(app.data.settings.theme);
nav.init();

mount(App, { target: document.getElementById("app")! });
setTimeout(() => initUpdater(), 4000);
setTimeout(() => refreshStale(), 2500);
setInterval(() => refreshStale(), 30 * 60_000);
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") refreshStale();
});

// Con el teclado abierto la pantalla se achica y las pestañas taparian el campo: mientras el
// teclado esta a la vista, base.css la esconde (como en GymTrack).
let fullHeight = innerHeight;
addEventListener("resize", () => {
  fullHeight = Math.max(fullHeight, innerHeight);
  if (innerHeight < fullHeight - 120) document.documentElement.dataset.typing = "";
  else delete document.documentElement.dataset.typing;
});
