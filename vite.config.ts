import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { nodePolyfills } from "vite-plugin-node-polyfills";

// GitHub project Pages serves this repo at /hunch-prediction-markets/.
// Local dev and a normal production build stay at /.
const base = process.env.GITHUB_PAGES === "true" ? "/hunch-prediction-markets/" : "/";

export default defineConfig({
  base,
  plugins: [
    react(),
    tailwindcss(),
    nodePolyfills({
      globals: { Buffer: true, global: true, process: true },
      include: ["buffer", "crypto", "stream", "util", "process"],
    }),
  ],
  build: {
    target: "es2022",
    chunkSizeWarningLimit: 2500,
  },
  server: { host: "0.0.0.0", port: 5173 },
  preview: { host: "0.0.0.0", port: 4173 },
});
