import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react()],
  // Rutas relativas: el build funciona servido desde cualquier carpeta.
  base: "./",
  server: { host: true },
  build: { chunkSizeWarningLimit: 1500 },
});
