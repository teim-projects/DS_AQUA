import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],

  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes("node_modules")) return;
          if (
            id.includes("/react/") ||
            id.includes("\\react\\") ||
            id.includes("/react-dom/") ||
            id.includes("\\react-dom\\") ||
            id.includes("/react-router") ||
            id.includes("\\react-router") ||
            id.includes("/scheduler/") ||
            id.includes("\\scheduler\\")
          ) {
            return "react-vendor";
          }
          if (id.includes("@react-pdf") || id.includes("pdfkit") || id.includes("fontkit")) {
            return "pdf-vendor";
          }
          if (id.includes("xlsx")) {
            return "xlsx-vendor";
          }
          if (id.includes("apexcharts") || id.includes("chart.js") || id.includes("react-chartjs")) {
            return "charts-vendor";
          }
          if (id.includes("country-state-city")) {
            return "geo-vendor";
          }
          if (id.includes("lucide-react") || id.includes("react-icons") || id.includes("@fortawesome")) {
            return "icons-vendor";
          }
          if (
            id.includes("framer-motion") ||
            id.includes("sweetalert2") ||
            id.includes("react-select") ||
            id.includes("formik") ||
            id.includes("yup")
          ) {
            return "ui-vendor";
          }
        },
      },
    },
  },

  server: {
    host : true,
    port : 5173,

    watch:{
      usePolling:true,
    },

  },
})
