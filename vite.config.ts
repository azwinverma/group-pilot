import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss()],
  optimizeDeps: {
    entries: ["index.html"],
  },
  build: {
    rollupOptions: {
      onwarn(warning, warn) {
        if (!(
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.id?.includes("node_modules")
        ))
          warn(warning);
      },
      output: {
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          charts: ["recharts"],
          motion: ["motion/react"],
          storage: ["dexie", "dexie-react-hooks"],
          forms: ["zod", "react-hook-form"],
        },
      },
    },
  },
});
