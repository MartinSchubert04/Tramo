<script lang="ts">
  // Ajustes: las claves de cada fuente (con donde sacarlas y que da cada una), moneda, aeropuerto
  // de casa, nacionalidad, tema y actualizaciones. Las claves quedan solo en el celular.
  import { ExternalLink, Eye, EyeOff, Download } from "@lucide/svelte";
  import Picker from "../components/Picker.svelte";
  import { CURRENCIES } from "../lib/fx";
  import { nav } from "../lib/nav.svelte";
  import { openUrl } from "../lib/native";
  import { COUNTRIES, place } from "../lib/places";
  import { isDemo } from "../lib/search";
  import { app } from "../lib/store.svelte";
  import { applyTheme, THEMES } from "../lib/ui.svelte";
  import { canUpdate, checkUpdate, update } from "../lib/updater.svelte";
  import type { Keys } from "../lib/types";

  const SOURCES: { id: keyof Keys; name: string; gives: string; url: string; hint: string }[] = [
    {
      id: "travelpayouts",
      name: "Aviasales Data API",
      gives: "Calendar: the cheapest fares people found in the last days, for every day up to ~11 months ahead. Needed for ranges, flexible dates and Anywhere.",
      url: "https://www.travelpayouts.com/",
      hint: "Free: sign up, join the Aviasales program, copy the API token from your profile.",
    },
    {
      id: "duffel",
      name: "Duffel",
      gives: "Live fares straight from the airlines for exact dates, and Check live price on any result.",
      url: "https://app.duffel.com/join",
      hint: "Searching is free. Use a duffel_live_ token for real fares (duffel_test_ returns a test airline).",
    },
    {
      id: "liteapi",
      name: "LiteAPI",
      gives: "Hotel rates for Flight + stay and Stay searches.",
      url: "https://dashboard.liteapi.travel/register",
      hint: "Free account. sand_ keys return test hotels; ask for a prod_ key for real rates.",
    },
  ];

  let shown = $state<Record<string, boolean>>({});
  let picking = $state(false);
  const s = $derived(app.data.settings);
  const countries = Object.entries(COUNTRIES).sort((a, b) => a[1].localeCompare(b[1]));

  function setTheme(id: (typeof THEMES)[number]["id"]) {
    app.data.settings.theme = id;
    applyTheme(id);
  }
</script>

<header class="winbar">
  <span class="path"><span class="dim">tramo://</span>settings</span>
</header>

<div class="page">
  <h3 class="section">sources</h3>
  {#if isDemo(s)}
    <div class="notice warn">{s.demo ? "Demo data is on: every search uses made-up prices." : "No keys yet: searches use demo data. Add at least one key for real prices."}</div>
  {/if}
  {#each SOURCES as src (src.id)}
    <div class="source">
      <div class="row">
        <span class="grow k">{src.name}</span>
        <span class={s.keys[src.id] ? "ok" : "dim"}>{s.keys[src.id] ? "● set" : "○ not set"}</span>
      </div>
      <p class="muted">{src.gives}</p>
      <div class="row">
        <input
          class="input grow"
          type={shown[src.id] ? "text" : "password"}
          placeholder="API key"
          autocomplete="off"
          spellcheck="false"
          bind:value={app.data.settings.keys[src.id]}
        />
        <button class="icon-btn" aria-label={shown[src.id] ? "Hide key" : "Show key"} onclick={() => (shown[src.id] = !shown[src.id])}>
          {#if shown[src.id]}<EyeOff size={16} />{:else}<Eye size={16} />{/if}
        </button>
      </div>
      <p class="dim small">{src.hint} <button class="link" onclick={() => openUrl(src.url)}>Get a key <ExternalLink size={11} /></button></p>
    </div>
  {/each}
  <label class="row toggle">
    <span class="grow">Use demo data <span class="dim">(ignore the keys)</span></span>
    <input type="checkbox" bind:checked={app.data.settings.demo} />
  </label>

  <h3 class="section">preferences</h3>
  <div class="buf">
    <label class="line">
      <span class="ln">1</span>
      <span class="body"><span class="key">currency</span></span>
      <select class="select" bind:value={app.data.settings.currency}>
        {#each CURRENCIES as c (c)}<option value={c}>{c}</option>{/each}
      </select>
    </label>
    <button class="line" onclick={() => (picking = true)}>
      <span class="ln">2</span>
      <span class="body"><span class="key">home</span> <span class="n">{s.home}</span> <span class="dim">{place(s.home)?.city ?? ""}</span></span>
      <span></span>
    </button>
    <label class="line">
      <span class="ln">3</span>
      <span class="body"><span class="key">nationality</span> <span class="dim small">hotels price by it</span></span>
      <select class="select" bind:value={app.data.settings.nationality}>
        {#each countries as [code, name] (code)}<option value={code}>{name}</option>{/each}
      </select>
    </label>
  </div>
  <p class="dim small">Prices from different sources are converted with the European Central Bank's reference rates.</p>

  <h3 class="section">theme</h3>
  <div class="chips">
    {#each THEMES as t (t.id)}
      <button class="chip" class:on={s.theme === t.id} onclick={() => setTheme(t.id)}><span class="sw" style="background: {t.swatch}"></span>{t.label}</button>
    {/each}
  </div>

  <h3 class="section">app</h3>
  <div class="buf">
    <div class="line">
      <span class="ln">1</span>
      <span class="body"><span class="key">version</span> <span class="n">{update.current || "web"}</span></span>
      {#if canUpdate()}
        <button class="btn" onclick={checkUpdate}><Download size={15} /> {update.status === "ready" ? "Install update" : "Update"}</button>
      {:else}<span></span>{/if}
    </div>
    <button class="line" onclick={() => ((app.data.recent = []), nav.go("home"))}>
      <span class="ln">2</span>
      <span class="body"><span class="key">recent</span> <span class="dim">clear {app.data.recent.length} recent searches</span></span>
      <span></span>
    </button>
  </div>
  <p class="dim small about">
    Tramo doesn't sell anything: every result links to the airline's own site or to Google Flights and Google Hotels to book.
    Fares from the calendar are recent prices, not guaranteed; Check live price asks the airline.
  </p>
</div>

{#if picking}
  <Picker
    title="Home airport"
    recent={["BUE", "EZE", "AEP", "COR", "MDZ", "ROS"]}
    onpick={(c) => {
      app.data.settings.home = c;
      if (!app.data.draft.origin) app.data.draft.origin = c;
      nav.back();
    }}
    onclose={() => (picking = false)}
  />
{/if}

<style>
  .source {
    padding: 12px;
    margin-bottom: 10px;
    border: 1px solid var(--line);
    border-radius: var(--radius);
    background: var(--panel);
  }
  .source p {
    margin: 6px 0 10px;
    font-size: 12.5px;
  }
  .source p.small {
    margin: 8px 0 0;
  }
  .small {
    font-size: 11.5px;
  }
  .link {
    color: var(--syn-key);
    text-decoration: underline;
  }
  .toggle {
    min-height: 44px;
    padding: 0 2px;
  }
  .toggle input {
    width: 20px;
    height: 20px;
    accent-color: var(--accent);
  }
  .select {
    max-width: 170px;
    min-height: 36px;
    padding: 0 8px;
    border: 1px solid var(--line-strong);
    border-radius: var(--radius-sm);
    background: var(--bg);
  }
  .sw {
    display: inline-block;
    width: 10px;
    height: 10px;
    margin-right: 6px;
    border-radius: 2px;
  }
  .about {
    margin-top: 14px;
    line-height: 1.6;
  }
</style>
