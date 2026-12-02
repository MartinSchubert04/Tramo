<script lang="ts">
  // Busquedas vigiladas: una tarjeta por busqueda con el precio mas barato de la ultima revision,
  // cuanto cambio, la tendencia y la alerta de precio (avisa con una notificacion si baja del
  // precio elegido). Se revisan solas (lib/watch.svelte.ts) o a mano.
  import { Bell, BellRing, Eye, RefreshCw, Search, Trash2 } from "@lucide/svelte";
  import AlertSheet from "../components/AlertSheet.svelte";
  import { ago, money } from "../lib/format";
  import { nav } from "../lib/nav.svelte";
  import { summary, title } from "../lib/query";
  import { run } from "../lib/run.svelte";
  import { app } from "../lib/store.svelte";
  import { ask, toast } from "../lib/ui.svelte";
  import { delta, lastPrice, refresh, removeWatch, running, sparkline } from "../lib/watch.svelte";
  import type { Watch } from "../lib/types";

  let alertFor = $state<Watch | null>(null);

  async function again(w: Watch) {
    const total = await refresh(w).catch((e) => {
      toast(`No se pudo actualizar: ${(e as Error).message}`, "bad");
      return undefined;
    });
    if (total === null) toast("Esta vez no se encontró nada", "info");
  }

  async function drop(w: Watch) {
    if (await ask({ title: "¿Dejar de vigilar?", body: title(w.query), confirm: "Quitar", danger: true })) removeWatch(w.id);
  }

  async function refreshAll() {
    for (const w of app.data.watches) await again(w);
  }

  function open(w: Watch) {
    app.data.draft = structuredClone($state.snapshot(w.query));
    run(w.query);
  }
</script>

<header class="topbar">
  <div class="heading">
    <h1>Vigiladas</h1>
    {#if app.data.watches.length}<span class="sub">Tramo las revisa solas y te avisa si bajan</span>{/if}
  </div>
  {#if app.data.watches.length}
    <button class="icon-btn" aria-label="Actualizar todas" disabled={running.ids.length > 0} onclick={refreshAll}><RefreshCw size={19} class={running.ids.length ? "spin" : ""} /></button>
  {/if}
</header>

<div class="page">
  {#if !app.data.watches.length}
    <div class="empty">
      <span class="big-ic"><Eye size={28} /></span>
      <h2>Todavía no vigilás nada</h2>
      <p>Hacé una búsqueda y tocá la campana en Resultados. Tramo la vuelve a revisar sola y, si le ponés una alerta, te manda una notificación cuando baja del precio que elijas.</p>
      <button class="btn primary" onclick={() => nav.go("home")}>Ir a buscar</button>
    </div>
  {:else}
    <div class="list">
      {#each app.data.watches as w (w.id)}
        {@const p = lastPrice(w)}
        {@const d = delta(w)}
        {@const line = sparkline(w, 96, 32)}
        {@const below = !!(p && w.target && p.currency === w.target.currency && p.total <= w.target.price)}
        <div class="card watch">
          <button class="head" onclick={() => open(w)}>
            <span class="name">{title(w.query)}</span>
            <span class="desc">{summary(w.query)}</span>
          </button>

          <div class="price">
            <div class="now">
              {#if p}
                <span class="total num" class:low={below}>{money(p.total, p.currency)}</span>
                <span class="row meta">
                  {#if d}<span class="pill {d < 0 ? 'ok' : 'bad'}">{d < 0 ? "▼" : "▲"} {money(Math.abs(d), p.currency)}</span>{/if}
                  <span class="muted">{running.ids.includes(w.id) ? "revisando…" : ago(p.at)}</span>
                </span>
              {:else}
                <span class="muted">{running.ids.includes(w.id) ? "Revisando…" : "Todavía sin precio"}</span>
              {/if}
            </div>
            {#if line}
              <svg class="spark" viewBox="0 0 96 32" aria-hidden="true"><polyline points={line} /></svg>
            {/if}
          </div>

          <button class="alert" class:set={!!w.target} onclick={() => (alertFor = w)}>
            {#if w.target}
              <BellRing size={16} />
              <span class="grow">Te avisamos si baja de <b class="num">{money(w.target.price, w.target.currency)}</b></span>
              {#if below}<span class="pill ok">debajo</span>{/if}
            {:else}
              <Bell size={16} />
              <span class="grow">Poner una alerta de precio</span>
            {/if}
          </button>

          <div class="acts">
            <button class="btn" onclick={() => open(w)}><Search size={15} /> Ver resultados</button>
            <span class="grow"></span>
            <button class="icon-btn" aria-label="Actualizar" disabled={running.ids.includes(w.id)} onclick={() => again(w)}><RefreshCw size={17} class={running.ids.includes(w.id) ? "spin" : ""} /></button>
            <button class="icon-btn" aria-label="Quitar" onclick={() => drop(w)}><Trash2 size={17} /></button>
          </div>
        </div>
      {/each}
    </div>
  {/if}
</div>

{#if alertFor}
  <AlertSheet watch={alertFor} onclose={() => (alertFor = null)} />
{/if}

<style>
  .list {
    display: flex;
    flex-direction: column;
    gap: 10px;
  }
  .watch {
    overflow: hidden;
  }
  .head {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    padding: 12px 14px 0;
    text-align: left;
  }
  .name {
    font-weight: 700;
  }
  .desc {
    font-size: 12px;
    color: var(--text-2);
  }
  .price {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 10px 14px 12px;
  }
  .now {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .total {
    font-size: 20px;
    font-weight: 700;
  }
  .total.low {
    color: var(--cheap);
  }
  .meta {
    font-size: 12px;
    flex-wrap: wrap;
  }
  .spark {
    width: 96px;
    height: 32px;
    flex: none;
  }
  .spark polyline {
    fill: none;
    stroke: var(--accent);
    stroke-width: 2;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .alert {
    display: flex;
    align-items: center;
    gap: 10px;
    width: 100%;
    min-height: 46px;
    padding: 0 14px;
    border-top: 1px solid var(--line);
    color: var(--text-2);
    font-size: 13px;
    text-align: left;
  }
  .alert.set {
    color: var(--text);
  }
  .alert:active {
    background: var(--hover);
  }
  .acts {
    display: flex;
    align-items: center;
    gap: 4px;
    padding: 8px 8px 8px 14px;
    border-top: 1px solid var(--line);
  }
</style>
