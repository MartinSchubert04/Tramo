<script lang="ts">
  // Ajustes: los sitios argentinos (prenderlos, apagarlos, abrirlos para iniciar sesion o pasar un
  // captcha), las notificaciones de las alertas de precio, moneda, aeropuerto de casa, tema y
  // actualizaciones. Las sesiones de los sitios quedan solo en el celular.
  import { Bell, Download, ExternalLink, MapPin } from "@lucide/svelte";
  import Picker from "../components/Picker.svelte";
  import { CURRENCIES } from "../lib/fx";
  import { nav } from "../lib/nav.svelte";
  import { canNotify } from "../lib/native";
  import { place } from "../lib/places";
  import { isDemo, SITES, siteOn } from "../lib/search";
  import { canScrape, showSite } from "../lib/sites/scraper";
  import { app } from "../lib/store.svelte";
  import { applyTheme, THEMES, toast } from "../lib/ui.svelte";
  import { canUpdate, checkUpdate, update } from "../lib/updater.svelte";

  let picking = $state(false);
  let notifyOk = $state<boolean | null>(null);
  const s = $derived(app.data.settings);

  $effect(() => {
    canNotify().then((ok) => (notifyOk = ok));
  });

  async function allowNotify() {
    notifyOk = await canNotify(true);
    if (!notifyOk) toast("Android no dio permiso: activalo en los ajustes del celular, en Apps → Tramo → Notificaciones", "info", 6000);
  }

  function setTheme(id: (typeof THEMES)[number]["id"]) {
    app.data.settings.theme = id;
    applyTheme(id);
  }
</script>

<header class="topbar">
  <div class="heading">
    <h1>Ajustes</h1>
  </div>
</header>

<div class="page">
  <h3 class="title">Sitios</h3>
  {#if isDemo(s)}
    <div class="notice warn">{s.demo ? "Datos de ejemplo prendidos: todas las búsquedas usan precios inventados." : "Todos los sitios están apagados: se usan datos de ejemplo."}</div>
  {/if}
  <div class="card">
    {#each SITES as site (site.id)}
      <div class="item">
        <span class="txt">
          <span class="name">{site.name}</span>
          <span class="desc">{site.gives}</span>
          {#if site.browser && !canScrape()}<span class="desc warn">Solo en la app de Android</span>{/if}
        </span>
        {#if site.browser && canScrape()}
          <button class="icon-btn" aria-label="Abrir {site.name}" onclick={() => showSite(site.id, site.url, site.name)}><ExternalLink size={17} /></button>
        {/if}
        <input class="switch" type="checkbox" aria-label="Usar {site.name}" bind:checked={app.data.settings.sites[site.id]} />
      </div>
    {/each}
  </div>
  <p class="hint">
    Se leen directo de cada sitio, sin cuenta. Si alguno pide verificar que no sos un robot, abrilo con el botón de al lado una vez: la sesión queda guardada en el celu. {SITES.filter((x) => siteOn(s, x.id)).length} de {SITES.length} en uso. Los hoteles salen de Almundo.
  </p>
  <div class="card gap">
    <label class="item">
      <span class="txt">
        <span class="name">Datos de ejemplo</span>
        <span class="desc">Precios inventados para probar la app sin consultar los sitios</span>
      </span>
      <input class="switch" type="checkbox" bind:checked={app.data.settings.demo} />
    </label>
  </div>

  <h3 class="title">Alertas de precio</h3>
  <div class="card">
    <div class="item">
      <Bell size={18} class="ico" />
      <span class="txt">
        <span class="name">Notificaciones</span>
        <span class="desc">{notifyOk ? "Permitidas: te avisamos cuando una vigilada baja de su alerta" : "Hacen falta para que te avise cuando una vigilada baja de precio"}</span>
      </span>
      {#if notifyOk === false}<button class="btn" onclick={allowNotify}>Permitir</button>{/if}
    </div>
  </div>

  <h3 class="title">Preferencias</h3>
  <div class="card">
    <label class="item">
      <span class="txt">
        <span class="name">Moneda</span>
        <span class="desc">Los precios se pasan con el BCE y el dólar oficial del BCRA</span>
      </span>
      <select class="select" bind:value={app.data.settings.currency}>
        {#each CURRENCIES as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
    <button class="item" onclick={() => (picking = true)}>
      <span class="txt">
        <span class="name">Salgo de</span>
        <span class="desc">{place(s.home)?.city ?? s.home} ({s.home})</span>
      </span>
      <MapPin size={18} class="ico" />
    </button>
  </div>

  <h3 class="title">Tema</h3>
  <div class="chips">
    {#each THEMES as t (t.id)}
      <button class="chip" class:on={s.theme === t.id} onclick={() => setTheme(t.id)}><span class="sw" style="background: {t.swatch}"></span>{t.label}</button>
    {/each}
  </div>

  <h3 class="title">App</h3>
  <div class="card">
    <div class="item">
      <span class="txt">
        <span class="name">Versión</span>
        <span class="desc num">{update.current || "web"}</span>
      </span>
      {#if canUpdate()}
        <button class="btn" onclick={checkUpdate}><Download size={15} /> {update.status === "ready" ? "Instalar" : "Buscar actualización"}</button>
      {/if}
    </div>
    <button class="item" disabled={!app.data.recent.length} onclick={() => ((app.data.recent = []), nav.go("home"))}>
      <span class="txt">
        <span class="name">Borrar búsquedas recientes</span>
        <span class="desc">{app.data.recent.length ? `${app.data.recent.length} guardadas` : "No hay ninguna"}</span>
      </span>
    </button>
  </div>
  <p class="hint about">
    Tramo no vende nada: cada resultado te lleva al sitio de la aerolínea, al sitio donde se encontró o a Google Flights y Google Hotels para comprar.
    Los precios del calendario son tarifas vistas hace poco, no garantizadas; "Ver precio de hoy" le pregunta a los sitios.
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
  .gap {
    margin-top: 12px;
  }
  .select {
    min-height: 38px;
    padding: 0 10px;
    border: 1px solid var(--line-strong);
    border-radius: 10px;
    background: var(--bg);
  }
  .sw {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 8px;
    border-radius: 50%;
  }
  .chip {
    display: inline-flex;
    align-items: center;
  }
  .about {
    margin-top: 16px;
  }
  .item:disabled {
    opacity: 0.5;
  }
</style>
