/// <reference types="vitest/config" />
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd())
  return {
    plugins: [react(), tailwindcss()],
    test: { environment: 'jsdom', globals: true, setupFiles: ['src/test/setup.ts'] },
    server: {
      // Port 3000 is the backend's WEB_BASE_URL: links in emails point here.
      port: 3000,
      host: true,
      // `npm run tunnel` shares the dev server through ngrok; Vite rejects unknown hosts.
      allowedHosts: ['.ngrok-free.app', '.ngrok-free.dev', '.ngrok.app'],
      // Same-origin /api in development, so the backend needs no CORS setup.
      proxy: { '/api': env.VITE_API_PROXY ?? 'http://localhost:8010' },
    },
  }
})
