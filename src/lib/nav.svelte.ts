// Navegacion con el boton Atras del celular (de GymTrack, sin paginas apiladas): cada hoja abierta
// y estar en una pestaña que no es la busqueda suman una entrada al historial del navegador, y
// Atras cierra lo de arriba (primero hojas, despues vuelve a la busqueda, despues sale).

export type Tab = "home" | "results" | "watch" | "settings";

class Nav {
  tab = $state<Tab>("home");
  private layers: { id: number; close: () => void }[] = [];
  private ignore = 0;
  private seq = 0;
  private queue: (() => void)[] = [];
  /** Hay una entrada en el historial por estar en una pestaña que no es la busqueda. */
  private tabEntry = false;

  /** Si hay un history.back() en camino, espera a que termine para no pisarlo. */
  private later(f: () => void) {
    if (this.ignore) this.queue.push(f);
    else f();
  }

  init() {
    history.replaceState({ root: true }, "");
    addEventListener("popstate", () => {
      if (this.ignore > 0) {
        this.ignore--;
        // history.back() es asincronico: lo que se quiso abrir mientras tanto va ahora.
        if (!this.ignore) for (const f of this.queue.splice(0)) f();
        return;
      }
      const layer = this.layers.pop();
      if (layer) return layer.close();
      if (this.tabEntry) {
        this.tabEntry = false;
        this.tab = "home";
      }
    });
  }

  go(tab: Tab) {
    // Fuera de la busqueda queda una entrada propia, asi Atras vuelve a ella antes de salir de
    // la app (como en las apps de Android).
    if (tab === "home" && this.tabEntry) {
      this.tabEntry = false;
      this.ignore++;
      history.back();
    }
    this.tab = tab;
    if (tab !== "home" && !this.tabEntry) {
      this.tabEntry = true;
      this.later(() => history.pushState({ tab }, ""));
    }
    scrollTo({ top: 0 });
  }

  back() {
    history.back();
  }

  /** Registra una hoja/dialogo abierto. Devuelve la funcion para soltarlo al cerrarse solo. */
  layer(close: () => void): () => void {
    const id = ++this.seq;
    this.layers.push({ id, close });
    this.later(() => history.pushState({ layer: id }, ""));
    return () => {
      const i = this.layers.findIndex((l) => l.id === id);
      if (i < 0) return; // ya lo cerro Atras
      this.layers.splice(i, 1);
      this.ignore++;
      history.back();
    };
  }
}

export const nav = new Nav();
