<script lang="ts">
  // La statusline de abajo, que tambien son las pestañas: la activa se pinta como el bloque de
  // modo de Neovim (en mayusculas, invertida). Al lado de cada una, cuantos hay.
  import { nav, type Tab } from "../lib/nav.svelte";
  import { app } from "../lib/store.svelte";
  import { progress } from "../lib/run.svelte";

  const TABS: { id: Tab; label: string }[] = [
    { id: "home", label: "buscar" },
    { id: "results", label: "resultados" },
    { id: "watch", label: "vigiladas" },
    { id: "settings", label: "ajustes" },
  ];

  const count = (t: Tab) =>
    t === "results" ? (progress.busy ? "…" : app.last ? String(app.last.count) : "") : t === "watch" && app.data.watches.length ? String(app.data.watches.length) : "";
</script>

<nav class="statusline" aria-label="Secciones">
  {#each TABS as t (t.id)}
    <button class:on={nav.tab === t.id} aria-current={nav.tab === t.id ? "page" : undefined} onclick={() => nav.go(t.id)}>
      {t.label}
      {#if count(t.id)}<span class="badge num">{count(t.id)}</span>{/if}
    </button>
  {/each}
</nav>
