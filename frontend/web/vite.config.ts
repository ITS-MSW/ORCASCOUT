import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwind from "@tailwindcss/vite";
import { tanstackRouter } from "@tanstack/router-plugin/vite";
import { redact } from "@tanstack/redact/vite";

export default defineConfig(({ mode }) => ({
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  server: {
    fs: {
      strict: true,
      allow: [
        "./",
        "../../node_modules",
        "../../backend/convex/_generated",
      ].map((path) => fileURLToPath(new URL(path, import.meta.url))),
      deny: [".env", ".env.*", "*.{crt,pem,key}", "**/.git/**"],
    },
  },
  plugins: [
    tanstackRouter({ target: "react", autoCodeSplitting: true }),
    tailwind(),
    react(),
    babel({ presets: [reactCompilerPreset()] }),
    mode === "redact" && redact(),
  ],
}));
