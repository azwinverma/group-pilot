import { defineConfig } from "vite";
import tailwindcss from "@tailwindcss/vite";

export default defineConfig({
  plugins: [tailwindcss()],
  optimizeDeps: {
    entries: ["index.html", "sandbox.html"],
  },
  build: {
    rollupOptions: {
      input: { app: "index.html", sandbox: "sandbox.html" },
      onwarn(warning, warn) {
        if (!(
          warning.code === "MODULE_LEVEL_DIRECTIVE" &&
          warning.id?.includes("node_modules")
        ))
          warn(warning);
      },
    },
  },
});
