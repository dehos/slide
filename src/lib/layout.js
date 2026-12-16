import { cell, monthLabel, monthsInRange, overall, pctOf, rupiah, summarize, toNum } from './deckModel'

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
//   photo: foto (data URL PNG/JPEG) dengan rasio asli; digambar sebelum kartu kaca agar bisa tertutup kartu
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

// Warna tumpukan brand di grafik omzet (urutan sama dengan daftar brand di slide).
const BRAND_COLORS = ['0B7A52', '18B56E', '8FE0B4', '2B6F8F', 'E8A33D']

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

// Slide sales. Sorotan utama: grafik omzet per bulan (kartu besar di kiri) berisi kolom bertumpuk per brand,
// garis target, nilai di atas kolom, dan persen capaian di bawah bulan; di kanannya daftar capaian per brand.
// Kolom kanan: kartu target (capaian total halaman ini). Bila sales punya foto, foto diselipkan di atas kartu
// target dan 30% tinggi badannya tenggelam di balik kartu kaca (tembus pandang, seperti bola hijau).
function sales(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const brands = slide.brands || []
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 0.8, 0.62, 8.4, 0.65, twoTone(s.name), { size: 30 }))
  const sub = `Omzet dan target · ${rangeLabel(deck.range)}${slide.pages > 1 ? ` · halaman ${slide.page + 1} dari ${slide.pages}` : ''}`
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, sub, { size: 12, color: C.muted }))

  // Data: per bulan (total semua brand di halaman ini + isi tiap brand) dan per brand (seluruh bulan).
  // Aturan sama dengan aplikasi lama: bulan skip diabaikan, target hanya dihitung bila omzet bulan itu terisi.
  const per = months.map((mk) => {
    const segs = []
    let total = 0
    let target = 0
    let n = 0
    brands.forEach((b) => {
      const c = cell(s, mk, b.id)
      const t = c.skip ? null : toNum(c.total)
      segs.push(t)
      if (t != null) {
        n += 1
        total += t
        target += toNum(c.target) || 0
      }
    })
    return { mk, segs, total: n ? total : null, target, pct: n && target > 0 ? total / target : null }
  })
  const perBrand = brands.map((b) => {
    let total = 0
    let target = 0
    let n = 0
    months.forEach((mk) => {
      const c = cell(s, mk, b.id)
      const t = c.skip ? null : toNum(c.total)
      if (t == null) return
      n += 1
      total += t
      target += toNum(c.target) || 0
    })
    return { name: b.name, n, total, target, pct: n && target > 0 ? total / target : null }
  })
  const withData = per.filter((m) => m.total != null)
  const pageTotal = withData.length ? withData.reduce((a, m) => a + m.total, 0) : null
  const pageTarget = withData.reduce((a, m) => a + m.target, 0)
  const pagePct = pageTotal != null && pageTarget > 0 ? pageTotal / pageTarget : null

  // ===== Grafik omzet (sorotan utama) =====
  const plotX = 1.85
  const plotW = 4.75
  const base = 5.3
  const plotH = 2.3
  const maxV = Math.max(0, ...per.map((m) => Math.max(m.total || 0, m.target || 0)))
  const { max, step } = niceScale(maxV)
  const yOf = (v) => base - (v / max) * plotH

  els.push(glass('chart-c', 0.8, 1.75, 8.6, 4.45, 0.25))
  els.push(text('chart-h', 1.1, 1.93, 4.5, 0.3, 'Omzet per bulan', { size: 13, bold: true, color: C.green }))
  els.push(text('chart-s', 1.1, 2.23, 5.5, 0.22, 'Tumpukan = omzet tiap brand · garis hitam = target', { size: 9, color: C.muted }))

  if (withData.length) {
    for (let k = 0; k * step <= max + 1e-9; k += 1) {
      const v = k * step
      els.push(rect(`gl-${k}`, plotX, yOf(v) - 0.004, plotW, 0.008, { fill: C.track }))
      els.push(text(`ax-${k}`, 1.0, yOf(v) - 0.1, 0.75, 0.2, v === 0 ? '0' : compact(v), { size: 8, color: C.muted, align: 'right' }))
    }
  } else {
    els.push(text('chart-empty', plotX, 3.7, plotW, 0.4, 'Belum ada omzet yang terisi', { size: 12, color: C.muted, align: 'center', valign: 'middle' }))
  }

  const gw = plotW / Math.max(months.length, 1)
  const bw = Math.min(0.85, gw * 0.6)
  per.forEach((m, j) => {
    const cx = plotX + gw * (j + 0.5)
    els.push(text(`mo-${j}`, cx - gw / 2, 5.4, gw, 0.22, monthLabel(m.mk), { size: 9, color: C.muted, align: 'center' }))
    if (m.total == null) {
      els.push(text(`val-${j}`, cx - gw / 2, base - 0.38, gw, 0.3, '—', { size: 12, color: C.muted, align: 'center' }))
      return
    }
    let cum = 0
    brands.forEach((b, i) => {
      const v = m.segs[i]
      if (!v || v <= 0) return
      const h = (v / max) * plotH
      els.push(rect(`seg-${j}-${i}`, cx - bw / 2, base - cum - h, bw, h, { fill: BRAND_COLORS[i % BRAND_COLORS.length], line: 'FFFFFF', lineAlpha: 0.9 }))
      cum += h
    })
    let top = base - cum
    if (m.target > 0) {
      const yT = yOf(m.target)
      els.push(rect(`tg-${j}`, cx - bw / 2 - 0.1, yT - 0.02, bw + 0.2, 0.04, { fill: C.ink }))
      top = Math.min(top, yT)
    }
    els.push(text(`val-${j}`, cx - gw / 2, top - 0.28, gw, 0.24, compact(m.total), { size: 9, bold: true, color: C.ink, align: 'center' }))
    els.push(text(`pc-${j}`, cx - gw / 2, 5.65, gw, 0.28, m.pct == null ? '' : `${Math.round(m.pct * 100)}%`, { size: 10, bold: true, color: m.pct == null ? C.muted : pctTone(m.pct), align: 'center' }))
  })

  // Daftar capaian per brand (warna sama dengan tumpukan).
  els.push(rect('chart-div', 6.78, 1.95, 0.01, 4.0, { fill: C.track }))
  els.push(text('bl-h', 6.95, 1.93, 2.3, 0.3, 'Per brand', { size: 13, bold: true, color: C.green }))
  els.push(text('bl-s', 6.95, 2.23, 2.3, 0.22, 'Seluruh periode', { size: 9, color: C.muted }))
  const rowH = Math.min(0.62, 3.2 / Math.max(brands.length, 1))
  perBrand.forEach((b, i) => {
    const y = 2.7 + i * rowH
    els.push(rect(`bd-${i}`, 6.95, y + 0.06, 0.13, 0.13, { fill: BRAND_COLORS[i % BRAND_COLORS.length], radius: 0.065 }))
    els.push(text(`bn-${i}`, 7.17, y, 1.25, 0.25, b.name, { size: 10, bold: true, color: C.ink }))
    els.push(text(`bp-${i}`, 8.4, y - 0.03, 0.75, 0.3, b.pct == null ? '—' : `${Math.round(b.pct * 100)}%`, { size: 13, bold: true, align: 'right', color: b.pct == null ? C.muted : pctTone(b.pct) }))
    const subTxt = !b.n ? 'Belum ada omzet' : b.target > 0 ? `${compact(b.total)} dari ${compact(b.target)}` : compact(b.total)
    els.push(text(`bs-${i}`, 7.17, y + 0.25, 2.0, 0.22, subTxt, { size: 8.5, color: C.muted }))
  })

  // ===== Kolom kanan: foto + kartu target =====
  const colX = 9.65
  const colW = W - 0.5 - colX
  const src = deck.photos?.[s.id]
  const hasPhoto = typeof src === 'string' && src.startsWith('data:image/')
  let cardY = 1.75
  let cardH = 4.45
  let contentY = cardY + (cardH - 1.85) / 2
  if (hasPhoto) {
    const ar = imageAspect(src)
    let ph = 3.4
    let pw = ph * ar
    if (pw > colW - 0.3) {
      pw = colW - 0.3
      ph = pw / ar
    }
    cardY = 3.15
    cardH = 3.05
    // 30% tinggi foto berada di bawah tepi atas kartu (tenggelam di balik kaca).
    const py = cardY - 0.7 * ph
    els.push(photo('photo', colX + (colW - pw) / 2, py, pw, ph, src))
    contentY = py + ph + 0.12
  }
  els.push(glass('target-c', colX, cardY, colW, cardH, 0.25))
  const tx = colX + 0.3
  const tw = colW - 0.6
  els.push(text('target-l', tx, contentY, tw, 0.28, 'Capaian target', { size: 11, bold: true, color: C.green }))
  els.push(text('target-p', tx, contentY + 0.28, tw, 0.75, pagePct == null ? '—' : `${Math.round(pagePct * 100)}%`, { size: 40, bold: true, color: pagePct == null ? C.muted : pctTone(pagePct) }))
  els.push(rect('target-tr', tx, contentY + 1.08, tw, 0.12, { fill: C.track, radius: 0.06 }))
  if (pagePct != null && pagePct > 0) {
    els.push(rect('target-bar', tx, contentY + 1.08, tw * Math.min(pagePct, 1), 0.12, { fill: pctTone(pagePct), radius: 0.06 }))
  }
  els.push(text('target-v', tx, contentY + 1.3, tw, 0.25, pageTotal == null ? 'Belum ada omzet' : rupiah(pageTotal), { size: 11, bold: true, color: C.ink }))
  els.push(text('target-t', tx, contentY + 1.55, tw, 0.22, pageTotal == null ? '' : `dari target ${rupiah(pageTarget)}`, { size: 9, color: C.muted }))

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
  els.push(runsText('!!title', 0.8, 0.62, 10.5, 0.65, [{ text: 'Kesimpulan', color: C.green, bold: true }], { size: 30 }))
  els.push(text('sub', 0.8, 1.27, 10.5, 0.3, `${s.name} · Total semua brand · ${rangeLabel(deck.range)}`, { size: 12, color: C.muted }))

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
