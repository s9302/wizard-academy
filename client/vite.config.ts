import { defineConfig } from "vite";

export default defineConfig({
  build: {
    outDir: "dist",
    target: "es2022",
    // The two big libraries are files of their own, so an update to the game
    // doesn't make everyone download them again (a file's name changes only
    // when its contents do). Rapier is the largest: its WebAssembly is
    // embedded in the JS by the "-compat" package.
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: "physics", test: /node_modules[\\/]@dimforge/ },
            { name: "three", test: /node_modules[\\/]three[\\/]/ },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 6000,
  },
  server: {
    host: true,
    // In development (npm run dev:client), forward /ws, /api and the PIN gate to the
    // game server. Enter the PIN once at http://localhost:5173/auth/check.
    proxy: {
      "/ws": { target: "ws://localhost:3000", ws: true },
      "/auth": { target: "http://localhost:3000" },
      "/api": { target: "http://localhost:3000" },
    },
  },
});
