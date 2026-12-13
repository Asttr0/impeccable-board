import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Pages are Jakarta Faces views served by WildFly (backend/src/main/webapp).
// Vite only builds the canvas island and the shared fonts, with stable names
// that the Faces templates link to: assets/room.js, assets/room.css, assets/fonts.css,
// and assets/plasma.js + assets/plasma.css for the invite page's animated background.
export default defineConfig({
  plugins: [react()],
  // Printed in the browser console, so you can tell which canvas build a deployment serves.
  define: { __BUILD_TIME__: JSON.stringify(new Date().toISOString()) },
  build: {
    sourcemap: true,
    manifest: true,
    rollupOptions: {
      input: { room: "src/room.tsx", fonts: "src/fonts.ts", plasma: "src/plasma.ts" },
      output: {
        entryFileNames: "assets/[name].js",
        chunkFileNames: "assets/[name]-[hash].js",
        assetFileNames: (asset) => (asset.names?.[0] ?? asset.name ?? "").endsWith(".css") ? "assets/[name].css" : "assets/[name]-[hash][extname]"
      }
    }
  }
});
