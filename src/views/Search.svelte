<script lang="ts">
  // La busqueda, como el formulario de cualquier app de viajes: que se busca (vuelo, vuelo +
  // estadia, estadia), desde y hasta (con boton para invertirlos), cuando, quienes viajan, ida y
  // vuelta o solo ida, filtros y un boton grande. Abajo, las busquedas recientes para repetirlas.
  import { ArrowUpDown, BedDouble, CalendarDays, Plane, PlaneLanding, PlaneTakeoff, Search as SearchIcon, SlidersHorizontal, Users } from "@lucide/svelte";
  import Picker from "../components/Picker.svelte";
  import WhenSheet from "../components/WhenSheet.svelte";
  import TravellersSheet from "../components/TravellersSheet.svelte";
  import FilterSheet from "../components/FilterSheet.svelte";
  import { activeFilters } from "../lib/filters";
  import { nav } from "../lib/nav.svelte";
  import { countryName, place } from "../lib/places";
  import { defaultQuery, hasReturn, needsFlight, problem, summary, title, whenText } from "../lib/query";
  import { run } from "../lib/run.svelte";
  import { isDemo } from "../lib/search";
  import { app } from "../lib/store.svelte";
  import { plural } from "../lib/format";
  import type { TripKind } from "../lib/types";

  const q = $derived(app.data.draft);
  let open = $state<null | "from" | "to" | "when" | "who" | "filters">(null);
  const err = $derived(problem(q));
  const nf = $derived(activeFilters(q.filters));

  const KINDS: { id: TripKind; label: string }[] = [
    { id: "flight", label: "Vuelo" },
    { id: "flight+stay", label: "Vuelo + estadía" },
    { id: "stay", label: "Estadía" },
  ];

  const recentCodes = $derived.by(() => {
    const codes = [app.data.settings.home, ...app.data.recent.flatMap((r) => [r.origin, r.destination])].filter(Boolean);
    return [...new Set(codes)].slice(0, 8);
  });

  const cityLine = (code: string) => place(code)?.city.replace(/ \(.*\)$/, "") ?? "";
  const subLine = (code: string) => {
    const p = place(code);
    return p ? `${p.members ? "Todos los aeropuertos" : p.code} · ${countryName(p.country)}` : "";
  };

  function pick(field: "origin" | "destination", code: string) {
    app.data.draft[field] = code;
    nav.back();
  }

  function swap() {
    const d = app.data.draft;
    if (!d.destination) return;
    [d.origin, d.destination] = [d.destination, d.origin];
  }

  function setKind(k: TripKind) {
    app.data.draft.kind = k;
    // Una estadia necesita un lugar concreto: "a cualquier lado" no sirve.
    if (k !== "flight" && !app.data.draft.destination) open = "to";
  }

  const whenMode = $derived(q.when === "flexible" ? "Fechas flexibles" : q.when === "range" ? "Entre fechas" : "Fechas exactas");
  const nights = $derived(q.when !== "exact" && hasReturn(q) ? `${q.nightsMin} a ${q.nightsMax} noches` : "");
  const who = $derived(
    [plural(q.adults, "adulto"), q.children.length ? plural(q.children.length, "menor", "menores") : "", q.kind !== "flight" && q.rooms > 1 ? plural(q.rooms, "habitación", "habitaciones") : ""]
      .filter(Boolean)
      .join(", "),
  );
  const cta = $derived(q.kind === "stay" ? "Buscar estadías" : q.kind === "flight" ? "Buscar vuelos" : "Buscar viajes");
</script>

<header class="hero">
  <div class="brand">
    <span class="logo">tramo</span>
    {#if isDemo(app.data.settings)}<button class="demo" onclick={() => nav.go("settings")}>datos de ejemplo</button>{/if}
  </div>
  <h1>¿A dónde querés ir?</h1>
  <p class="dim">Buscamos el precio más bajo en Turismo City, Aerolíneas, JetSMART, Despegar y Almundo.</p>
</header>

<div class="page">
  <div class="kinds" role="tablist">
    {#each KINDS as k (k.id)}
      <button role="tab" aria-selected={q.kind === k.id} class:on={q.kind === k.id} onclick={() => setKind(k.id)}>
        {#if k.id === "stay"}<BedDouble size={16} />{:else}<Plane size={16} />{/if}
        {k.label}
      </button>
    {/each}
  </div>

  <div class="card route">
    {#if needsFlight(q)}
      <button class="place" onclick={() => (open = "from")}>
        <PlaneTakeoff size={20} class="ico" />
        <span class="txt">
          <span class="lbl">Desde</span>
          {#if q.origin}
            <span class="big">{cityLine(q.origin)}</span>
            <span class="small">{subLine(q.origin)}</span>
          {:else}<span class="big ph">Elegí el origen</span>{/if}
        </span>
      </button>
      <div class="divider">
        <button class="swap" aria-label="Invertir origen y destino" disabled={!q.destination} onclick={swap}><ArrowUpDown size={18} /></button>
      </div>
    {/if}
    <button class="place" onclick={() => (open = "to")}>
      {#if needsFlight(q)}<PlaneLanding size={20} class="ico" />{:else}<BedDouble size={20} class="ico" />{/if}
      <span class="txt">
        <span class="lbl">{needsFlight(q) ? "Hasta" : "Dónde"}</span>
        {#if q.destination}
          <span class="big">{cityLine(q.destination)}</span>
          <span class="small">{subLine(q.destination)}</span>
        {:else if needsFlight(q)}
          <span class="big">Cualquier lado</span>
          <span class="small">Te mostramos los destinos más baratos · tocá para elegir uno</span>
        {:else}<span class="big ph">Elegí la ciudad</span>{/if}
      </span>
    </button>
  </div>

  {#if needsFlight(q)}
    <div class="seg">
      <button class:on={q.roundTrip} onclick={() => (app.data.draft.roundTrip = true)}>Ida y vuelta</button>
      <button class:on={!q.roundTrip} onclick={() => (app.data.draft.roundTrip = false)}>Solo ida</button>
    </div>
  {/if}

  <div class="grid">
    <button class="card field" onclick={() => (open = "when")}>
      <CalendarDays size={18} class="ico" />
      <span class="txt">
        <span class="lbl">Cuándo</span>
        <span class="mid">{whenMode}</span>
        <span class="small">{whenText(q)}{nights ? ` · ${nights}` : ""}</span>
      </span>
    </button>
    <button class="card field" onclick={() => (open = "who")}>
      <Users size={18} class="ico" />
      <span class="txt">
        <span class="lbl">Viajeros</span>
        <span class="mid">{who}</span>
      </span>
    </button>
  </div>

  <button class="filters" onclick={() => (open = "filters")}>
    <SlidersHorizontal size={16} />
    {nf ? `Filtros (${nf})` : "Filtros: escalas, horarios, aerolíneas, estrellas…"}
  </button>

  <button class="btn primary block go" disabled={!!err} onclick={() => run(q)}>
    <SearchIcon size={18} />
    {cta}
  </button>
  {#if err}<p class="hint">{err}</p>{/if}

  {#if app.data.recent.length}
    <h3 class="title">Búsquedas recientes</h3>
    <div class="recent">
      {#each app.data.recent as r, i (i)}
        <button class="card item" onclick={() => (app.data.draft = structuredClone($state.snapshot(r)))}>
          <span class="mid">{title(r)}</span>
          <span class="small">{summary(r)}</span>
        </button>
      {/each}
    </div>
    <button class="btn ghost reset" onclick={() => (app.data.draft = defaultQuery(app.data.settings.home))}>Empezar de cero</button>
  {/if}
</div>

{#if open === "from"}
  <Picker title="Desde" recent={recentCodes} onpick={(c) => pick("origin", c)} onclose={() => (open = null)} />
{:else if open === "to"}
  <Picker title={needsFlight(q) ? "Hasta" : "Dónde"} recent={recentCodes} anywhere={q.kind === "flight"} onpick={(c) => pick("destination", c)} onclose={() => (open = null)} />
{:else if open === "when"}
  <WhenSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "who"}
  <TravellersSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "filters"}
  <FilterSheet bind:filters={app.data.draft.filters} kind={q.kind} airlines={[]} currency={app.data.settings.currency} onclose={() => (open = null)} />
{/if}

<style>
  .hero {
    padding: calc(env(safe-area-inset-top) + 18px) 18px 6px;
    max-width: 720px;
    margin: 0 auto;
  }
  .brand {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .logo {
    font-weight: 700;
    font-size: 15px;
    color: var(--accent);
    letter-spacing: 0.04em;
  }
  .demo {
    font-size: 12px;
    color: var(--warn);
    border: 1px solid color-mix(in srgb, var(--warn) 50%, transparent);
    border-radius: 999px;
    padding: 4px 10px;
  }
  h1 {
    margin: 14px 0 4px;
    font-size: 24px;
    line-height: 1.2;
  }
  .hero p {
    margin: 0;
    font-size: 12.5px;
  }
  .page {
    padding-top: 14px;
  }
  .kinds,
  .seg {
    display: flex;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: var(--panel);
    border: 1px solid var(--line);
    margin-bottom: 12px;
  }
  .kinds button,
  .seg button {
    flex: 1;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    min-height: 40px;
    border-radius: 9px;
    color: var(--text-2);
    font-size: 13px;
  }
  .kinds button.on,
  .seg button.on {
    background: var(--panel-2);
    color: var(--text);
    font-weight: 700;
    box-shadow: inset 0 0 0 1px var(--line-strong);
  }
  .card {
    background: var(--panel);
    border: 1px solid var(--line);
    border-radius: 14px;
  }
  .route {
    margin-bottom: 12px;
  }
  .place {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    padding: 14px 16px;
    text-align: left;
    min-height: 72px;
  }
  .place:active,
  .field:active,
  .item:active {
    background: var(--hover);
  }
  .divider {
    position: relative;
    height: 1px;
    margin: 0 16px 0 50px;
    background: var(--line);
  }
  .swap {
    position: absolute;
    right: 4px;
    top: -19px;
    width: 38px;
    height: 38px;
    display: grid;
    place-items: center;
    border-radius: 50%;
    background: var(--panel-2);
    border: 1px solid var(--line-strong);
    color: var(--text);
  }
  .swap:disabled {
    opacity: 0.35;
  }
  .txt {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
  .lbl {
    font-size: 11.5px;
    color: var(--text-3);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .big {
    font-size: 18px;
    font-weight: 700;
    color: var(--text);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .big.ph {
    color: var(--text-2);
    font-weight: 400;
  }
  .mid {
    font-size: 14.5px;
    font-weight: 700;
    color: var(--text);
  }
  .small {
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
  }
  :global(.ico) {
    color: var(--accent);
    flex: none;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
    margin-bottom: 10px;
  }
  .field {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    padding: 14px;
    text-align: left;
    min-height: 88px;
  }
  .filters {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    padding: 10px 4px;
    color: var(--text-2);
    font-size: 13px;
  }
  .go {
    margin-top: 6px;
    min-height: 54px;
    border-radius: 14px;
    font-size: 16px;
  }
  .hint {
    margin: 8px 4px 0;
    font-size: 13px;
    color: var(--warn);
  }
  .title {
    margin: 26px 2px 10px;
    font-size: 14px;
  }
  .recent {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 12px 14px;
    text-align: left;
  }
  .reset {
    margin-top: 6px;
  }
</style>
