<script lang="ts">
  // Resultados de la ultima busqueda: lista (un buffer con numeros de linea) o calendario de
  // precios por dia de salida. Los filtros se aplican sobre lo encontrado al momento. Desde aca se
  // vigila la busqueda para seguir su precio.
  import { Eye, EyeOff, SlidersHorizontal, LoaderCircle } from "@lucide/svelte";
  import Calendar from "../components/Calendar.svelte";
  import FilterSheet from "../components/FilterSheet.svelte";
  import TripLine from "../components/TripLine.svelte";
  import TripSheet from "../components/TripSheet.svelte";
  import { activeFilters, airlinesIn, applyFilters } from "../lib/filters";
  import { money, monthName, plural } from "../lib/format";
  import { cityOf } from "../lib/places";
  import { nav } from "../lib/nav.svelte";
  import { progress } from "../lib/run.svelte";
  import { calendar, combine, priceStaysFor, siteName, SITES } from "../lib/search";
  import { run } from "../lib/run.svelte";
  import { showSite } from "../lib/sites/scraper";
  import { app } from "../lib/store.svelte";
  import { toast } from "../lib/ui.svelte";
  import { addWatch, removeWatch, watchOf } from "../lib/watch.svelte";
  import { monthsBetween } from "../lib/dates";
  import type { SiteId, Trip } from "../lib/types";

  let view = $state<"list" | "calendar">("list");
  let day = $state<string | null>(null);
  let shown = $state(60);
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

  // El contador de la statusline sigue a los filtros.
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
      toast("Vigilada: se vuelve a revisar cada vez que abrís la app", "ok");
    }
  }

  const path = $derived(
    last ? (last.query.kind === "stay" ? `stay/${last.query.destination}` : `${last.query.origin}→${last.query.destination || "*"}`) : "",
  );
  const bar = (done: number, total: number) => {
    const w = 16;
    const k = total ? Math.round((done / total) * w) : 0;
    return `${"█".repeat(k)}${"░".repeat(w - k)}`;
  };
</script>

<header class="winbar">
  <span class="path">Resultados{path ? ` · ${path}` : ""}</span>
  {#if last && !progress.busy}
    <button class="icon-btn" aria-label={watched ? "Dejar de vigilar" : "Vigilar esta búsqueda"} onclick={toggleWatch}>
      {#if watched}<EyeOff size={17} />{:else}<Eye size={17} />{/if}
    </button>
    <button class="icon-btn filters" aria-label="Filtros" onclick={() => (filtersOpen = true)}>
      <SlidersHorizontal size={17} />
      {#if activeFilters(last.query.filters)}<span class="count n">{activeFilters(last.query.filters)}</span>{/if}
    </button>
  {/if}
</header>

<div class="page">
  {#if progress.busy}
    <div class="busy">
      <LoaderCircle size={16} class="spin" />
      <span>{progress.what}</span>
      {#if progress.total}<span class="num dim">{bar(progress.done, progress.total)} {progress.done}/{progress.total}</span>{/if}
    </div>
  {:else if !last}
    <div class="empty">
      {#each Array(6) as _, i (i)}<span class="tilde">~</span>{/each}
      <p>Todavía no buscaste nada.</p>
      <button class="btn" onclick={() => nav.go("home")}>Ir a buscar</button>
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

    <div class="summary">
      <span>{plural(trips.length, "viaje")}{all.length !== trips.length ? ` de ${all.length}` : ""}</span>
      {#if cheapest}<span> · desde <span class="ok num">{money(cheapest.total, cheapest.currency)}</span></span>{/if}
      {#if !last.query.destination && last.query.kind === "flight" && cheapest}<span class="dim"> · el mejor: {cityOf(cheapest.destination)}</span>{/if}
    </div>
    {#if r.sources.length}
      <div class="dim src">fuentes: {r.sources.map(siteName).join(", ")}</div>
    {/if}

    {#if trips.length}
      <div class="chips switch">
        <button class="chip" class:on={view === "list"} onclick={() => (view = "list")}>Lista</button>
        <button class="chip" class:on={view === "calendar"} onclick={() => (view = "calendar")}>Calendario</button>
        {#if day}<button class="chip on" onclick={() => (day = null)}>{day} ✕</button>{/if}
      </div>

      {#if view === "calendar"}
        {#if flightsOnly}<p class="dim hint">Precio del vuelo por día de salida. Tocá un día para cotizar estadías.</p>{/if}
        <Calendar {days} {months} selected={day} onpick={pickDay} />
      {:else}
        {#if pricing}<div class="busy"><LoaderCircle size={16} class="spin" /> Cotizando estadías para el {day}</div>{/if}
        {#if day && !listed.length && !pricing}<div class="notice">Ningún viaje con estadía pasa los filtros el {day}.</div>{/if}
        <div class="buf">
          {#each listed.slice(0, shown) as t, i (t.id)}
            <TripLine trip={t} n={i + 1} best={!t.estimate && t.total === minTotal} onopen={() => (openTrip = t)} />
          {/each}
        </div>
        {#if listed.length > shown}
          <button class="btn block more" onclick={() => (shown += 60)}>Ver más (quedan {listed.length - shown})</button>
        {/if}
      {/if}
    {:else if !r.errors.length}
      <div class="empty">
        {#each Array(4) as _, i (i)}<span class="tilde">~</span>{/each}
        <p>No hay resultados{activeFilters(last.query.filters) ? " con estos filtros" : ""}.</p>
        {#if activeFilters(last.query.filters)}<button class="btn" onclick={() => (filtersOpen = true)}>Cambiar filtros</button>{/if}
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
    flex-wrap: wrap;
    align-items: center;
    gap: 10px;
    padding: 18px 4px;
  }
  .hint {
    margin: 0 0 8px;
    font-size: 12px;
  }
  .summary {
    font-size: 13.5px;
  }
  .src {
    font-size: 11.5px;
    margin: 2px 0 12px;
  }
  .switch {
    margin-bottom: 10px;
  }
  .more {
    margin-top: 10px;
  }
  .filters {
    position: relative;
  }
  .count {
    position: absolute;
    top: 3px;
    right: 3px;
    font-size: 10px;
    font-weight: 700;
  }
  .empty p {
    margin: 16px 0;
  }
</style>
