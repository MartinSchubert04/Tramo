<script lang="ts">
  // La statusline de abajo, que tambien son las pestañas: la activa se pinta como el bloque de
  // modo de Neovim (en mayusculas, invertida). Al lado de cada una, cuantos hay.
  import { nav, type Tab } from "../lib/nav.svelte";
  import { app } from "../lib/store.svelte";
  import { progress } from "../lib/run.svelte";

  const TABS: { id: Tab; label: string }[] = [
    { id: "home", label: "search" },
    { id: "results", label: "results" },
    { id: "watch", label: "watch" },
    { id: "settings", label: "settings" },
  ];

  const count = (t: Tab) =>
    t === "results" ? (progress.busy ? "…" : app.last ? String(app.last.count) : "") : t === "watch" && app.data.watches.length ? String(app.data.watches.length) : "";
</script>

<nav class="statusline" aria-label="Sections">
  {#each TABS as t (t.id)}
    <button class:on={nav.tab === t.id} aria-current={nav.tab === t.id ? "page" : undefined} onclick={() => nav.go(t.id)}>
      {t.label}
      {#if count(t.id)}<span class="badge num">{count(t.id)}</span>{/if}
    </button>
  {/each}
</nav>
