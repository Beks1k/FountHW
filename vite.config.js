import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  // GitHub Pages serves the app from /FountHW/. Desktop and mobile builds pass
  // --base=./ so the same output also works from file://-style roots.
  base: '/FountHW/',
  server: {
    host: '192.168.0.110',
    allowedHosts: ['server.com'],
  },
  build: {
    chunkSizeWarningLimit: 800,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (
            id.includes('node_modules/firebase') ||
            id.includes('node_modules/@firebase')
          ) {
            return 'firebase'
          }
        },
      },
    },
  },
})
