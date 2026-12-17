// Berkas ini menggantikan './layout' untuk SlideView dan exportPptx (lihat vite.config.js).
// Isinya: slide Canvasing, dan slide brand tanpa kartu total (total persen hanya di Kesimpulan).
import { C, layoutSlide as baseLayout } from './layout'

export * from './layout'

const text = (id, x, y, w, h, t, o) => ({ type: 'text', id, x, y, w, h, text: t, ...o })
const cut = (v, n) => {
  const t = String(v || '').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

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
  // Latar bola, logo, dan nomor halaman diambil dari slide penutup.
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const els = base.elements.filter((e) => /^(orb-|!!)/.test(e.id) && e.id !== '!!title')
  els.push(text('!!title', 0.8, 0.62, 8.4, 0.65, 'Canvasing', { size: 30, bold: true, color: C.green }))
  if (slide.pages > 1) {
    els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `Halaman ${slide.page + 1} dari ${slide.pages}`, { size: 12, color: C.muted }))
  }
  slide.items.forEach((c, i) => {
    const x = 0.8 + (i % 2) * 5.96
    const y = 1.75 + Math.floor(i / 2) * 2.6
    const tx = x + 2.55
    const tw = 3.0
    els.push({ type: 'rect', id: `card-${i}`, x, y, w: 5.77, h: 2.45, fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true, blur: true })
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

// Sales yang punya slide Kesimpulan: slide brand tidak menjumlahkan brand. Kartu total dibuang,
// foto sales diturunkan sejajar dengan tepi bawah kartu brand.
function brandSlide(slide, deck) {
  const base = baseLayout(slide, deck)
  const elements = base.elements
    .filter((e) => !e.id.startsWith('target-'))
    .map((e) => (e.id === 'photo' ? { ...e, y: 6.2 - e.h } : e))
  return { bg: base.bg, elements }
}

export function layoutSlide(slide, deck) {
  if (slide.kind === 'canvas') return canvasSlide(slide, deck)
  if (slide.kind === 'sales' && !slide.merged) return brandSlide(slide, deck)
  return baseLayout(slide, deck)
}
