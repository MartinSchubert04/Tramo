<script lang="ts">
  // La busqueda, como el formulario de cualquier app de viajes: que se busca (vuelo, vuelo +
  // estadia, estadia), desde y hasta (con boton para invertirlos), cuando, quienes viajan, ida y
  // vuelta o solo ida, filtros y un boton grande. Compacta: entra entera en la pantalla de un
  // celular sin desplazarse. Abajo, las busquedas recientes para repetirlas.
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
    return p ? `${p.members ? "todos los aeropuertos" : p.code} · ${countryName(p.country)}` : "";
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
</header>

<div class="page">
  <div class="seg kinds" role="tablist">
    {#each KINDS as k (k.id)}
      <button role="tab" aria-selected={q.kind === k.id} class:on={q.kind === k.id} onclick={() => (app.data.draft.kind = k.id)}>
        {#if k.id === "stay"}<BedDouble size={15} />{:else}<Plane size={15} />{/if}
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
        <button class="swap" aria-label="Invertir origen y destino" disabled={!q.destination} onclick={swap}><ArrowUpDown size={17} /></button>
      </div>
    {/if}
    <button class="place" onclick={() => (open = "to")}>
      {#if needsFlight(q)}<PlaneLanding size={20} class="ico" />{:else}<BedDouble size={20} class="ico" />{/if}
      <span class="txt">
        <span class="lbl">{needsFlight(q) ? "Hasta" : "Dónde"}</span>
        {#if q.destination}
          <span class="big">{cityLine(q.destination)}</span>
          <span class="small">{subLine(q.destination)}</span>
        {:else}<span class="big ph">{needsFlight(q) ? "Elegí el destino" : "Elegí la ciudad"}</span>{/if}
      </span>
    </button>
  </div>

  {#if needsFlight(q)}
    <div class="seg trip">
      <button class:on={q.roundTrip} onclick={() => (app.data.draft.roundTrip = true)}>Ida y vuelta</button>
      <button class:on={!q.roundTrip} onclick={() => (app.data.draft.roundTrip = false)}>Solo ida</button>
    </div>
  {/if}

  <div class="grid">
    <button class="card box" onclick={() => (open = "when")}>
      <span class="lbl"><CalendarDays size={14} class="ico" /> Cuándo</span>
      <span class="mid">{whenMode}</span>
      <span class="small">{whenText(q)}{nights ? ` · ${nights}` : ""}</span>
    </button>
    <button class="card box" onclick={() => (open = "who")}>
      <span class="lbl"><Users size={14} class="ico" /> Viajeros</span>
      <span class="mid">{who}</span>
    </button>
  </div>

  <button class="filters" onclick={() => (open = "filters")}>
    <SlidersHorizontal size={15} />
    <span>{nf ? `Filtros (${nf})` : "Filtros: escalas, horarios, aerolíneas…"}</span>
  </button>

  <button class="btn primary block go" disabled={!!err} onclick={() => run(q)}>
    <SearchIcon size={18} />
    {cta}
  </button>
  {#if err}<p class="err">{err}</p>{/if}

  {#if app.data.recent.length}
    <h3 class="title">Búsquedas recientes</h3>
    <div class="recent">
      {#each app.data.recent as r, i (i)}
        <button class="card again" onclick={() => (app.data.draft = structuredClone($state.snapshot(r)))}>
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
  <Picker title={needsFlight(q) ? "Hasta" : "Dónde"} recent={recentCodes} onpick={(c) => pick("destination", c)} onclose={() => (open = null)} />
{:else if open === "when"}
  <WhenSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "who"}
  <TravellersSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "filters"}
  <FilterSheet bind:filters={app.data.draft.filters} kind={q.kind} airlines={[]} currency={app.data.settings.currency} onclose={() => (open = null)} />
{/if}

<style>
  .hero {
    padding: calc(env(safe-area-inset-top) + 12px) 16px 0;
    max-width: 720px;
    margin: 0 auto;
  }
  .brand {
    display: flex;
    align-items: center;
    justify-content: space-between;
    min-height: 24px;
  }
  .logo {
    font-weight: 700;
    font-size: 14px;
    color: var(--accent);
    letter-spacing: 0.04em;
  }
  .demo {
    font-size: 11.5px;
    color: var(--warn);
    border: 1px solid color-mix(in srgb, var(--warn) 50%, transparent);
    border-radius: 999px;
    padding: 3px 10px;
  }
  h1 {
    margin: 4px 0 0;
    font-size: 21px;
    line-height: 1.2;
  }
  .page {
    padding-top: 12px;
  }
  .kinds,
  .trip,
  .route {
    margin-bottom: 10px;
  }
  .kinds button {
    gap: 5px;
    font-size: 12px;
    white-space: nowrap;
  }
  .place {
    display: flex;
    align-items: center;
    gap: 14px;
    width: 100%;
    min-height: 62px;
    padding: 9px 16px;
    text-align: left;
  }
  .place:active,
  .box:active,
  .again:active {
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
    top: -18px;
    width: 36px;
    height: 36px;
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
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    color: var(--text-3);
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .big {
    font-size: 17px;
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
    font-size: 14px;
    font-weight: 700;
    color: var(--text);
  }
  .small {
    font-size: 12px;
    color: var(--text-2);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    max-width: 100%;
  }
  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 10px;
  }
  .box .small {
    white-space: normal;
  }
  .box {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 3px;
    min-width: 0;
    min-height: 76px;
    padding: 10px 14px;
    text-align: left;
  }
  .filters {
    display: flex;
    align-items: center;
    gap: 8px;
    width: 100%;
    min-height: 42px;
    padding: 0 4px;
    color: var(--text-2);
    font-size: 12.5px;
    text-align: left;
  }
  .filters span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .go {
    min-height: 52px;
    font-size: 16px;
  }
  .err {
    margin: 8px 4px 0;
    font-size: 13px;
    color: var(--warn);
  }
  .recent {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .again {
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
