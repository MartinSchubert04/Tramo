// Tests de native.ts en el navegador: los pedidos van por el proxy de Vite y los errores de cada
// API salen con un mensaje que se entiende, en español.
import { afterEach, describe, expect, it, vi } from "vitest";
import { errorText, http } from "./native";

afterEach(() => vi.unstubAllGlobals());

describe("http", () => {
  it("pasa por el proxy y devuelve el JSON", async () => {
    const f = vi.fn(async () => new Response('{"ok":1}', { status: 200 }));
    vi.stubGlobal("fetch", f);
    expect(await http("fx", "/v1/latest")).toEqual({ ok: 1 });
    expect((f.mock.calls[0] as unknown[])[0]).toBe("/proxy/fx/v1/latest");
  });

  it("un rechazo lo dice en palabras", async () => {
    vi.stubGlobal("fetch", async () => new Response("Forbidden", { status: 403 }));
    await expect(http("almundo", "/x")).rejects.toThrow(/Almundo no dejó consultar \(error 403\)/);
  });

  it("otros errores traen el mensaje de la API", async () => {
    vi.stubGlobal("fetch", async () => new Response('{"errors":[{"message":"Slices invalid"}]}', { status: 422 }));
    await expect(http("jetsmart", "/x")).rejects.toThrow("JetSMART: Slices invalid");
    vi.stubGlobal("fetch", async () => {
      throw new TypeError("network down");
    });
    await expect(http("bcra", "/x")).rejects.toThrow("No se pudo conectar con BCRA: network down");
  });

  it("lee el error de cada forma", () => {
    expect(errorText({ error: { message: "unauthorized" } })).toBe("unauthorized");
    expect(errorText({ error: "bad" })).toBe("bad");
    expect(errorText({ message: "m" })).toBe("m");
    expect(errorText(null)).toBeNull();
  });
});
