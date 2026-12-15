import { cell, monthLabel, monthsInRange, overall, pctOf, rupiah, summarize, toNum } from './deckModel'

// Satu-satunya sumber tata letak slide. Satuan: inci pada kanvas 13,333 x 7,5.
// Renderer web (SlideView) dan export PPTX (exportPptx) sama-sama membaca daftar elemen ini.
//
// TEMA: Glassmorphism. Latar abu muda, kartu kaca putih tembus pandang, bola hijau bergradasi
// terpotong di tepi slide, judul dua warna (gelap + hijau), angka statistik hijau besar,
// tombol panah bulat, logo kecil kiri atas, nomor halaman kanan bawah.
//
// Jenis elemen:
//   rect: fill, alpha (0-1), line, lineAlpha, radius (inci), shadow, blur (blur latar, hanya web)
//   text: text atau runs[{text,color,bold,br}], size (pt), color, bold, align, valign ('top'|'middle')
//   orb : bola hijau bergradasi (w = h)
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
  els.push(text('stat-t', 8.6, 3.3, 3.6, 0.3, st.total == null ? 'Belum ada omzet yang terisi' : `dari target ${rupiah(st.target)}`, { size: 11, color: C.muted }))
  els.push(text('stat-p', 8.6, 3.95, 3.6, 0.9, st.pct == null ? '' : `${Math.round(st.pct * 100)}%`, { size: 48, bold: true, color: st.pct == null ? C.muted : pctTone(st.pct) }))
  els.push(text('stat-pl', 8.6, 4.95, 3.6, 0.3, st.pct == null ? '' : 'capaian terhadap target', { size: 11, color: C.muted }))
  return { bg: C.bg, elements: els }
}

function closing(slide, deck) {
  const c = deck.closing || {}
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 1.6, 2.4, 10.5, 1.4, twoTone(c.title), { size: 58 }))
  els.push(...arrowBtn('cap-btn', 1.6, 4.2, 0.42))
  els.push(text('sub', 2.25, 4.2, 9, 1.8, c.sub || '', { size: 14, color: C.muted, valign: 'middle' }))
  return { bg: C.bg, elements: els }
}

function sales(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(
    runsText(
      '!!title',
      0.8,
      0.62,
      10.5,
      0.65,
      [
        { text: 'Penjualan ', color: C.ink, bold: true },
        { text: s.name, color: C.green, bold: true },
      ],
      { size: 30 },
    ),
  )
  const sub = `Omzet dan target · ${rangeLabel(deck.range)}${slide.pages > 1 ? ` · halaman ${slide.page + 1} dari ${slide.pages}` : ''}`
  els.push(text('sub', 0.8, 1.27, 10.5, 0.3, sub, { size: 12, color: C.muted }))

  const n = slide.brands.length
  const gap = 0.25
  const left = 0.8
  const total = W - left - 0.5
  const cw = n ? (total - (n - 1) * gap) / n : total
  const top = 1.75
  const ch = 4.45
  const fs = n >= 4 ? 10 : 11

  slide.brands.forEach((b, i) => {
    const x = left + i * (cw + gap)
    els.push(glass(`card-${i}`, x, top, cw, ch, 0.25))
    els.push(text(`brand-${i}`, x + 0.22, top + 0.18, cw - 0.44, 0.35, b.name, { size: n > 3 ? 12 : 14, bold: true, color: C.ink }))

    // Angka besar: capaian bulan terakhir yang sudah berisi omzet.
    let last = null
    for (let j = months.length - 1; j >= 0; j -= 1) {
      const c = cell(s, months[j], b.id)
      if (!c.skip && toNum(c.total) != null) {
        last = { mk: months[j], c }
        break
      }
    }
    const lp = last ? pctOf(last.c) : null
    els.push(text(`big-${i}`, x + 0.22, top + 0.55, cw - 0.44, 0.65, lp != null ? `${Math.round(lp * 100)}%` : '—', { size: n > 3 ? 26 : 32, bold: true, color: lp != null ? pctTone(lp) : C.muted }))
    const cap = last ? `${monthLabel(last.mk)} · target ${rupiah(toNum(last.c.target))}` : 'Belum ada omzet'
    els.push(text(`cap-${i}`, x + 0.22, top + 1.2, cw - 0.44, 0.4, cap, { size: 9, color: C.muted }))

    const rh = Math.min(0.8, (ch - 1.8) / Math.max(months.length, 1))
    months.forEach((mk, j) => {
      const y = top + 1.65 + j * rh
      const c = cell(s, mk, b.id)
      const p = pctOf(c)
      const barW = cw - 0.44 - 0.55
      els.push(text(`m-${i}-${j}`, x + 0.22, y, 0.75, 0.22, monthLabel(mk), { size: fs, color: C.muted }))
      els.push(text(`v-${i}-${j}`, x + 0.95, y, cw - 1.17, 0.22, c.skip ? '—' : rupiah(toNum(c.total)), { size: fs, bold: true, align: 'right', color: C.ink }))
      els.push(rect(`tr-${i}-${j}`, x + 0.22, y + 0.26, barW, 0.1, { fill: C.track, radius: 0.05 }))
      if (p != null && p > 0) {
        els.push(rect(`bar-${i}-${j}`, x + 0.22, y + 0.26, barW * Math.min(p, 1), 0.1, { fill: pctTone(p), radius: 0.05 }))
      }
      els.push(text(`p-${i}-${j}`, x + cw - 0.22 - 0.52, y + 0.2, 0.52, 0.22, p == null ? '' : `${Math.round(p * 100)}%`, { size: 9, bold: true, align: 'right', color: p == null ? C.muted : pctTone(p) }))
    })
  })

  els.push(...notePill(s))
  return { bg: C.bg, elements: els }
}

// Slide Kesimpulan: total semua brand per bulan + persen capaian + naik/turun vs bulan sebelumnya,
// lalu brand tertinggi dan brand yang perlu perhatian (hanya dibandingkan di dalam satu sales).
function summary(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(
    runsText(
      '!!title',
      0.8,
      0.62,
      10.5,
      0.65,
      [
        { text: 'Kesimpulan ', color: C.ink, bold: true },
        { text: s.name, color: C.green, bold: true },
      ],
      { size: 30 },
    ),
  )
  els.push(text('sub', 0.8, 1.27, 10.5, 0.3, `Total semua brand · ${rangeLabel(deck.range)}`, { size: 12, color: C.muted }))

  els.push(glass('card-total', 0.8, 1.75, 7.4, 4.45, 0.25))
  els.push(text('total-head', 1.1, 1.95, 6.9, 0.35, 'Total semua brand per bulan', { size: 13, bold: true, color: C.green }))
  const rh = Math.min(0.62, (4.45 - 0.95) / Math.max(st.perMonth.length, 1))
  st.perMonth.forEach((m, j) => {
    const y = 2.55 + j * rh
    els.push(text(`t-m-${j}`, 1.1, y, 1.1, 0.3, monthLabel(m.mk), { size: 11, color: C.muted }))
    els.push(text(`t-v-${j}`, 2.2, y, 1.9, 0.3, m.total == null ? '—' : rupiah(m.total), { size: 11, bold: true, align: 'right', color: C.ink }))
    els.push(rect(`t-tr-${j}`, 4.25, y + 0.1, 1.55, 0.1, { fill: C.track, radius: 0.05 }))
    if (m.pct != null && m.pct > 0) {
      els.push(rect(`t-bar-${j}`, 4.25, y + 0.1, 1.55 * Math.min(m.pct, 1), 0.1, { fill: pctTone(m.pct), radius: 0.05 }))
    }
    els.push(text(`t-p-${j}`, 5.85, y, 0.75, 0.3, m.pct == null ? '' : `${Math.round(m.pct * 100)}%`, { size: 11, bold: true, align: 'right', color: m.pct == null ? C.muted : pctTone(m.pct) }))
    if (m.change != null) {
      const up = m.change >= 0
      els.push(text(`t-c-${j}`, 6.7, y, 1.3, 0.3, `${up ? '▲' : '▼'} ${Math.abs(Math.round(m.change * 100))}%`, { size: 11, bold: true, align: 'right', color: up ? C.green : C.bad }))
    }
  })

  const bx = 8.5
  const bw = W - 0.5 - bx
  const statCard = (id, y, label, b, color) => {
    els.push(glass(`${id}-card`, bx, y, bw, 2.1, 0.25))
    els.push(text(`${id}-l`, bx + 0.3, y + 0.22, bw - 1.1, 0.3, label, { size: 11, bold: true, color: C.green }))
    els.push(...arrowBtn(`${id}-btn`, bx + bw - 0.7, y + 0.2, 0.38))
    if (b) {
      els.push(text(`${id}-n`, bx + 0.3, y + 0.62, bw - 0.6, 0.4, b.name, { size: 16, bold: true, color: C.ink }))
      els.push(text(`${id}-p`, bx + 0.3, y + 1.0, bw - 0.6, 0.65, `${Math.round(b.pct * 100)}%`, { size: 32, bold: true, color }))
      els.push(text(`${id}-t`, bx + 0.3, y + 1.65, bw - 0.6, 0.3, `${rupiah(b.total)} dari target`, { size: 10, color: C.muted }))
    } else {
      els.push(text(`${id}-n`, bx + 0.3, y + 0.8, bw - 0.6, 0.5, '—', { size: 24, bold: true, color: C.muted }))
    }
  }
  statCard('top', 1.75, 'Brand tertinggi', st.top, C.green)
  statCard('low', 4.1, 'Perlu perhatian', st.low, C.bad)

  const note =
    st.total != null
      ? `Total ${rangeLabel(deck.range)}: ${rupiah(st.total)} dari target ${rupiah(st.target)}${st.pct != null ? ` (${Math.round(st.pct * 100)}%)` : ''}.`
      : 'Belum ada omzet yang terisi untuk sales ini.'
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
