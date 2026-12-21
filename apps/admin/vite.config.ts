import { defineConfig } from "vite";

export default defineConfig({
  server: {
    proxy: {
      "/api": {
        target: process.env.TRAVELVERSE_API_ORIGIN ?? "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
});
