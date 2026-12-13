import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react-swc";
import path from "path";

// https://vitejs.dev/config/
export default defineConfig(({ mode }) => ({
  server: {
    host: "::",
    port: 8080,
  },
  plugins: [
    react(),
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
  },
}));