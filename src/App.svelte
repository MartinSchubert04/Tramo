<script lang="ts">
  // La app: una pantalla por pestaña, las pestañas abajo, avisos y confirmaciones.
  import TabBar from "./components/TabBar.svelte";
  import Toasts from "./components/Toasts.svelte";
  import Confirm from "./components/Confirm.svelte";
  import Search from "./views/Search.svelte";
  import Results from "./views/Results.svelte";
  import Watch from "./views/Watch.svelte";
  import Settings from "./views/Settings.svelte";
  import { nav } from "./lib/nav.svelte";
  import { confirmState } from "./lib/ui.svelte";
</script>

{#if nav.tab === "home"}
  <Search />
{:else if nav.tab === "results"}
  <Results />
{:else if nav.tab === "watch"}
  <Watch />
{:else}
  <Settings />
{/if}

<TabBar />
<Toasts />
{#if confirmState.open}<Confirm />{/if}
