import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const REACT_CORE_PACKAGES = new Set(['react', 'react-dom', 'scheduler']);
const ROUTER_PACKAGES = new Set(['react-router', 'react-router-dom']);
const HTTP_PACKAGES = new Set(['axios']);

/**
 * Extract the owning npm package name from a normalized module path, ignoring app/virtual files.
 */
function getNodeModulePackage(id) {
  const normalized = id.replace(/\\/g, '/');
  const match = normalized.match(/\/node_modules\/(?:.*\/node_modules\/)?(@[^/]+\/[^/]+|[^/]+)\//);
  return match ? match[1] : null;
}

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // Group only always-loaded core runtime vendors so React stays a single instance
        // while keeping Leaflet, Recharts, Zod, and route chunks strictly on-demand.
        manualChunks(id) {
          const pkg = getNodeModulePackage(id);
          if (!pkg) return undefined;
          if (REACT_CORE_PACKAGES.has(pkg)) return 'vendor-react';
          if (ROUTER_PACKAGES.has(pkg)) return 'vendor-router';
          if (HTTP_PACKAGES.has(pkg)) return 'vendor-http';
          return undefined;
        },
      },
    },
  },
  server: {
    host: true,
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
      },
    },
  },
});
