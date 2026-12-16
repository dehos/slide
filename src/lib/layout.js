import { cell, monthLabel, monthsInRange, noTargetBrands, overall, rupiah, summarize, toNum } from './deckModel'

// Satu-satunya sumber tata letak slide. Satuan: inci pada kanvas 13,333 x 7,5.
// Renderer web (SlideView) dan export PPTX (exportPptx) sama-sama membaca daftar elemen ini.
//
// TEMA: Glassmorphism. Latar abu muda, kartu kaca putih tembus pandang, bola hijau bergradasi
// terpotong di tepi slide, judul dua warna (gelap + hijau), angka statistik hijau besar,
// tombol panah bulat, logo kecil kiri atas, nomor halaman kanan bawah.
//
// Jenis elemen:
//   rect : fill, alpha (0-1), line, lineAlpha, radius (inci), shadow, blur (blur latar, hanya web)
//   text : text atau runs[{text,color,bold,br}], size (pt), color, bold, align, valign ('top'|'middle')
//   orb  : bola hijau bergradasi (w = h)
//   photo: gambar (data URL PNG/JPEG) dengan rasio asli; digambar sebelum kartu kaca agar bisa tertutup kartu.
//          Dipakai untuk foto sales dan untuk grafik donat persentase (ring), yang digambar sebagai PNG.
export const W = 13.333
export const H = 7.5
export const FONT = 'Arial'

export const C = {
  bg: 'EEEEEE',
  ink: '2B302D',
  muted: '6E7570',
  green: '18B56E',
  deep: '0B7A52',
  track: 'D9E0DB',
  warn: 'E8A33D',
  bad: 'D9534F',
}

// BIRU = brand yang tidak punya target (persen tidak bisa dihitung). Jangan dipakai untuk hal lain.
export const BLUE = '2F80ED'

// Warna batang brand di grafik omzet (urutan sama dengan urutan brand di slide, maksimal 3 per slide).
// Sengaja tanpa warna biru, karena biru khusus untuk brand tanpa target.
const BRAND_COLORS = ['0B7A52', '18B56E', '8FE0B4', 'E8A33D', 'B6C94A']

// Gradasi bola: dipakai CSS (web) dan canvas (PNG untuk PPTX) supaya tampilannya sama.
export const ORB = {
  stops: [
    [0, 'CDF79A'],
    [0.42, '22C070'],
    [1, '0A7A52'],
  ],
  cx: 0.35,
  cy: 0.3,
  r: 0.7,
}

const rect = (id, x, y, w, h, o = {}) => ({ type: 'rect', id, x, y, w, h, ...o })
const text = (id, x, y, w, h, t, o = {}) => ({ type: 'text', id, x, y, w, h, text: t, ...o })
const runsText = (id, x, y, w, h, runs, o = {}) => ({
  type: 'text',
  id,
  x,
  y,
  w,
  h,
  runs,
  text: runs.map((r) => r.text).join(''),
  ...o,
})
const orb = (id, x, y, d) => ({ type: 'orb', id, x, y, w: d, h: d })
const photo = (id, x, y, w, h, src) => ({ type: 'photo', id, x, y, w, h, src })

// Grafik donat persentase: cincin abu (jalur) + busur berwarna sepanjang pct (0-1), mulai dari atas searah jarum jam.
// Digambar sebagai PNG lewat canvas lalu dipakai sebagai elemen `photo`, sehingga web dan PPTX menampilkan hal yang sama
// tanpa perubahan di renderer. Hasil disimpan per (persen dibulatkan, warna) agar tidak digambar ulang tiap render.
const ringCache = new Map()
function ringSrc(pct, color) {
  const p = Math.round(Math.max(0, Math.min(1, pct || 0)) * 100)
  const key = `${p}|${color}`
  let src = ringCache.get(key)
  if (!src) {
    const s = 192
    const cv = document.createElement('canvas')
    cv.width = s
    cv.height = s
    const g = cv.getContext('2d')
    const lw = s * 0.17
    const r = (s - lw) / 2
    g.lineWidth = lw
    g.lineCap = 'round'
    g.strokeStyle = `#${C.track}`
    g.beginPath()
    g.arc(s / 2, s / 2, r, 0, Math.PI * 2)
    g.stroke()
    if (p > 0) {
      g.strokeStyle = `#${color}`
      g.beginPath()
      g.arc(s / 2, s / 2, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (p / 100))
      g.stroke()
    }
    src = cv.toDataURL('image/png')
    ringCache.set(key, src)
  }
  return src
}
const ring = (id, x, y, d, pct, color) => photo(id, x, y, d, d, ringSrc(pct, color))

const glass = (id, x, y, w, h, radius = 0.25, o = {}) =>
  rect(id, x, y, w, h, { fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius, shadow: true, blur: true, ...o })

const arrowBtn = (id, x, y, d = 0.38) => [
  rect(`${id}-c`, x, y, d, d, { fill: 'FFFFFF', alpha: 0.95, radius: d / 2, shadow: true }),
  text(`${id}-a`, x, y, d, d, '→', { size: 12, bold: true, color: C.green, align: 'center', valign: 'middle' }),
]

function pctTone(p) {
  if (p < 0.5) return C.bad
  if (p < 0.8) return C.warn
  return C.green
}

function rangeLabel(range) {
  const ms = monthsInRange(range?.from, range?.to)
  if (!ms.length) return ''
  return ms.length === 1 ? monthLabel(ms[0]) : `${monthLabel(ms[0])} – ${monthLabel(ms[ms.length - 1])}`
}

// Angka ringkas untuk grafik: 245 jt, 1,25 M (miliar), 800 rb.
function dec(n, d) {
  let s = n.toFixed(d)
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '')
  return s.replace('.', ',')
}
export function compact(n) {
  if (n == null) return '—'
  const a = Math.abs(n)
  if (a >= 1e9) return `${dec(n / 1e9, a >= 1e10 ? 1 : 2)} M`
  if (a >= 1e6) return `${dec(n / 1e6, a >= 1e8 ? 0 : 1)} jt`
  if (a >= 1e3) return `${dec(n / 1e3, 0)} rb`
  return String(Math.round(n))
}

// Skala sumbu Y: maksimum dibulatkan ke langkah "bagus" (1, 2, 2,5, 5 x 10^k), sekitar 4 garis bantu.
function niceScale(maxV) {
  if (!(maxV > 0)) return { max: 1, step: 0.25 }
  const raw = maxV / 4
  const p = 10 ** Math.floor(Math.log10(raw))
  const f = raw / p
  const step = (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p
  return { max: Math.ceil(maxV / step - 1e-9) * step, step }
}

// Rasio lebar/tinggi gambar dari header PNG (24 byte pertama), supaya foto tidak gepeng. Cadangan 0,75.
function imageAspect(src) {
  try {
    const i = src.indexOf(',')
    const bin = atob(src.slice(i + 1, i + 33))
    if (bin.charCodeAt(1) === 0x50 && bin.charCodeAt(2) === 0x4e && bin.charCodeAt(3) === 0x47) {
      const rd = (o) =>
        ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0
      const w = rd(16)
      const h = rd(20)
      if (w > 0 && h > 0) return w / h
    }
  } catch {
    /* pakai cadangan */
  }
  return 0.75
}

// Judul dua warna: semua kata kecuali yang terakhir gelap, kata terakhir hijau.
function twoTone(t, br = false) {
  const words = String(t || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  if (words.length === 1) return [{ text: words[0], color: C.green, bold: true }]
  const head = words.slice(0, -1).join(' ')
  const last = words[words.length - 1]
  return br
    ? [
        { text: head, color: C.ink, bold: true, br: true },
        { text: last, color: C.green, bold: true },
      ]
    : [
        { text: `${head} `, color: C.ink, bold: true },
        { text: last, color: C.green, bold: true },
      ]
}

// Posisi bola hijau (x, y, diameter) berganti per slide agar tidak monoton; selalu di tepi, jauh dari judul.
const ORB_SETS = [
  [[-0.9, 5.4, 2.6], [12.3, -0.6, 1.5], [11.2, 6.6, 0.55]],
  [[11.2, 5.0, 3.0], [-0.5, 6.5, 0.9], [12.0, 0.2, 0.5]],
  [[-1.0, 4.6, 2.2], [11.6, -1.0, 2.0], [7.0, 6.9, 0.5]],
  [[10.5, 5.6, 2.4], [12.6, 1.2, 0.7], [-0.6, 5.9, 1.3]],
]

function backdrop(slide) {
  const set = ORB_SETS[(slide.no || 0) % ORB_SETS.length]
  return set.map(([x, y, d], i) => orb(`orb-${i}`, x, y, d))
}

// Logo kecil kiri atas + nomor halaman dalam lingkaran putih kanan bawah.
function chrome(slide) {
  const els = [
    runsText(
      '!!logo',
      0.8,
      0.3,
      3,
      0.25,
      [
        { text: 'Dhouse', color: C.ink, bold: true },
        { text: ' Presentasi', color: C.green, bold: true },
      ],
      { size: 9 },
    ),
  ]
  if (slide.no) {
    els.push(rect('!!no-c', 12.45, 6.9, 0.4, 0.4, { fill: 'FFFFFF', alpha: 0.9, radius: 0.2, shadow: true }))
    els.push(text('!!no', 12.45, 6.9, 0.4, 0.4, String(slide.no), { size: 9, bold: true, color: C.green, align: 'center', valign: 'middle' }))
  }
  return els
}

function notePill(s) {
  if (!s.note) return []
  return [
    glass('note-c', 0.8, 6.35, 11.4, 0.62, 0.31),
    text('note', 1.1, 6.35, 10.8, 0.62, `Catatan dari ${s.name}: “${s.note}”`, { size: 11, color: C.muted, valign: 'middle' }),
  ]
}

// Kolom kanan slide sales dan Kesimpulan: foto sales di atas kartu `target-c`.
// Foto digambar sebelum kartu (kartu dipush pemanggil setelah ini), 30% tinggi foto berada di bawah tepi atas kartu
// sehingga badan tampak tenggelam di balik kaca tembus pandang. Isi kartu mulai di bawah foto (contentY).
// Tanpa foto, kartu setinggi grafik dan isi (setinggi contentH) di tengah.
function photoColumn(els, deck, s, contentH) {
  const colX = 9.65
  const colW = W - 0.5 - colX
  const src = deck.photos?.[s.id]
  if (!(typeof src === 'string' && src.startsWith('data:image/'))) {
    return { colX, colW, cardY: 1.75, cardH: 4.45, contentY: 1.75 + (4.45 - contentH) / 2 }
  }
  const ar = imageAspect(src)
  let ph = 3.3
  let pw = ph * ar
  if (pw > colW - 0.3) {
    pw = colW - 0.3
    ph = pw / ar
  }
  const cardY = 3.15
  const py = cardY - 0.7 * ph
  els.push(photo('photo', colX + (colW - pw) / 2, py, pw, ph, src))
  return { colX, colW, cardY, cardH: 3.05, contentY: py + ph + 0.12 }
}

// Barisan foto SEMUA sales di tepi bawah slide penutup (termasuk sales yang diblokir atau berstatus admin).
// Foto berdempetan tanpa jarak, rata bawah slide, urutan mengikuti urutan sales. Semua foto setinggi sama
// (lebar mengikuti rasio asli) sehingga barisan selebar slide dengan margin 0,3 inci; bila sales sedikit,
// tinggi dibatasi 3,2 inci dan barisan diletakkan di tengah.
function salesPhotoRow(deck) {
  const list = []
  for (const s of deck.sales || []) {
    const src = deck.photos?.[s.id]
    if (typeof src === 'string' && src.startsWith('data:image/')) list.push({ id: s.id, src, ar: imageAspect(src) })
  }
  if (!list.length) return []
  const margin = 0.3
  const sumAr = list.reduce((a, p) => a + p.ar, 0)
  const h = Math.min((W - margin * 2) / sumAr, 3.2)
  let x = (W - sumAr * h) / 2
  return list.map((p) => {
    const el = photo(`sp-${p.id}`, x, H - h, p.ar * h, h, p.src)
    x += p.ar * h
    return el
  })
}

function cover(slide, deck) {
  const c = deck.cover || {}
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = overall(deck, months)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 1.1, 1.9, 6.9, 2.3, twoTone(c.title, true), { size: 46 }))
  els.push(text('!!sub', 1.1, 4.4, 6.2, 0.9, c.sub || '', { size: 14, color: C.muted }))
  els.push(glass('range-c', 1.1, 5.45, 3.7, 0.62, 0.31))
  els.push(text('range', 1.4, 5.45, 2.8, 0.62, rangeLabel(deck.range), { size: 14, bold: true, color: C.ink, valign: 'middle' }))
  els.push(...arrowBtn('range-btn', 4.3, 5.57, 0.38))
  els.push(text('audience', 1.1, 6.8, 6, 0.3, c.audience || '', { size: 10, color: C.muted }))

  els.push(glass('stat-c', 8.3, 1.9, 4.2, 3.7, 0.3))
  els.push(text('stat-l', 8.6, 2.2, 3.6, 0.3, 'Total omzet semua sales', { size: 12, color: C.muted }))
  els.push(text('stat-v', 8.6, 2.65, 3.6, 0.6, st.total == null ? '—' : rupiah(st.total), { size: 24, bold: true, color: C.green }))
  els.push(text('stat-t', 8.6, 3.3, 3.6, 0.3, st.total == null ? 'Belum ada omzet yang terisi' : st.target ? `dari target ${rupiah(st.target)}` : 'tanpa target', { size: 11, color: C.muted }))
  // Capaian sebagai donat. Biru bila omzet ada tetapi tidak ada target sama sekali.
  const hasP = st.pct != null
  const blue = !hasP && st.total != null
  if (st.total != null) {
    els.push(ring('stat-ring', 8.6, 3.85, 1.3, hasP ? Math.min(st.pct, 1) : 1, hasP ? pctTone(st.pct) : BLUE))
  }
  els.push(text('stat-p', 8.6, 3.85, 1.3, 1.3, hasP ? `${Math.round(st.pct * 100)}%` : blue ? compact(st.total) : '', { size: hasP ? 20 : 13, bold: true, color: hasP ? pctTone(st.pct) : BLUE, align: 'center', valign: 'middle' }))
  els.push(text('stat-pl', 10.1, 4.2, 2.2, 0.6, hasP ? 'capaian terhadap target' : blue ? 'tanpa target' : '', { size: 11, bold: blue, color: blue ? BLUE : C.muted, valign: 'middle' }))
  return { bg: C.bg, elements: els }
}

// Slide penutup. Bila ada foto sales, barisan foto berdempetan memenuhi tepi bawah slide dan judul serta teks
// penutup naik supaya tidak tertabrak foto. Nomor halaman digambar setelah foto sehingga tetap terlihat.
function closing(slide, deck) {
  const c = deck.closing || {}
  const row = salesPhotoRow(deck)
  const up = row.length > 0
  const els = [...backdrop(slide), ...row, ...chrome(slide)]
  els.push(runsText('!!title', 1.6, up ? 1.3 : 2.4, 10.5, 1.4, twoTone(c.title), { size: 58 }))
  els.push(...arrowBtn('cap-btn', 1.6, up ? 2.9 : 4.2, 0.42))
  els.push(text('sub', 2.25, up ? 2.99 : 4.2, 9, up ? 1.5 : 1.8, c.sub || '', { size: 14, color: C.muted, valign: up ? 'top' : 'middle' }))
  return { bg: C.bg, elements: els }
}

// Slide sales (maksimal 3 brand). Semua angka PER BULAN, tanpa akumulasi antar bulan.
// Sorotan utama: grafik omzet per bulan (kartu besar di kiri). Tiap bulan satu kelompok batang, satu batang per brand
// (warna sesuai legenda), garis hitam = target, persen capaian di atas batang, nama bulan di bawah sumbu, lalu satu baris
// per brand berisi omzet / target. Brand TANPA TARGET digambar BIRU. Kolom kanan: foto di atas kartu capaian
// (donat persentase bulan terakhir yang terisi).
// Sales dengan kurang dari 2 brand hanya punya satu slide (slide.merged): kartu kanan berisi Kesimpulan
// (akumulasi seluruh bulan boleh di sini).
function sales(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const brands = slide.brands || []
  const nb = brands.length
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 0.8, 0.62, 8.4, 0.65, twoTone(s.name), { size: 30 }))
  const sub = `Omzet dan target per bulan · ${rangeLabel(deck.range)}${slide.pages > 1 ? ` · halaman ${slide.page + 1} dari ${slide.pages}` : ''}`
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, sub, { size: 12, color: C.muted }))

  // Data per bulan per brand. Aturan: bulan skip diabaikan, target hanya dihitung bila omzet bulan itu terisi.
  const per = months.map((mk) => ({
    mk,
    cells: brands.map((b) => {
      const c = cell(s, mk, b.id)
      const t = c.skip ? null : toNum(c.total)
      const g = t == null ? 0 : toNum(c.target) || 0
      return { t, g, pct: t != null && g > 0 ? t / g : null }
    }),
  }))
  const hasData = per.some((pm) => pm.cells.some((c) => c.t != null))
  const maxV = Math.max(0, ...per.flatMap((pm) => pm.cells.map((c) => Math.max(c.t || 0, c.g || 0))))
  const { max, step } = niceScale(maxV)

  // Brand tanpa target (di seluruh rentang bulan) -> biru.
  const blueIds = new Set(noTargetBrands(s, months).map((b) => b.id))
  const isBlue = brands.map((b) => blueIds.has(b.id))
  const colorOf = (i) => (isBlue[i] ? BLUE : BRAND_COLORS[i % BRAND_COLORS.length])
  const anyBlue = isBlue.some(Boolean)

  // ===== Grafik omzet (sorotan utama) =====
  const plotX = 1.85
  const plotW = 7.2
  const base = 4.85
  const plotH = 2.0
  const yOf = (v) => base - (v / max) * plotH

  els.push(glass('chart-c', 0.8, 1.75, 8.6, 4.45, 0.25))
  els.push(text('chart-h', 1.1, 1.93, 2.6, 0.3, 'Omzet per bulan', { size: 13, bold: true, color: C.green }))
  els.push(
    runsText(
      'legend',
      3.7,
      1.95,
      5.45,
      0.25,
      brands.flatMap((b, i) => [
        { text: '■ ', color: colorOf(i), bold: true },
        { text: `${b.name}   `, color: C.ink, bold: true },
      ]),
      { size: 10, align: 'right' },
    ),
  )
  els.push(
    runsText(
      'chart-s',
      1.1,
      2.23,
      8.0,
      0.22,
      [
        { text: 'Batang = omzet · garis hitam = target · persen = capaian bulan itu', color: C.muted },
        ...(anyBlue ? [{ text: ' · ', color: C.muted }, { text: 'biru = brand tanpa target', color: BLUE, bold: true }] : []),
      ],
      { size: 9 },
    ),
  )

  if (hasData) {
    for (let k = 0; k * step <= max + 1e-9; k += 1) {
      const v = k * step
      els.push(rect(`gl-${k}`, plotX, yOf(v) - 0.004, plotW, 0.008, { fill: C.track }))
      els.push(text(`ax-${k}`, 1.0, yOf(v) - 0.1, 0.75, 0.2, v === 0 ? '0' : compact(v), { size: 8, color: C.muted, align: 'right' }))
    }
  } else {
    els.push(text('chart-empty', plotX, 3.2, plotW, 0.4, 'Belum ada omzet yang terisi', { size: 12, color: C.muted, align: 'center', valign: 'middle' }))
  }

  const gw = plotW / Math.max(months.length, 1)
  const gap = 0.04
  const bw = Math.max(0.12, Math.min(months.length <= 2 ? 0.9 : 0.6, (gw * 0.8 - (nb - 1) * gap) / Math.max(nb, 1)))
  const groupW = nb * bw + (nb - 1) * gap
  const lsize = bw < 0.34 ? 8 : 9
  per.forEach((pm, j) => {
    const gx = plotX + gw * j
    els.push(text(`mo-${j}`, gx, base + 0.08, gw, 0.22, monthLabel(pm.mk), { size: 10, bold: true, color: C.ink, align: 'center' }))
    pm.cells.forEach((c, i) => {
      const x = gx + (gw - groupW) / 2 + i * (bw + gap)
      const color = colorOf(i)
      if (c.t == null) {
        els.push(text(`lb-${j}-${i}`, x - 0.04, base - 0.24, bw + 0.08, 0.2, '—', { size: lsize, color: C.muted, align: 'center' }))
      } else {
        const h = Math.max((c.t / max) * plotH, 0.02)
        els.push(rect(`bar-${j}-${i}`, x, base - h, bw, h, { fill: color }))
        let top = base - h
        if (c.g > 0) {
          const yT = yOf(c.g)
          els.push(rect(`tg-${j}-${i}`, x - 0.03, yT - 0.015, bw + 0.06, 0.03, { fill: C.ink }))
          top = Math.min(top, yT)
        }
        els.push(
          text(`lb-${j}-${i}`, x - 0.04, top - 0.24, bw + 0.08, 0.2, c.pct != null ? `${Math.round(c.pct * 100)}%` : compact(c.t), {
            size: lsize,
            bold: true,
            color: c.pct != null ? pctTone(c.pct) : isBlue[i] ? BLUE : C.muted,
            align: 'center',
          }),
        )
      }
      const line = c.t == null ? '—' : c.g > 0 ? `${compact(c.t)} / ${compact(c.g)}` : compact(c.t)
      els.push(
        runsText(
          `dt-${j}-${i}`,
          gx,
          base + 0.34 + i * 0.2,
          gw,
          0.2,
          [
            { text: '■ ', color, bold: true },
            { text: line, color: C.muted },
          ],
          { size: 7.5, align: 'center' },
        ),
      )
    })
  })

  // ===== Kolom kanan: foto + kartu capaian (donat) =====
  const col = photoColumn(els, deck, s, 1.8)
  els.push(glass('target-c', col.colX, col.cardY, col.colW, col.cardH, 0.25))
  const tx = col.colX + 0.3
  const tw = col.colW - 0.6
  const y0 = col.contentY

  let card
  let change = null
  if (slide.merged) {
    const st = summarize(s, months)
    const lastM = [...st.perMonth].reverse().find((m) => m.total != null)
    change = lastM?.change ?? null
    card = { label: 'Kesimpulan', pct: st.pct, total: st.total, target: st.target, noT: 0 }
  } else {
    let lastJ = -1
    per.forEach((pm, j) => {
      if (pm.cells.some((c) => c.t != null)) lastJ = j
    })
    let mt = null // omzet semua brand bulan itu
    let mtT = 0 // omzet brand yang punya target (pembilang persen)
    let mg = 0 // target (penyebut persen)
    let noT = 0
    if (lastJ >= 0) {
      per[lastJ].cells.forEach((c) => {
        if (c.t == null) return
        mt = (mt || 0) + c.t
        if (c.g > 0) {
          mtT += c.t
          mg += c.g
        } else {
          noT += 1
        }
      })
    }
    card = {
      label: lastJ >= 0 ? `Capaian ${monthLabel(per[lastJ].mk)}` : 'Capaian bulan ini',
      pct: mg > 0 ? mtT / mg : null,
      total: mt,
      target: mg,
      noT,
    }
  }
  const hasP = card.pct != null
  const blueOnly = !hasP && card.total != null // ada omzet, tetapi tanpa target
  const rd = 0.95
  els.push(text('target-l', tx, y0, tw, 0.26, card.label, { size: 11, bold: true, color: C.green }))
  els.push(ring('target-ring', tx, y0 + 0.3, rd, hasP ? Math.min(card.pct, 1) : blueOnly ? 1 : 0, hasP ? pctTone(card.pct) : BLUE))
  els.push(
    text('target-p', tx, y0 + 0.3, rd, rd, hasP ? `${Math.round(card.pct * 100)}%` : blueOnly ? compact(card.total) : '—', {
      size: hasP ? 15 : 11,
      bold: true,
      color: hasP ? pctTone(card.pct) : blueOnly ? BLUE : C.muted,
      align: 'center',
      valign: 'middle',
    }),
  )
  const rx = tx + rd + 0.15
  const rw = tw - rd - 0.15
  els.push(text('target-v', rx, y0 + 0.4, rw, 0.25, card.total == null ? 'Belum ada omzet' : rupiah(card.total), { size: 10.5, bold: true, color: C.ink }))
  els.push(
    text('target-t', rx, y0 + 0.68, rw, 0.22, hasP ? `target ${compact(card.target)}` : blueOnly ? 'Tanpa target' : '', {
      size: 9,
      bold: blueOnly,
      color: blueOnly ? BLUE : C.muted,
    }),
  )
  if (!slide.merged && card.noT > 0 && hasP) {
    els.push(text('target-n', tx, y0 + 1.4, tw, 0.22, `${card.noT} brand tanpa target tidak dihitung`, { size: 8.5, bold: true, color: BLUE }))
  }
  if (slide.merged && change != null) {
    const up = change >= 0
    els.push(text('target-d', tx, y0 + 1.4, tw, 0.22, `${up ? '▲' : '▼'} ${Math.abs(Math.round(change * 100))}% dibanding bulan sebelumnya`, { size: 9, bold: true, color: up ? C.green : C.bad }))
  }

  els.push(...notePill(s))
  return { bg: C.bg, elements: els }
}

// Slide Kesimpulan (sales dengan 2 brand atau lebih): total semua brand per bulan (omzet, target, capaian, naik/turun
// vs bulan sebelumnya), lalu brand tertinggi dan brand yang perlu perhatian (akumulasi seluruh bulan boleh di sini).
// Foto sales tetap tampil di atas kartu di kolom kanan, sama seperti slide brand.
// Capaian per bulan berupa donat kecil; biru bila bulan itu ada omzet tetapi tidak ada target.
function summary(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 0.8, 0.62, 8.4, 0.65, [{ text: 'Kesimpulan', color: C.green, bold: true }], { size: 30 }))
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `${s.name} · Total semua brand · ${rangeLabel(deck.range)}`, { size: 12, color: C.muted }))

  els.push(glass('chart-c', 0.8, 1.75, 8.6, 4.45, 0.25))
  els.push(text('chart-h', 1.1, 1.93, 6, 0.3, 'Total semua brand per bulan', { size: 13, bold: true, color: C.green }))
  const head = { size: 9, color: C.muted }
  els.push(text('h-m', 1.1, 2.4, 0.9, 0.22, 'Bulan', head))
  els.push(text('h-v', 2.0, 2.4, 1.9, 0.22, 'Omzet', { ...head, align: 'right' }))
  els.push(text('h-g', 4.0, 2.4, 1.9, 0.22, 'Target', { ...head, align: 'right' }))
  els.push(text('h-p', 6.3, 2.4, 1.6, 0.22, 'Capaian', head))
  els.push(text('h-c', 8.2, 2.4, 1.0, 0.22, 'Vs bulan lalu', { ...head, align: 'right' }))
  const rh = Math.min(0.62, (6.0 - 2.75) / Math.max(st.perMonth.length, 1))
  st.perMonth.forEach((m, j) => {
    const y = 2.75 + j * rh
    const hasP = m.pct != null
    const blue = !hasP && m.total != null
    els.push(text(`t-m-${j}`, 1.1, y, 0.9, 0.3, monthLabel(m.mk), { size: 11, color: C.muted }))
    els.push(text(`t-v-${j}`, 2.0, y, 1.9, 0.3, m.total == null ? '—' : rupiah(m.total), { size: 10.5, bold: true, align: 'right', color: C.ink }))
    els.push(text(`t-g-${j}`, 4.0, y, 1.9, 0.3, m.total == null || !m.target ? '—' : rupiah(m.target), { size: 10, align: 'right', color: C.muted }))
    if (m.total != null) {
      els.push(ring(`t-r-${j}`, 6.3, y, 0.32, hasP ? Math.min(m.pct, 1) : 1, hasP ? pctTone(m.pct) : BLUE))
    }
    els.push(
      text(`t-p-${j}`, 6.72, y, 1.4, 0.32, hasP ? `${Math.round(m.pct * 100)}%` : blue ? 'Tanpa target' : '', {
        size: hasP ? 11 : 9,
        bold: true,
        color: hasP ? pctTone(m.pct) : blue ? BLUE : C.muted,
        valign: 'middle',
      }),
    )
    if (m.change != null) {
      const up = m.change >= 0
      els.push(text(`t-c-${j}`, 8.2, y, 1.0, 0.3, `${up ? '▲' : '▼'} ${Math.abs(Math.round(m.change * 100))}%`, { size: 11, bold: true, align: 'right', color: up ? C.green : C.bad }))
    }
  })

  // Kolom kanan: foto + satu kartu berisi brand tertinggi dan brand yang perlu perhatian.
  const col = photoColumn(els, deck, s, 1.65)
  els.push(glass('target-c', col.colX, col.cardY, col.colW, col.cardH, 0.25))
  const tx = col.colX + 0.3
  const tw = col.colW - 0.6
  const statRow = (id, y, label, b, color) => {
    els.push(text(`${id}-l`, tx, y, tw, 0.22, label, { size: 10, bold: true, color: C.green }))
    if (b) {
      els.push(text(`${id}-n`, tx, y + 0.22, tw - 1.05, 0.3, b.name, { size: 14, bold: true, color: C.ink }))
      els.push(text(`${id}-p`, tx + tw - 1.0, y + 0.1, 1.0, 0.5, `${Math.round(b.pct * 100)}%`, { size: 24, bold: true, align: 'right', color }))
      els.push(text(`${id}-t`, tx, y + 0.54, tw, 0.22, `${compact(b.total)} dari ${compact(b.target)}`, { size: 9, color: C.muted }))
    } else {
      els.push(text(`${id}-n`, tx, y + 0.28, tw, 0.4, '—', { size: 20, bold: true, color: C.muted }))
    }
  }
  statRow('top', col.contentY, 'Brand tertinggi', st.top, C.green)
  statRow('low', col.contentY + 0.9, 'Perlu perhatian', st.low, C.bad)

  // Brand tanpa target tidak ikut peringkat dan hitungan persen; sebutkan namanya supaya jelas.
  const noT = noTargetBrands(s, months)
  let note =
    st.total != null
      ? `Total ${rangeLabel(deck.range)}: ${rupiah(st.total)} dari target ${rupiah(st.target)}${st.pct != null ? ` (${Math.round(st.pct * 100)}%)` : ''}.`
      : 'Belum ada omzet yang terisi untuk sales ini.'
  if (noT.length) note += ` Tanpa target (biru, tidak dihitung persen): ${noT.map((b) => b.name).join(', ')}.`
  els.push(glass('note-c', 0.8, 6.35, 11.4, 0.62, 0.31))
  els.push(text('note', 1.1, 6.35, 10.8, 0.62, note, { size: 11, color: C.muted, valign: 'middle' }))
  return { bg: C.bg, elements: els }
}

export function layoutSlide(slide, deck) {
  if (slide.kind === 'cover') return cover(slide, deck)
  if (slide.kind === 'closing') return closing(slide, deck)
  if (slide.kind === 'summary') return summary(slide, deck)
  return sales(slide, deck)
}
