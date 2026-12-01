<script lang="ts">
  // Ajustes: los sitios argentinos (prenderlos, apagarlos, abrirlos para iniciar sesion o pasar un
  // captcha), las claves de las APIs opcionales, moneda, aeropuerto de casa, nacionalidad, tema y
  // actualizaciones. Las claves y las sesiones quedan solo en el celular.
  import { ExternalLink, Eye, EyeOff, Download } from "@lucide/svelte";
  import Picker from "../components/Picker.svelte";
  import { CURRENCIES } from "../lib/fx";
  import { nav } from "../lib/nav.svelte";
  import { openUrl } from "../lib/native";
  import { COUNTRIES, place } from "../lib/places";
  import { isDemo, SITES, siteOn } from "../lib/search";
  import { canScrape, showSite } from "../lib/sites/scraper";
  import { app } from "../lib/store.svelte";
  import { applyTheme, THEMES } from "../lib/ui.svelte";
  import { canUpdate, checkUpdate, update } from "../lib/updater.svelte";
  import type { Keys } from "../lib/types";

  const SOURCES: { id: keyof Keys; name: string; gives: string; url: string; hint: string }[] = [
    {
      id: "travelpayouts",
      name: "Aviasales Data API",
      gives: "Calendario de Aviasales (rutas internacionales) y la única fuente para Cualquier lado.",
      url: "https://www.travelpayouts.com/",
      hint: "Gratis: registrate, sumate al programa de Aviasales y copiá el token de tu perfil.",
    },
    {
      id: "duffel",
      name: "Duffel",
      gives: "Tarifas en vivo de aerolíneas de todo el mundo para fechas exactas.",
      url: "https://app.duffel.com/join",
      hint: "Buscar es gratis hasta cierto volumen. Usá un token duffel_live_ (duffel_test_ devuelve una aerolínea de prueba).",
    },
    {
      id: "liteapi",
      name: "LiteAPI",
      gives: "Precios de hoteles para Vuelo + estadía y Estadía.",
      url: "https://dashboard.liteapi.travel/register",
      hint: "Cuenta gratis. Las claves sand_ devuelven hoteles de prueba; pedí una prod_ para precios reales.",
    },
  ];

  let shown = $state<Record<string, boolean>>({});
  let picking = $state(false);
  const s = $derived(app.data.settings);
  const countries = Object.entries(COUNTRIES).sort((a, b) => a[1].localeCompare(b[1]));

  function setTheme(id: (typeof THEMES)[number]["id"]) {
    app.data.settings.theme = id;
    applyTheme(id);
  }
</script>

<header class="winbar">
  <span class="path">Ajustes</span>
</header>

<div class="page">
  <h3 class="section">sitios</h3>
  {#if isDemo(s)}
    <div class="notice warn">{s.demo ? "Datos de ejemplo prendidos: todas las búsquedas usan precios inventados." : "Todas las fuentes están apagadas: se usan datos de ejemplo."}</div>
  {/if}
  <p class="dim small intro">Se leen directo de cada sitio, sin cuenta. Si alguno pide verificar que no sos un robot o iniciar sesión, abrilo acá una vez: la sesión queda guardada en el celu.</p>
  <div class="buf">
    {#each SITES as site, i (site.id)}
      <div class="line site">
        <span class="ln">{i + 1}</span>
        <span class="body">
          <span class="val">{site.name}</span>
          <span class="sub">{site.gives}</span>
          {#if site.browser && !canScrape()}<span class="sub warn">Solo en la app de Android</span>{/if}
        </span>
        <span class="acts">
          {#if site.browser && canScrape()}
            <button class="btn" onclick={() => showSite(site.id, site.url, site.name)}>Abrir</button>
          {/if}
          <input type="checkbox" aria-label="Usar {site.name}" bind:checked={app.data.settings.sites[site.id]} />
        </span>
      </div>
    {/each}
  </div>
  <p class="dim small">{SITES.filter((x) => siteOn(s, x.id)).length} de {SITES.length} sitios en uso. Flybondi no está: su sitio estaba caído cuando se armó esto (igual aparece en Turismo City).</p>

  <h3 class="section">apis (opcional)</h3>
  {#each SOURCES as src (src.id)}
    <div class="source">
      <div class="row">
        <span class="grow k">{src.name}</span>
        <span class={s.keys[src.id] ? "ok" : "dim"}>{s.keys[src.id] ? "● set" : "○ not set"}</span>
      </div>
      <p class="muted">{src.gives}</p>
      <div class="row">
        <input
          class="input grow"
          type={shown[src.id] ? "text" : "password"}
          placeholder="Clave"
          autocomplete="off"
          spellcheck="false"
          bind:value={app.data.settings.keys[src.id]}
        />
        <button class="icon-btn" aria-label={shown[src.id] ? "Ocultar clave" : "Mostrar clave"} onclick={() => (shown[src.id] = !shown[src.id])}>
          {#if shown[src.id]}<EyeOff size={16} />{:else}<Eye size={16} />{/if}
        </button>
      </div>
      <p class="dim small">{src.hint} <button class="link" onclick={() => openUrl(src.url)}>Conseguir una clave <ExternalLink size={11} /></button></p>
    </div>
  {/each}
  <label class="row toggle">
    <span class="grow">Usar datos de ejemplo <span class="dim">(ignora sitios y claves)</span></span>
    <input type="checkbox" bind:checked={app.data.settings.demo} />
  </label>

  <h3 class="section">preferencias</h3>
  <div class="buf">
    <label class="line">
      <span class="ln">1</span>
      <span class="body"><span class="key">moneda</span></span>
      <select class="select" bind:value={app.data.settings.currency}>
        {#each CURRENCIES as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
    <button class="line" onclick={() => (picking = true)}>
      <span class="ln">2</span>
      <span class="body"><span class="key">salgo de</span> <span class="n">{s.home}</span> <span class="dim">{place(s.home)?.city ?? ""}</span></span>
      <span></span>
    </button>
    <label class="line">
      <span class="ln">3</span>
      <span class="body"><span class="key">nacionalidad</span> <span class="dim small">los hoteles cotizan según esto</span></span>
      <select class="select" bind:value={app.data.settings.nationality}>
        {#each countries as [code, name] (code)}<option value={code}>{name}</option>{/each}
      </select>
    </label>
  </div>
  <p class="dim small">Los precios de distintas fuentes se pasan a tu moneda con las cotizaciones del Banco Central Europeo y el dólar oficial del BCRA.</p>

  <h3 class="section">tema</h3>
  <div class="chips">
    {#each THEMES as t (t.id)}
      <button class="chip" class:on={s.theme === t.id} onclick={() => setTheme(t.id)}><span class="sw" style="background: {t.swatch}"></span>{t.label}</button>
    {/each}
  </div>

  <h3 class="section">app</h3>
  <div class="buf">
    <div class="line">
      <span class="ln">1</span>
      <span class="body"><span class="key">versión</span> <span class="n">{update.current || "web"}</span></span>
      {#if canUpdate()}
        <button class="btn" onclick={checkUpdate}><Download size={15} /> {update.status === "ready" ? "Instalar" : "Actualizar"}</button>
      {:else}<span></span>{/if}
    </div>
    <button class="line" onclick={() => ((app.data.recent = []), nav.go("home"))}>
      <span class="ln">2</span>
      <span class="body"><span class="key">recientes</span> <span class="dim">borrar {app.data.recent.length} búsquedas recientes</span></span>
      <span></span>
    </button>
  </div>
  <p class="dim small about">
    Tramo doesn't sell anything: every result links to the airline's own site or to Google Flights and Google Hotels to book.
    Fares from the calendar are recent prices, not guaranteed; Check live price asks the airline.
  </p>
</div>

{#if picking}
  <Picker
    title="Salgo de"
    recent={["BUE", "EZE", "AEP", "COR", "MDZ", "ROS"]}
    onpick={(c) => {
      app.data.settings.home = c;
      if (!app.data.draft.origin) app.data.draft.origin = c;
      nav.back();
    }}
    onclose={() => (picking = false)}
  />
{/if}

<style>
  .intro {
    margin: 0 2px 10px;
  }
  .site .val,
  .site .sub {
    display: block;
  }
  .site .sub {
    white-space: normal;
  }
  .site .acts {
    display: flex;
    align-items: center;
    gap: 10px;
  }
  .site input,
  .source {
    padding: 12px;
    margin-bottom: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .source p {
    margin: 6px 0 10px;
    font-size: 12.5px;
  }
  .source p.small {
    margin: 8px 0 0;
  }
  .small {
    font-size: 11.5px;
  }
  .link {
    color: var(--syn-key);
    text-decoration: underline;
  }
  .toggle {
    min-height: 44px;
    padding: 0 2px;
  }
  .select {
    max-width: 170px;
    min-height: 36px;
    padding: 0 8px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
    background: var(--bg);
  }
  .sw {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 2px;
  }
  .about {
    margin-top: 14px;
    line-height: 1.6;
  }
</style>
