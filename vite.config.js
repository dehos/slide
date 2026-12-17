import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf-8'))

// SlideView dan exportPptx memakai canvasSlide.js (layout + slide Canvasing) saat mengimpor './layout'.
const canvasing = {
  name: 'slide-canvasing',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source.endsWith('/layout') && /(SlideView\.jsx|exportPptx\.js)$/.test(importer || '')) {
      return fileURLToPath(new URL('./src/lib/canvasSlide.js', import.meta.url))
    }
    return null
  },
}

// base mengikuti nama repo untuk GitHub Pages: dehos.github.io/slide/
export default defineConfig({
  base: '/slide/',
  plugins: [canvasing, react(), tailwindcss()],
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
})
