import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

const projectRoot = import.meta.dirname

export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    // Lets us write `import { Button } from '@/components/ui/Button'`
    alias: { '@': path.resolve(projectRoot, './src') },
  },
  server: {
    // 5180 rather than Vite's default 5173, so this project can run at the
    // same time as other local projects without a port clash.
    port: 5180,
    strictPort: true,
    // Bind to IPv4 explicitly. On Windows, Vite's default binds to IPv6 only,
    // which some browsers fail to reach when you type "localhost".
    host: '127.0.0.1',
    // Calls to /api/* are forwarded to the Express server (added in Phase 3),
    // so the browser never needs to know the backend's address.
    proxy: {
      '/api': {
        target: 'http://localhost:4000',
        changeOrigin: true,
      },
    },
  },
})
