<script lang="ts">
  // La app: una pantalla por pestaña, la statusline abajo, avisos y confirmaciones.
  import StatusLine from "./components/StatusLine.svelte";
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

<StatusLine />
<Toasts />
{#if confirmState.open}<Confirm />{/if}
