import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  base: './',
  worker: { format: 'es' },
  optimizeDeps: { include: ['papaparse', 'fflate', 'fast-xml-parser'] },
  plugins: [react(), tailwindcss()],
})
