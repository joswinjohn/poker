import { defineConfig } from "cf/config";

// No entrypoint: this Worker only serves the static app that Vite builds.
export default defineConfig({
  worker: {
    name: "poker-bank",
    compatibilityDate: "2026-11-10",
  },
});
