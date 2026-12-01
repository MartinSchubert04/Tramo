<script lang="ts">
  // La busqueda, armada como un buffer de opciones: cada linea es una clave y su valor, y tocarla
  // abre donde se cambia. Arriba la linea de comando resume todo como en Neovim. Abajo, las
  // busquedas recientes para repetirlas con un toque.
  import { ArrowUpDown, CornerDownLeft } from "@lucide/svelte";
  import Picker from "../components/Picker.svelte";
  import WhenSheet from "../components/WhenSheet.svelte";
  import TravellersSheet from "../components/TravellersSheet.svelte";
  import FilterSheet from "../components/FilterSheet.svelte";
  import { activeFilters } from "../lib/filters";
  import { nav } from "../lib/nav.svelte";
  import { COUNTRIES, place } from "../lib/places";
  import { command, defaultQuery, hasReturn, needsFlight, problem, title, whenText } from "../lib/query";
  import { run } from "../lib/run.svelte";
  import { isDemo } from "../lib/search";
  import { app } from "../lib/store.svelte";
  import { plural } from "../lib/format";
  import type { TripKind } from "../lib/types";

  const q = $derived(app.data.draft);
  let open = $state<null | "from" | "to" | "when" | "who" | "filters">(null);
  const err = $derived(problem(q));

  const KINDS: { id: TripKind; label: string }[] = [
    { id: "flight", label: "Flight" },
    { id: "flight+stay", label: "Flight + stay" },
    { id: "stay", label: "Stay" },
  ];

  const recentCodes = $derived.by(() => {
    const codes = [app.data.settings.home, ...app.data.recent.flatMap((r) => [r.origin, r.destination])].filter(Boolean);
    return [...new Set(codes)].slice(0, 8);
  });

  const placeText = (code: string) => {
    const p = place(code);
    return p ? `${p.city}, ${COUNTRIES[p.country] ?? p.country}` : "";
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
    const d = app.data.draft;
    d.kind = k;
    // Una estadia necesita un lugar concreto: "a cualquier lado" no sirve.
    if (k !== "flight" && !d.destination) open = "to";
  }

  const travellersText = $derived(
    [plural(q.adults, "adult"), q.children.length ? plural(q.children.length, "child", "children") : "", q.kind !== "flight" && q.rooms > 1 ? plural(q.rooms, "room") : ""]
      .filter(Boolean)
      .join(" · "),
  );

  const nf = $derived(activeFilters(q.filters));
  /** Numero de cada linea en el margen (sin vuelo no estan from ni type). */
  const ln = $derived(needsFlight(q) ? { from: 1, to: 2, type: 3, when: 4, who: 5, filters: 6 } : { from: 0, to: 1, type: 0, when: 2, who: 3, filters: 4 });
</script>

<header class="winbar">
  <span class="path"><span class="dim">tramo://</span>search</span>
  {#if isDemo(app.data.settings)}<button class="tag warn" onclick={() => nav.go("settings")}>[demo data]</button>{/if}
</header>

<div class="page">
  <div class="cmdline num" aria-label="Search summary">{command(q)}</div>

  <div class="chips kinds">
    {#each KINDS as k (k.id)}
      <button class="chip" class:on={q.kind === k.id} onclick={() => setKind(k.id)}>{k.label}</button>
    {/each}
  </div>

  <div class="buf">
    {#if needsFlight(q)}
      <button class="line" onclick={() => (open = "from")}>
        <span class="ln">{ln.from}</span>
        <span class="body"><span class="key">from</span> <span class="code">{q.origin || "—"}</span> <span class="sub">{placeText(q.origin) || "Pick an airport or city"}</span></span>
        <span></span>
      </button>
    {/if}
    <div class="line to">
      <span class="ln">{ln.to}</span>
      <button class="body tap" onclick={() => (open = "to")}>
        <span class="key">{needsFlight(q) ? "to" : "stay in"}</span>
        <span class="code">{q.destination || (needsFlight(q) ? "*" : "—")}</span>
        <span class="sub">{q.destination ? placeText(q.destination) : needsFlight(q) ? "Anywhere, cheapest first" : "Pick a city"}</span>
      </button>
      {#if needsFlight(q)}
        <button class="icon-btn" aria-label="Swap origin and destination" disabled={!q.destination} onclick={swap}><ArrowUpDown size={16} /></button>
      {:else}<span></span>{/if}
    </div>
    {#if needsFlight(q)}
      <button class="line" onclick={() => (app.data.draft.roundTrip = !q.roundTrip)}>
        <span class="ln">{ln.type}</span>
        <span class="body"><span class="key">type</span> <span class="val">{q.roundTrip ? "round trip" : "one way"}</span> <span class="sub">tap to switch</span></span>
        <span></span>
      </button>
    {/if}
    <button class="line" onclick={() => (open = "when")}>
      <span class="ln">{ln.when}</span>
      <span class="body">
        <span class="key">when</span>
        <span class="val">{q.when === "flexible" ? "flexible" : q.when === "range" ? "range" : "exact"} · {whenText(q)}</span>
        {#if q.when !== "exact" && hasReturn(q)}<span class="sub">{q.nightsMin}–{q.nightsMax} nights</span>{/if}
      </span>
      <span></span>
    </button>
    <button class="line" onclick={() => (open = "who")}>
      <span class="ln">{ln.who}</span>
      <span class="body"><span class="key">travellers</span> <span class="val">{travellersText}</span></span>
      <span></span>
    </button>
    <button class="line" onclick={() => (open = "filters")}>
      <span class="ln">{ln.filters}</span>
      <span class="body"><span class="key">filters</span> <span class="val">{nf ? `${nf} on` : "none"}</span> <span class="sub">stops, times, airlines, stars… (also in Results)</span></span>
      <span></span>
    </button>
  </div>

  <button class="btn primary block go" disabled={!!err} onclick={() => run(q)}>
    <CornerDownLeft size={16} /> Search
  </button>
  {#if err}<p class="dim err">{err}</p>{/if}

  {#if app.data.recent.length}
    <h3 class="section">recent</h3>
    <div class="buf">
      {#each app.data.recent as r, i (i)}
        <button class="line" onclick={() => (app.data.draft = structuredClone($state.snapshot(r)))}>
          <span class="ln">{i + 1}</span>
          <span class="body"><span class="val">{title(r)}</span><span class="sub">{command(r)}</span></span>
          <span></span>
        </button>
      {/each}
    </div>
    <button class="btn ghost reset" onclick={() => (app.data.draft = defaultQuery(app.data.settings.home))}>Start over</button>
  {/if}
</div>

{#if open === "from"}
  <Picker title="From" recent={recentCodes} onpick={(c) => pick("origin", c)} onclose={() => (open = null)} />
{:else if open === "to"}
  <Picker title={needsFlight(q) ? "To" : "Stay in"} recent={recentCodes} anywhere={q.kind === "flight"} onpick={(c) => pick("destination", c)} onclose={() => (open = null)} />
{:else if open === "when"}
  <WhenSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "who"}
  <TravellersSheet bind:query={app.data.draft} onclose={() => (open = null)} />
{:else if open === "filters"}
  <FilterSheet bind:filters={app.data.draft.filters} kind={q.kind} airlines={[]} currency={app.data.settings.currency} onclose={() => (open = null)} />
{/if}

<style>
  .cmdline {
    padding: 10px 12px;
    margin-bottom: 12px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
    color: var(--syn-kw);
    font-size: 12.5px;
    overflow-x: auto;
    white-space: nowrap;
  }
  .kinds {
    margin-bottom: 12px;
  }
  .code {
    color: var(--syn-num);
    font-weight: 700;
  }
  .val {
    display: inline;
  }
  .body .sub {
    display: block;
  }
  .to .tap {
    text-align: left;
  }
  .tag {
    font-size: 12px;
  }
  .go {
    margin-top: 14px;
  }
  .err {
    margin: 8px 2px 0;
    font-size: 12.5px;
  }
  .reset {
    margin-top: 6px;
  }
</style>
