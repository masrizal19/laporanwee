import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({mode}) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiUrlWedesain =
    env.VITE_API_URL_WEDESAIN ||
    env.API_URL_WEDESAIN ||
    process.env.VITE_API_URL_WEDESAIN ||
    process.env.API_URL_WEDESAIN ||
    'https://api-laporanwe.mkverse.my.id/api/wedesain';

  return {
    base: '/',
    define: {
      'process.env.API_URL_WEDESAIN': JSON.stringify(apiUrlWedesain),
      'process.env.VITE_API_URL_WEDESAIN': JSON.stringify(apiUrlWedesain),
    },
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom'],
    },
    server: {
      port: 3000,
      host: '0.0.0.0',
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify - file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      target: 'es2020',
      cssCodeSplit: true,
      chunkSizeWarningLimit: 650,
    },
  };
});
