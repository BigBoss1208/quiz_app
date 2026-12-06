import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import path from 'node:path'

// Vite config — https://vitejs.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_')
  const define: Record<string, string> = {}
  // Existing Cloudflare build variables can still point to the retired Render service.
  // Correct only that known Production setting; keep local and QA API overrides.
  let retiredApi = false
  try { retiredApi = new URL(env.VITE_API_URL).hostname === 'quiz-app-10-kln9.onrender.com' } catch {}
  if (mode === 'production' && retiredApi) {
    define['import.meta.env.VITE_API_URL'] = JSON.stringify('https://quiz-manhnhom-api.onrender.com/api')
    console.warn('Replacing retired Render API build setting with the current Production API.')
  }
  return {
    define,
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, './src'),
      },
    },
    server: {
      port: 5173,
    },
  }
})
