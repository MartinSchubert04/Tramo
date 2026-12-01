// Actualizaciones del APK, como en Haze y GymTrack: al abrir busca en silencio el ultimo Release
// de GitHub (Updater.kt, window.TramoUpdater) y si hay una version nueva la baja sola; "Update"
// en Settings busca, sigue la descarga en un aviso e instala. En el navegador no hace nada.
import { isApp } from "./native";
import { busyToast, setToast, toast } from "./ui.svelte";

interface Release {
  version: string;
  url: string;
  sha256: string;
}

interface Bridge {
  check(): void;
  download(url: string, sha256: string): void;
  install(): boolean;
}

declare global {
  interface Window {
    TramoUpdater?: Bridge;
    __trUpdater?: (event: string, data: unknown) => void;
  }
}

type Status = "idle" | "checking" | "none" | "available" | "downloading" | "ready" | "error";

class Update {
  current = $state("");
  status = $state<Status>("idle");
  latest = $state<Release | null>(null);
  progress = $state(0);
  error = $state("");
}

export const update = new Update();

const bridge = () => (isApp() ? window.TramoUpdater : undefined);
export const canUpdate = () => !!bridge();

/** "1.10.0" > "1.9.3". */
export function newer(a: string, b: string): boolean {
  const pa = a.split(".").map(Number),
    pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
}

const readyText = (v: string) => `Tramo ${v} está lista · tocá Actualizar en Ajustes para instalarla`;

/** Aviso que sigue un "Update" pedido desde Settings (null: busqueda en silencio). */
let follow: number | null = null;
let followAt = 0;

/** "Checking…" se deja ver un momento antes de cambiar, si GitHub contesta enseguida. */
function settle(fn: () => void) {
  setTimeout(fn, Math.max(0, 900 - (Date.now() - followAt)));
}

function download() {
  const b = bridge();
  if (!b || !update.latest) return;
  update.status = "downloading";
  update.progress = 0;
  b.download(update.latest.url, update.latest.sha256);
}

/** Al abrir la app: engancha las respuestas y busca en silencio; si hay algo nuevo, lo baja. */
export async function initUpdater() {
  if (!bridge()) return;
  const { getVersion } = await import("@tauri-apps/api/app");
  update.current = await getVersion();
  window.__trUpdater = (event, data) => {
    const id = follow;
    if (event === "latest") {
      const r = data as Release | null;
      if (r?.version && newer(r.version, update.current)) {
        update.latest = r;
        download();
        if (id !== null) settle(() => busyToast(id, `Bajando Tramo ${r.version}… 0%`));
      } else {
        update.status = "none";
        if (id !== null) {
          follow = null;
          settle(() => setToast(id, `Ya tenés la última versión (${update.current})`, "ok"));
        }
      }
    } else if (event === "progress") {
      update.progress = Number(data);
      if (id !== null) busyToast(id, `Bajando Tramo ${update.latest?.version}… ${Math.round(update.progress * 100)}%`);
    } else if (event === "ready") {
      update.status = "ready";
      update.progress = 1;
      follow = null;
      const text = readyText(update.latest?.version ?? "");
      if (id !== null) setToast(id, text, "info", 6000);
      else toast(text, "info", 6000);
    } else if (event === "error") {
      update.status = "error";
      update.error = String(data);
      if (id !== null) {
        follow = null;
        settle(() => setToast(id, `No se pudo actualizar: ${update.error}`, "bad", 5000));
      }
    }
  };
  update.status = "checking";
  bridge()!.check();
}

/** "Update" de Settings: instala si ya esta bajada; si no, busca y muestra como va. */
export function checkUpdate() {
  const b = bridge();
  if (!b) return;
  if (update.status === "ready") return installUpdate();
  if (follow !== null) return;
  followAt = Date.now();
  if (update.status === "downloading") {
    follow = toast(`Bajando Tramo ${update.latest?.version}… ${Math.round(update.progress * 100)}%`, "info", 0, true);
    return;
  }
  follow = toast("Buscando actualizaciones…", "info", 0, true);
  update.status = "checking";
  b.check();
}

/** Instala; si falta el permiso de instalar apps, Android abre ese ajuste. */
export function installUpdate() {
  const b = bridge();
  if (!b) return;
  if (!b.install()) toast('Permití "Instalar apps desconocidas" para Tramo y tocá Actualizar de nuevo', "info", 5000);
}
