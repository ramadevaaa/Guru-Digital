import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { VitePWA } from 'vite-plugin-pwa'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      manifest: {
        name: 'Guru Digital — Safe Exam PWA',
        short_name: 'Exam Safe',
        description: 'Subdomain Ujian Anti-Curang PWA (ExamBro-Style)',
        theme_color: '#0f172a',
        background_color: '#0f172a',
        display: 'fullscreen',
        start_url: '/',
      },
    }),
  ],
  server: {
    port: 5174,
    proxy: {
      '/api': 'http://127.0.0.1:8000',
    },
  },
})
