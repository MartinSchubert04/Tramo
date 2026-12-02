<script lang="ts">
  // Las pestañas de abajo, con icono y nombre. Al lado del icono, cuantos resultados hay o cuantas
  // busquedas se vigilan, en un globito que no pasa de "999+" para no romper el boton.
  import { Eye, List, Search, Settings } from "@lucide/svelte";
  import { badge } from "../lib/format";
  import { nav, type Tab } from "../lib/nav.svelte";
  import { app } from "../lib/store.svelte";
  import { progress } from "../lib/run.svelte";

  const TABS = [
    { id: "home", label: "Buscar", icon: Search },
    { id: "results", label: "Resultados", icon: List },
    { id: "watch", label: "Vigiladas", icon: Eye },
    { id: "settings", label: "Ajustes", icon: Settings },
  ] as const;

  const count = (t: Tab) =>
    t === "results" ? (progress.busy ? "…" : app.last ? badge(app.last.count) : "") : t === "watch" && app.data.watches.length ? badge(app.data.watches.length) : "";
</script>

<nav class="tabbar" aria-label="Secciones">
  {#each TABS as t (t.id)}
    <button class:on={nav.tab === t.id} aria-current={nav.tab === t.id ? "page" : undefined} onclick={() => nav.go(t.id)}>
      <span class="ic">
        <t.icon size={20} />
        {#if count(t.id)}<span class="badge num">{count(t.id)}</span>{/if}
      </span>
      {t.label}
    </button>
  {/each}
</nav>
