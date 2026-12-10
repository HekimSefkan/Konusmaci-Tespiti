import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Ana paketi küçült: ortak kütüphaneler ayrı, uzun süre önbelleklenebilen parçalara bölünür.
        // Sonuç sayfası, teknik görünüm ve "Nasıl çalışır?" zaten React.lazy ile ayrı yüklenir.
        manualChunks(id) {
          if (!id.includes("node_modules")) return undefined;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
          if (/node_modules\/(react-router|react-router-dom)\//.test(id)) return "yonlendirme";
          if (/node_modules\/(motion|framer-motion|motion-dom|motion-utils)\//.test(id)) {
            return "hareket";
          }
          if (/node_modules\/@tanstack\/(react-query|query-core)\//.test(id)) return "sorgu";
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_API_URL || "http://127.0.0.1:7860",
        changeOrigin: true,
      },
    },
  },
});
