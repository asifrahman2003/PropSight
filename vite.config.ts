/**
 * File: vite.config.ts
 * Author: Asifur Rahman
 * Purpose: Vite build configuration: React and Tailwind plugins, and the /api proxy to Flask in development.
 */

import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:5050',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
})
