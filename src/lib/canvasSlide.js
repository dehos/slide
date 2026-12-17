// Slide Canvasing. Berkas ini menggantikan './layout' untuk SlideView dan exportPptx (lihat vite.config.js).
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

function canvasSlide(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  // Latar bola, logo, dan nomor halaman diambil dari slide penutup.
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const els = base.elements.filter((e) => /^(orb-|!!)/.test(e.id) && e.id !== '!!title')
  if (!s) return { bg: base.bg, elements: els }
  const page = slide.pages > 1 ? ` · halaman ${slide.page + 1} dari ${slide.pages}` : ''
  els.push(text('!!title', 0.8, 0.62, 8.4, 0.65, 'Canvasing', { size: 30, bold: true, color: C.green }))
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `${s.name}${page}`, { size: 12, color: C.muted }))
  const cw = 3.78
  slide.items.forEach((c, i) => {
    const x = 0.8 + i * (cw + 0.2)
    const ix = x + 0.2
    const iw = cw - 0.4
    els.push({ type: 'rect', id: `card-${i}`, x, y: 1.75, w: cw, h: 5, fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true, blur: true })
    if (typeof c.foto === 'string' && c.foto.startsWith('data:image/')) {
      const ar = ratio(c.foto)
      const h = Math.min(3, iw / ar)
      const w = h * ar
      els.push({ type: 'photo', id: `cv-${c.id}`, x: ix + (iw - w) / 2, y: 1.95 + (3 - h) / 2, w, h, src: c.foto })
    } else {
      els.push(text(`cv-no-${i}`, ix, 3.3, iw, 0.3, 'Tanpa foto', { size: 11, color: C.muted, align: 'center' }))
    }
    const date = c.tanggal
      ? new Date(c.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
      : ''
    els.push(text(`cv-k-${i}`, ix, 5.1, iw, 0.3, cut(c.kontraktor, 32) || '—', { size: 14, bold: true, color: C.ink }))
    els.push(text(`cv-p-${i}`, ix, 5.45, iw, 0.25, cut(c.produk, 44), { size: 11, bold: true, color: C.green }))
    els.push(text(`cv-c-${i}`, ix, 5.75, iw, 0.55, cut(c.catatan, 90), { size: 10, color: C.muted }))
    els.push(text(`cv-d-${i}`, ix, 6.38, iw, 0.22, date, { size: 9, color: C.muted }))
  })
  return { bg: base.bg, elements: els }
}

export function layoutSlide(slide, deck) {
  return slide.kind === 'canvas' ? canvasSlide(slide, deck) : baseLayout(slide, deck)
}
