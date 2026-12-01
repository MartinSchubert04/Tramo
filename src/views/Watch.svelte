<script lang="ts">
  // Busquedas vigiladas: el precio mas barato de cada vez que se corrieron, con la tendencia como
  // una sparkline de bloques y cuanto cambio desde la anterior. Se refrescan solas al abrir la app
  // (cada 12 horas) o a mano.
  import { RefreshCw, Trash2, Search } from "@lucide/svelte";
  import { ago, money } from "../lib/format";
  import { command, title } from "../lib/query";
  import { run } from "../lib/run.svelte";
  import { app } from "../lib/store.svelte";
  import { ask, toast } from "../lib/ui.svelte";
  import { delta, lastPrice, refresh, removeWatch, running } from "../lib/watch.svelte";
  import type { Watch } from "../lib/types";

  const BLOCKS = "▁▂▃▄▅▆▇█";
  function spark(w: Watch): string {
    const v = w.history.map((h) => h.total);
    if (v.length < 2) return "";
    const lo = Math.min(...v);
    const hi = Math.max(...v);
    return v.map((x) => BLOCKS[hi === lo ? 3 : Math.round(((x - lo) / (hi - lo)) * 7)]).join("");
  }

  async function again(w: Watch) {
    const total = await refresh(w).catch((e) => {
      toast(`Couldn't refresh: ${(e as Error).message}`, "bad");
      return undefined;
    });
    if (total === null) toast("Nothing found this time", "info");
  }

  async function drop(w: Watch) {
    if (await ask({ title: "Stop watching?", body: title(w.query), confirm: "Remove", danger: true })) removeWatch(w.id);
  }

  async function refreshAll() {
    for (const w of app.data.watches) await again(w);
  }

  function open(w: Watch) {
    app.data.draft = structuredClone($state.snapshot(w.query));
    run(w.query);
  }
</script>

<header class="winbar">
  <span class="path"><span class="dim">tramo://</span>watch</span>
  {#if app.data.watches.length}
    <button class="icon-btn" aria-label="Refresh all" disabled={running.ids.length > 0} onclick={refreshAll}><RefreshCw size={17} class={running.ids.length ? "spin" : ""} /></button>
  {/if}
</header>

<div class="page">
  {#if !app.data.watches.length}
    <div class="empty">
      {#each Array(6) as _, i (i)}<span class="tilde">~</span>{/each}
      <p>Nothing watched yet.</p>
      <p class="dim">Run a search and tap the eye in Results: Tramo re-checks it every time you open the app (twice a day at most) and shows if it got cheaper.</p>
    </div>
  {:else}
    <div class="buf">
      {#each app.data.watches as w, i (w.id)}
        {@const p = lastPrice(w)}
        {@const d = delta(w)}
        <div class="line watch">
          <span class="ln">{i + 1}</span>
          <button class="body tap" onclick={() => open(w)}>
            <span class="val">{title(w.query)}</span>
            <span class="sub">{command(w.query)}</span>
            <span class="sub">
              {#if p}<span class="num">{money(p.total, p.currency)}</span>{#if d}<span class={d < 0 ? "ok" : "bad"}> {d < 0 ? "▼" : "▲"} {money(Math.abs(d), p.currency)}</span>{/if} · {ago(p.at)}{:else}no price yet{/if}
              <span class="n spark">{spark(w)}</span>
            </span>
          </button>
          <span class="acts">
            <button class="icon-btn" aria-label="Open results" onclick={() => open(w)}><Search size={16} /></button>
            <button class="icon-btn" aria-label="Refresh" disabled={running.ids.includes(w.id)} onclick={() => again(w)}><RefreshCw size={16} class={running.ids.includes(w.id) ? "spin" : ""} /></button>
            <button class="icon-btn" aria-label="Remove" onclick={() => drop(w)}><Trash2 size={16} /></button>
          </span>
        </div>
      {/each}
    </div>
  {/if}
</div>

<style>
  .watch {
    align-items: start;
  }
  .tap {
    text-align: left;
    min-width: 0;
  }
  .tap > span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .tap .sub {
    color: var(--text-2);
    font-size: 12px;
  }
  .spark {
    margin-left: 6px;
    letter-spacing: 1px;
  }
  .acts {
    display: flex;
    flex-direction: column;
  }
  .empty p {
    margin: 12px 0;
  }
</style>
