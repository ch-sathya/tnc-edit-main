import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";
import { cpSync, mkdirSync } from "node:fs";
import { version as monacoVersion } from "monaco-editor/package.json";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
    {
      name: "reuse-local-monaco",
      enforce: "pre",
      generateBundle(_, bundle) {
        for (const chunk of Object.values(bundle)) {
          if (chunk.type === "chunk" && chunk.moduleIds.some(id => id.includes("/monaco-editor/esm/vs/editor/"))) {
            this.error("Monaco is already loaded from local assets. Check the y-monaco runtime bridge.");
          }
        }
      },
      resolveId(id, importer) {
        if (id === "monaco-editor/esm/vs/editor/editor.api.js" && importer?.includes("/y-monaco/")) {
          return path.resolve(import.meta.dirname, "src/lib/monacoRuntime.ts");
        }
      },
    },
    {
      name: "local-monaco",
      apply: "build",
      writeBundle({ dir }) {
        if (!dir) throw new Error("Missing editor output directory");
        const source = path.resolve(import.meta.dirname, "node_modules/monaco-editor");
        const dest = path.join(dir, "monaco", monacoVersion);
        mkdirSync(dest, { recursive: true });
        cpSync(path.join(source, "min/vs"), path.join(dest, "vs"), { recursive: true });
        for (const notice of ["LICENSE", "ThirdPartyNotices.txt"]) {
          cpSync(path.join(source, notice), path.join(dest, notice));
        }
      },
    },
    {
      name: "site-metadata",
      transformIndexHtml(html) {
        const site = loadEnv(mode, process.cwd()).VITE_SITE_URL;
        if (!site) return html;
        const origin = new URL(site).origin;
        return html.replaceAll('content="/social.png"', `content="${origin}/social.png"`)
          .replace("</head>", `<link rel="canonical" href="${origin}/"><meta property="og:url" content="${origin}/"></head>`);
      },
    },
  ],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
      react: path.resolve(import.meta.dirname, "node_modules/react"),
      "react-dom": path.resolve(import.meta.dirname, "node_modules/react-dom"),
      "react/jsx-runtime": path.resolve(import.meta.dirname, "node_modules/react/jsx-runtime.js"),
      "react/jsx-dev-runtime": path.resolve(import.meta.dirname, "node_modules/react/jsx-dev-runtime.js"),
    },
    dedupe: ["react", "react-dom"],
  },
  optimizeDeps: {
    include: ["dompurify"],
    exclude: ["y-monaco"],
  },
}));