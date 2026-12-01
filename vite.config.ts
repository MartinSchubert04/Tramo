import { defineConfig, type ProxyOptions } from "vite";
import { svelte } from "@sveltejs/vite-plugin-svelte";

// En el navegador (npm run dev / preview) las APIs de viajes no aceptan pedidos por CORS: pasan
// por este proxy (/proxy/<api>/...). En el APK salen directo por plugin-http (src/lib/native.ts).
const APIS = {
  duffel: "https://api.duffel.com",
  travelpayouts: "https://api.travelpayouts.com",
  liteapi: "https://api.liteapi.travel",
  fx: "https://api.frankfurter.dev",
};

const proxy: Record<string, ProxyOptions> = Object.fromEntries(
  Object.entries(APIS).map(([name, target]) => [
    `/proxy/${name}`,
    { target, changeOrigin: true, rewrite: (p: string) => p.replace(`/proxy/${name}`, "") },
  ]),
);

export default defineConfig({
  base: "./",
  plugins: [svelte()],
  server: { port: 5173, host: true, proxy },
  preview: { proxy },
  // places.data.json (3000+ aeropuertos) va en el bundle: en el APK no se baja de la red.
  build: { target: "es2022", chunkSizeWarningLimit: 800 },
});
