// Berkas ini menggantikan './layout' untuk SlideView dan exportPptx (lihat vite.config.js).
// Isinya: slide Canvasing, logo dihapus, foto sales di kiri dengan kartu kaca dan lingkaran persen,
// brand tanpa target berwarna biru di grafik, dan tabel Kesimpulan dengan bulan terbaru di atas.
import { monthsInRange, noTargetBrands, rupiah, summarize } from './deckModel'
import { C, layoutSlide as baseLayout } from './layout'

export * from './layout'

const text = (id, x, y, w, h, t, o) => ({ type: 'text', id, x, y, w, h, text: t, ...o })
const glass = (id, x, y, w, h) => ({ type: 'rect', id, x, y, w, h, fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true, blur: true })
const cut = (v, n) => {
  const t = String(v || '').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

// Warna brand yang tidak punya target di semua bulan.
const BLUE = { bar: '4C8DDB', pill: 'DDEBFB', ink: '1E5AA8' }

// Rasio lebar/tinggi foto JPEG atau PNG, supaya tidak gepeng di web maupun PPTX.
function ratio(src) {
  try {
    const bin = atob(src.slice(src.indexOf(',') + 1))
    const at = (o) => bin.charCodeAt(o)
    const u16 = (o) => (at(o) << 8) | at(o + 1)
    if (at(1) === 0x50) return u16(18) / u16(22) || 0.75
    let o = 2
    while (o + 8 < bin.length && at(o) === 0xff) {
      if (at(o + 1) >= 0xc0 && at(o + 1) <= 0xc3) return u16(o + 7) / u16(o + 5) || 0.75
      o += 2 + u16(o + 2)
    }
  } catch {
    /* pakai cadangan */
  }
  return 0.75
}

// Semua sales digabung: 2 x 2 kartu, foto di kiri, keterangan di kanan.
function canvasSlide(slide, deck) {
  // Latar bola dan nomor halaman diambil dari slide penutup.
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const els = base.elements.filter((e) => /^(orb-|!!no)/.test(e.id))
  els.push(text('!!title', 0.8, 0.62, 8.4, 0.65, 'Canvasing', { size: 30, bold: true, color: C.green }))
  if (slide.pages > 1) {
    els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `Halaman ${slide.page + 1} dari ${slide.pages}`, { size: 12, color: C.muted }))
  }
  slide.items.forEach((c, i) => {
    const x = 0.8 + (i % 2) * 5.96
    const y = 1.75 + Math.floor(i / 2) * 2.6
    const tx = x + 2.55
    const tw = 3.0
    els.push(glass(`card-${i}`, x, y, 5.77, 2.45))
    if (typeof c.foto === 'string' && c.foto.startsWith('data:image/')) {
      const ar = ratio(c.foto)
      const h = Math.min(2.15, 2.2 / ar)
      const w = h * ar
      els.push({ type: 'photo', id: `cv-${c.id}`, x: x + 0.15 + (2.2 - w) / 2, y: y + 0.15 + (2.15 - h) / 2, w, h, src: c.foto })
    } else {
      els.push(text(`cv-no-${i}`, x + 0.15, y + 1.05, 2.2, 0.3, 'Tanpa foto', { size: 11, color: C.muted, align: 'center' }))
    }
    const date = c.tanggal
      ? new Date(c.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
      : ''
    els.push(text(`cv-k-${i}`, tx, y + 0.2, tw, 0.3, cut(c.kontraktor, 28) || '—', { size: 14, bold: true, color: C.ink }))
    els.push(text(`cv-p-${i}`, tx, y + 0.55, tw, 0.25, cut(c.produk, 36), { size: 11, bold: true, color: C.green }))
    els.push(text(`cv-c-${i}`, tx, y + 0.88, tw, 0.95, cut(c.catatan, 140), { size: 10, color: C.muted }))
    els.push(text(`cv-d-${i}`, tx, y + 2.0, tw, 0.22, [c.sales, date].filter(Boolean).join(' · '), { size: 9, color: C.muted }))
  })
  return { bg: base.bg, elements: els }
}

// Warna persen: merah (0%) ke hijau (100%), hijau tua bila lewat 100%. Hex agar bisa dipakai di PPTX.
function tone(p) {
  const over = Math.round(p * 100) > 100
  const h = over ? 160 : Math.max(0, Math.min(p, 1)) * 120
  const l = over ? 0.3 : 0.38
  const a = 0.7 * Math.min(l, 1 - l)
  const f = (n) => {
    const k = (n + h / 30) % 12
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `${f(0)}${f(8)}${f(4)}`.toUpperCase()
}

// Lingkaran persen digambar sebagai PNG, jadi tampil sama di web dan PPTX.
const rings = new Map()
function ringImage(pct) {
  const p = pct == null ? 0 : Math.max(0, Math.min(pct, 1))
  const key = pct == null ? 'kosong' : Math.round(pct * 100)
  if (!rings.has(key)) {
    const cv = document.createElement('canvas')
    cv.width = 360
    cv.height = 360
    const g = cv.getContext('2d')
    g.lineWidth = 34
    g.lineCap = 'round'
    const arc = (to, color) => {
      g.strokeStyle = color
      g.beginPath()
      g.arc(180, 180, 158, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * to)
      g.stroke()
    }
    arc(1, `#${C.track}`)
    if (p > 0) arc(p, `#${tone(pct)}`)
    rings.set(key, cv.toDataURL('image/png'))
  }
  return rings.get(key)
}

// Slide sales dan Kesimpulan: foto di kiri, di belakang kartu kaca. Lingkaran persen (akumulasi semua brand
// dan semua bulan, hanya omzet yang ber-target) sama di slide brand maupun Kesimpulan.
// Grafik brand: bulan horizontal, lama ke baru dari kiri ke kanan; brand tanpa target berwarna biru.
// Tabel Kesimpulan: bulan terbaru di baris paling atas.
function personSlide(slide, deck) {
  const base = baseLayout(slide, deck)
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return base
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const noTarget = noTargetBrands(s, months)
  const blue = new Set(noTarget.map((b) => b.id))
  const isBlue = (id) => {
    const m = /^(?:bar|pl|lb)-(\d+)-/.exec(id)
    return !!m && blue.has((slide.brands || [])[Number(m[1])]?.id)
  }
  // Baris tabel Kesimpulan dibalik: baris j pindah ke posisi n-1-j (tinggi baris sama dengan layout dasar).
  const n = Math.max(st.perMonth.length, 1)
  const rh = Math.min(0.62, (6.0 - 2.75) / n)
  const rowShift = (id) => {
    const m = /^t-(?:m|v|g|tr|bar|p|c)-(\d+)$/.exec(id)
    return m ? (n - 1 - 2 * Number(m[1])) * rh : 0
  }
  const colX = 0.5
  const colW = 3.18
  const dx = 3.13
  const old = base.elements.find((e) => e.id === 'photo')
  const note =
    slide.kind === 'summary' && st.top
      ? `Brand tertinggi: ${st.top.name} (${Math.round(st.top.pct * 100)}%)` +
        (st.low ? `  ·  Perlu perhatian: ${st.low.name} (${Math.round(st.low.pct * 100)}%)` : '')
      : null
  const els = base.elements
    .filter((e) => !/^(!!logo|photo$|target-|top-|low-)/.test(e.id))
    .map((e) => {
      if (e.id === 'note' && note) return { ...e, text: note }
      if (/^(orb-|!!no|note)/.test(e.id)) return e
      const moved = { ...e, x: e.x + dx }
      if (slide.kind === 'summary') return { ...moved, y: e.y + rowShift(e.id) }
      if (slide.kind !== 'sales' || !isBlue(e.id)) return moved
      if (e.id.startsWith('bar-') && e.kind === 'flat') return { ...moved, color: BLUE.bar }
      if (e.id.startsWith('pl-')) return { ...moved, fill: BLUE.pill }
      if (e.id.startsWith('lb-') && e.text !== '—') return { ...moved, color: BLUE.ink }
      return moved
    })
  // Omzet brand/bulan tanpa target ada di kolom Omzet tabel, tetapi tidak ikut capaian: dijelaskan di sini.
  const extra = st.total != null ? st.total - st.totalT : 0
  if (slide.kind === 'summary' && extra > 0) {
    const names = noTarget.map((b) => String(b.name).trim()).join(', ')
    const label = names ? `Omzet tanpa target (${names})` : 'Omzet bulan tanpa target'
    els.push(text('nt-note', 4.23, 5.82, 8.0, 0.28, `${cut(label, 70)}: ${rupiah(extra)} · tidak ikut hitungan capaian`, { size: 10, color: BLUE.ink }))
  }
  const cardY = old ? 3.15 : 1.75
  if (old) els.push({ ...old, x: old.x - 9.65 + colX })
  els.push(glass('target-c', colX, cardY, colW, 6.2 - cardY))
  const top = old ? 4.2 : 3.0
  const d = 1.45
  const rx = colX + (colW - d) / 2
  els.push({ type: 'photo', id: 'ring', x: rx, y: top, w: d, h: d, src: ringImage(st.pct) })
  els.push(text('target-p', rx, top, d, d, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 28, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle' }))
  els.push(text('target-v', colX + 0.1, top + 1.5, colW - 0.2, 0.22, st.target ? rupiah(st.totalT) : 'Belum ada target', { size: 11, bold: true, color: C.ink, align: 'center' }))
  if (st.target) {
    els.push(text('target-t', colX + 0.1, top + 1.73, colW - 0.2, 0.2, `dari target ${rupiah(st.target)}`, { size: 9, color: C.muted, align: 'center' }))
  }
  return { bg: base.bg, elements: els }
}

export function layoutSlide(slide, deck) {
  if (slide.kind === 'canvas') return canvasSlide(slide, deck)
  if (slide.kind === 'sales' || slide.kind === 'summary') return personSlide(slide, deck)
  const base = baseLayout(slide, deck)
  return { bg: base.bg, elements: base.elements.filter((e) => e.id !== '!!logo') }
}
