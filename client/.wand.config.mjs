import base from "./vite.config.ts";
export default { ...base, cacheDir: "/home/claude-agent/wizard-dev/viewcfg/cache-wand", server: { host: "127.0.0.1", hmr: false, proxy: { "/ws": { target: "ws://localhost:3037", ws: true }, "/auth": { target: "http://localhost:3037" }, "/api": { target: "http://localhost:3037" } } } };
