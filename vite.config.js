import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base mengikuti nama repo untuk GitHub Pages: dehos.github.io/slide/
export default defineConfig({
  base: '/slide/',
  plugins: [react(), tailwindcss()],
})
