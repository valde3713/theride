import { defineConfig } from "vite";

export default defineConfig({
  base: "/theride/",
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("/node_modules/@supabase/")) return "supabase";
          if (id.includes("/node_modules/three/")) return "three";
        },
      },
    },
  },
});
