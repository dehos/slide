// Membuat video dan poster animasi chat untuk export PPTX (slide Masukan Sales).
// PowerPoint tidak bisa memutar iframe/HTML, jadi animasi public/masukan-sales.html direkam jadi
// public/masukan-sales.mp4 (video) dan public/masukan-sales.png (poster = tampilan akhir chat).
// Hasilnya berisi foto sales di avatar, dan harus dibuat ulang setiap isi masukan-sales.html atau foto sales berubah.
//
// Pakai (butuh Playwright + Chromium dan ffmpeg):
//   node tools/buat-video-chat.mjs deck.json
// deck.json = isi kolom data baris 'utama' tabel lp_deck (JSON deck). Perekaman berjalan real-time, sekitar 2 menit.
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(process.env.PLAYWRIGHT_PATH || import.meta.url)
const { chromium } = require('playwright')
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const page = 'file://' + path.join(root, 'public', 'masukan-sales.html')
const deck = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'))

// Kunci orang di masukan-sales.html -> nama sales di deck (sama dengan FEEDBACK_PEOPLE di src/lib/canvasSlide.js).
const PEOPLE = {
  indah: 'Indah', ralih: 'Ralih', yoga: 'Yoga', mia: 'Mia', rohman: 'Mas R',
  waidah: 'Waida', yeni: 'Yeni', april: 'April', ardi: 'Ardiansyah', tita: 'Tita', tyas: 'Tyas', barkah: 'Barkah',
}
const foto = {}
for (const [k, n] of Object.entries(PEOPLE)) {
  const s = (deck.sales || []).find((x) => String(x.name || '').trim().toLowerCase() === n.toLowerCase())
  const src = s && deck.photos?.[s.id]
  if (typeof src === 'string' && src.startsWith('data:image/')) foto[k] = src
}
console.log('foto terpasang:', Object.keys(foto).join(', '))

const launch = () => chromium.launch().catch(() => chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] }))
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'chat-'))
const b = await launch()
const watch = () => { window.__selesai = false; addEventListener('message', (e) => { if (e.data && e.data.selesai === true) window.__selesai = true }) }

// 1) Rekam real-time pada 430 x 760 px (ukuran asli halaman).
{
  const ctx = await b.newContext({ viewport: { width: 430, height: 760 }, recordVideo: { dir: tmp, size: { width: 430, height: 760 } } })
  await ctx.addInitScript(watch)
  const p = await ctx.newPage()
  const t0 = Date.now()
  await p.goto(page)
  await p.evaluate((f) => window.postMessage({ foto: f }, '*'), foto)
  await p.waitForFunction(() => window.__selesai === true, null, { timeout: 240000, polling: 500 })
  await p.waitForTimeout(3000)
  console.log('rekaman selesai, ' + Math.round((Date.now() - t0) / 1000) + ' detik')
  await ctx.close()
}
const webm = fs.readdirSync(tmp).find((f) => f.endsWith('.webm'))
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '0.8', '-i', path.join(tmp, webm), '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '22',
  '-pix_fmt', 'yuv420p', '-movflags', '+faststart', path.join(root, 'public', 'masukan-sales.mp4')])

// 2) Poster: tampilan akhir chat pada resolusi 2x, dengan waktu dipercepat agar tidak menunggu lagi.
{
  const ctx = await b.newContext({ viewport: { width: 430, height: 760 }, deviceScaleFactor: 2 })
  await ctx.addInitScript(() => { const st = window.setTimeout; window.setTimeout = (f, ms, ...a) => st(f, (ms || 0) / 25, ...a) })
  await ctx.addInitScript(watch)
  const p = await ctx.newPage()
  await p.goto(page)
  await p.evaluate((f) => window.postMessage({ foto: f }, '*'), foto)
  await p.waitForFunction(() => window.__selesai === true, null, { timeout: 60000, polling: 200 })
  await p.waitForTimeout(1500)
  await p.screenshot({ path: path.join(root, 'public', 'masukan-sales.png') })
  await ctx.close()
}
await b.close()
fs.rmSync(tmp, { recursive: true, force: true })
for (const f of ['masukan-sales.mp4', 'masukan-sales.png']) console.log(f, fs.statSync(path.join(root, 'public', f)).size, 'byte')
