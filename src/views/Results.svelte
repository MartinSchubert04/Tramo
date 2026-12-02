<script lang="ts">
  // Resultados de la ultima busqueda: una tarjeta por viaje o el calendario de precios por dia de
  // salida. Los filtros se aplican sobre lo encontrado al momento. Desde aca se vigila la
  // busqueda para seguir su precio (y poner una alerta en Vigiladas).
  import { Bell, BellOff, LoaderCircle, SearchX, SlidersHorizontal, X } from "@lucide/svelte";
  import Calendar from "../components/Calendar.svelte";
  import FilterSheet from "../components/FilterSheet.svelte";
  import TripLine from "../components/TripLine.svelte";
  import TripSheet from "../components/TripSheet.svelte";
  import { activeFilters, airlinesIn, applyFilters } from "../lib/filters";
  import { day as dayName, money, monthName, plural } from "../lib/format";
  import { nav } from "../lib/nav.svelte";
  import { summary, title } from "../lib/query";
  import { progress, run } from "../lib/run.svelte";
  import { calendar, combine, priceStaysFor, siteName, SITES } from "../lib/search";
  import { showSite } from "../lib/sites/scraper";
  import { app } from "../lib/store.svelte";
  import { toast } from "../lib/ui.svelte";
  import { addWatch, removeWatch, watchOf } from "../lib/watch.svelte";
  import { monthsBetween } from "../lib/dates";
  import type { SiteId, Trip } from "../lib/types";

  let view = $state<"list" | "calendar">("list");
  let day = $state<string | null>(null);
  let shown = $state(40);
  let openTrip = $state<Trip | null>(null);
  let filtersOpen = $state(false);

  const last = $derived(app.last);
  const all = $derived(last ? combine(last.result, last.query, last.query.filters) : []);
  const trips = $derived(last ? applyFilters(all, last.query.filters) : []);
  // En vuelo + hotel el calendario muestra el vuelo de cada dia (los hoteles se cotizan para
  // pocos vuelos): tocar un dia cotiza hoteles para esa fecha.
  const flightsOnly = $derived(last?.query.kind === "flight+stay" ? applyFilters(combine(last.result, { ...last.query, kind: "flight" }, last.query.filters), last.query.filters) : null);
  const days = $derived(calendar(flightsOnly ?? trips));
  let pricing = $state(false);
  const listed = $derived(day ? trips.filter((t) => t.depart === day) : trips);
  const months = $derived(days.length ? monthsBetween(days[0].date, days.at(-1)!.date) : []);
  const cheapest = $derived(trips.find((t) => !t.estimate) ?? null);
  const minTotal = $derived(trips.reduce((m, t) => (t.estimate ? m : Math.min(m, t.total)), Infinity));
  const watched = $derived(last ? watchOf(last.query) : undefined);
  const nf = $derived(last ? activeFilters(last.query.filters) : 0);

  // El contador de las pestañas sigue a los filtros.
  $effect(() => {
    if (app.last && app.last.count !== trips.length) app.last.count = trips.length;
  });

  async function pickDay(d: string | null) {
    day = d;
    if (!d) return;
    view = "list";
    if (!app.last || !flightsOnly) return;
    const flights = flightsOnly.filter((t) => t.depart === d && t.flight).map((t) => t.flight!);
    pricing = true;
    try {
      await priceStaysFor(app.last.result, app.last.query, flights, app.data.settings);
    } catch (e) {
      toast(`No se pudieron cotizar estadías: ${(e as Error).message}`, "bad", 5000);
    } finally {
      pricing = false;
    }
  }

  /** Abre el sitio para pasar su verificacion y, al cerrarlo, vuelve a buscar. */
  async function verify(site: SiteId, url: string, name: string) {
    await showSite(site, url, name);
    if (app.last) run(app.last.query);
  }

  function toggleWatch() {
    if (!last) return;
    if (watched) {
      removeWatch(watched.id);
      toast("Dejaste de vigilarla", "info");
    } else {
      addWatch(last.query, cheapest ? { total: cheapest.total, currency: cheapest.currency } : null);
      toast("Vigilada: Tramo la revisa sola. En Vigiladas podés poner una alerta de precio.", "ok", 4500);
    }
  }

  const pct = (done: number, total: number) => (total ? Math.round((done / total) * 100) : 8);
</script>

<header class="topbar">
  <div class="heading">
    <h1>Resultados</h1>
    {#if last}<span class="sub">{title(last.query)}</span>{/if}
  </div>
  {#if last && !progress.busy}
    <button class="icon-btn" aria-label={watched ? "Dejar de vigilar" : "Vigilar esta búsqueda"} onclick={toggleWatch}>
      {#if watched}<BellOff size={19} />{:else}<Bell size={19} />{/if}
    </button>
    <button class="icon-btn filters" aria-label="Filtros" onclick={() => (filtersOpen = true)}>
      <SlidersHorizontal size={19} />
      {#if nf}<span class="dot num">{nf}</span>{/if}
    </button>
  {/if}
</header>

<div class="page">
  {#if progress.busy}
    <div class="card busy">
      <div class="row"><LoaderCircle size={18} class="spin" /><span class="grow">{progress.what || "Buscando"}</span>{#if progress.total}<span class="num muted">{progress.done}/{progress.total}</span>{/if}</div>
      <div class="progress"><span style="width: {pct(progress.done, progress.total)}%"></span></div>
      <p class="hint">Los sitios se consultan de a poco para que no nos frenen. Puede tardar un par de minutos.</p>
    </div>
  {:else if !last}
    <div class="empty">
      <span class="big-ic"><SearchX size={28} /></span>
      <h2>Todavía no buscaste nada</h2>
      <p>Elegí a dónde y cuándo en Buscar: acá aparecen los viajes del más barato al más caro.</p>
      <button class="btn primary" onclick={() => nav.go("home")}>Ir a buscar</button>
    </div>
  {:else}
    {@const r = last.result}
    {#if r.sources.includes("demo")}
      <div class="notice warn">Datos de ejemplo: precios inventados para probar la app. Apagalos en Ajustes para ver precios reales.</div>
    {/if}
    {#each r.blocked as id (id)}
      {@const site = SITES.find((x) => x.id === id)}
      {#if site}
        <div class="notice warn row">
          <span class="grow">{site.name} pide verificar que no sos un robot.</span>
          <button class="btn" onclick={() => verify(site.id, site.url, site.name)}>Verificar</button>
        </div>
      {/if}
    {/each}
    {#each r.errors.filter((e) => !/no sos un robot/.test(e)) as e (e)}<div class="notice bad">{e}</div>{/each}
    {#each r.notes as n (n)}<div class="notice">{n}</div>{/each}
    {#if r.notOnSale.length && !r.estimates.length}
      <div class="notice">Todavía no a la venta: {r.notOnSale.map(monthName).join(", ")}. Vigilá la búsqueda para verlos cuando salgan.</div>
    {/if}

    {#if trips.length}
      <div class="card summary">
        <div class="row">
          <span class="grow">
            <span class="count">{plural(trips.length, "viaje")}</span>
            {#if all.length !== trips.length}<span class="muted"> de {all.length}</span>{/if}
          </span>
          {#if cheapest}<span class="from">desde <b class="num">{money(cheapest.total, cheapest.currency)}</b></span>{/if}
        </div>
        <span class="muted small">{summary(last.query)}{r.sources.length ? ` · ${r.sources.map(siteName).join(", ")}` : ""}</span>
      </div>

      <div class="seg views">
        <button class:on={view === "list"} onclick={() => (view = "list")}>Lista</button>
        <button class:on={view === "calendar"} onclick={() => (view = "calendar")}>Calendario</button>
      </div>
      {#if day}
        <div class="chips picked"><button class="chip on" onclick={() => (day = null)}>Sale el {dayName(day)} <X size={14} /></button></div>
      {/if}

      {#if view === "calendar"}
        {#if flightsOnly}<p class="hint top">Precio del vuelo por día de salida. Tocá un día para cotizar estadías.</p>{/if}
        <Calendar {days} {months} selected={day} onpick={pickDay} />
      {:else}
        {#if pricing}<div class="notice row"><LoaderCircle size={16} class="spin" /> Cotizando estadías para el {dayName(day!)}</div>{/if}
        {#if day && !listed.length && !pricing}<div class="notice">Ningún viaje con estadía pasa los filtros ese día.</div>{/if}
        <div class="list">
          {#each listed.slice(0, shown) as t (t.id)}
            <TripLine trip={t} best={!t.estimate && t.total === minTotal} onopen={() => (openTrip = t)} />
          {/each}
        </div>
        {#if listed.length > shown}
          <button class="btn block more" onclick={() => (shown += 40)}>Ver más (quedan {listed.length - shown})</button>
        {/if}
      {/if}
    {:else if !r.errors.length}
      <div class="empty">
        <span class="big-ic"><SearchX size={28} /></span>
        <h2>No hay resultados</h2>
        <p>{nf ? "Ningún viaje pasa estos filtros." : "Los sitios no tienen precios para esta búsqueda. Probá con otras fechas."}</p>
        {#if nf}<button class="btn" onclick={() => (filtersOpen = true)}>Cambiar filtros</button>{/if}
      </div>
    {/if}
  {/if}
</div>

{#if openTrip && last}
  <TripSheet trip={openTrip} query={last.query} result={last.result} onclose={() => (openTrip = null)} />
{/if}
{#if filtersOpen && app.last}
  <FilterSheet bind:filters={app.last.query.filters} kind={app.last.query.kind} airlines={airlinesIn(all)} currency={app.last.result.currency} onclose={() => (filtersOpen = false)} />
{/if}

<style>
  .busy {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
  }
  .summary {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 14px;
    margin-bottom: 10px;
  }
  .count {
    font-weight: 700;
  }
  .from {
    font-size: 13px;
    color: var(--text-2);
    white-space: nowrap;
  }
  .from b {
    color: var(--cheap);
    font-size: 15px;
  }
  .small {
    font-size: 12px;
  }
  .views {
    margin-bottom: 10px;
  }
  .picked {
    margin-bottom: 10px;
  }
  .picked .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }
  .top {
    margin: 0 2px 10px;
  }
  .list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .more {
    margin-top: 12px;
  }
  .filters {
    position: relative;
  }
  .dot {
    position: absolute;
    top: 2px;
    right: 2px;
    min-width: 16px;
    height: 16px;
    border-radius: 999px;
    background: var(--accent);
    color: var(--accent-ink);
    font-size: 10px;
    font-weight: 700;
    line-height: 16px;
    text-align: center;
  }
</style>
