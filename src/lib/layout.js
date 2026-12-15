import { cell, monthLabel, monthsInRange, pctOf, rupiah, summarize, toNum } from './deckModel'

// Satu-satunya sumber tata letak slide. Satuan: inci pada kanvas 13,333 x 7,5.
// Renderer web dan export PPTX sama-sama membaca daftar elemen ini.
export const W = 13.333
export const H = 7.5
export const FONT = 'Arial'

const C = {
  bg: 'F4EFE6',
  card: 'FFFDF8',
  line: 'E4DCCB',
  ink: '2B2B26',
  muted: '7A7568',
  accent: '1B5E3A',
  track: 'ECE5D6',
}

const rect = (id, x, y, w, h, o = {}) => ({ type: 'rect', id, x, y, w, h, ...o })
const text = (id, x, y, w, h, t, o = {}) => ({ type: 'text', id, x, y, w, h, text: t, ...o })

function pctColor(p) {
  if (p < 0.5) return 'D9534F'
  if (p < 0.8) return 'E8A33D'
  return '2E9E5B'
}

function rangeLabel(range) {
  const ms = monthsInRange(range?.from, range?.to)
  if (!ms.length) return ''
  return ms.length === 1 ? monthLabel(ms[0]) : `${monthLabel(ms[0])} – ${monthLabel(ms[ms.length - 1])}`
}

function cover(deck) {
  const c = deck.cover || {}
  return {
    bg: C.bg,
    elements: [
      rect('!!band', 0, 0, 0.35, H, { fill: C.accent }),
      text('!!sub', 1.0, 1.9, 11, 0.5, c.sub || '', { size: 18, color: C.accent, bold: true }),
      text('!!title', 1.0, 2.5, 11.3, 1.6, c.title || '', { size: 44, color: C.ink, bold: true }),
      text('range', 1.0, 4.4, 11, 0.5, rangeLabel(deck.range), { size: 20, color: C.muted }),
      text('audience', 1.0, 6.5, 11.3, 0.5, c.audience || '', { size: 12, color: C.muted }),
    ],
  }
}

function closing(deck) {
  const c = deck.closing || {}
  return {
    bg: C.bg,
    elements: [
      rect('!!band', 0, 0, 0.35, H, { fill: C.accent }),
      text('!!title', 1.0, 2.0, 11.3, 1.2, c.title || '', { size: 44, color: C.ink, bold: true }),
      text('sub', 1.0, 3.5, 11.3, 2.8, c.sub || '', { size: 20, color: C.muted }),
    ],
  }
}

function sales(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const els = []
  const title = s.name + (slide.pages > 1 ? `  (${slide.page + 1}/${slide.pages})` : '')
  els.push(rect('!!band', 0, 0, 0.35, H, { fill: C.accent }))
  els.push(text('!!title', 0.8, 0.4, 10, 0.8, title, { size: 30, bold: true, color: C.ink }))
  els.push(text('sub', 0.8, 1.15, 10, 0.4, `Omzet dan target · ${rangeLabel(deck.range)}`, { size: 13, color: C.muted }))

  const n = slide.brands.length
  const gap = 0.25
  const left = 0.8
  const total = W - left - 0.5
  const cw = n ? (total - (n - 1) * gap) / n : total
  const top = 1.8
  const ch = 4.35
  const fs = n >= 4 ? 10 : 11

  slide.brands.forEach((b, i) => {
    const x = left + i * (cw + gap)
    els.push(rect(`card-${i}`, x, top, cw, ch, { fill: C.card, line: C.line, radius: 0.15 }))
    els.push(text(`brand-${i}`, x + 0.2, top + 0.15, cw - 0.4, 0.45, b.name, { size: n > 3 ? 14 : 16, bold: true, color: C.accent }))
    const rh = Math.min(1.0, (ch - 0.85) / Math.max(months.length, 1))
    months.forEach((mk, j) => {
      const y = top + 0.75 + j * rh
      const c = cell(s, mk, b.id)
      const t = toNum(c.total)
      const g = toNum(c.target)
      const p = pctOf(c)
      els.push(text(`m-${i}-${j}`, x + 0.2, y, 0.75, 0.28, monthLabel(mk), { size: fs, color: C.muted }))
      els.push(text(`v-${i}-${j}`, x + 0.95, y, cw - 1.15, 0.28, c.skip ? '—' : rupiah(t), { size: fs, bold: true, align: 'right', color: C.ink }))
      els.push(rect(`tr-${i}-${j}`, x + 0.2, y + 0.32, cw - 0.4, 0.12, { fill: C.track, radius: 0.06 }))
      if (p != null && p > 0) {
        els.push(rect(`bar-${i}-${j}`, x + 0.2, y + 0.32, (cw - 0.4) * Math.min(p, 1), 0.12, { fill: pctColor(p), radius: 0.06 }))
      }
      const info = p != null ? `${Math.round(p * 100)}% dari ${rupiah(g)}` : g && !c.skip ? `Target ${rupiah(g)}` : ''
      els.push(text(`p-${i}-${j}`, x + 0.2, y + 0.47, cw - 0.4, 0.25, info, { size: 9, color: C.muted }))
    })
  })

  if (s.note) {
    els.push(text('note', 0.8, 6.4, W - 1.3, 0.8, `Catatan dari ${s.name}: “${s.note}”`, { size: 12, color: C.muted }))
  }
  return { bg: C.bg, elements: els }
}

// Slide Kesimpulan: total semua brand per bulan + persen capaian + naik/turun vs bulan sebelumnya,
// lalu brand tertinggi dan brand yang perlu perhatian (hanya dibandingkan di dalam satu sales).
function summary(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const els = []
  els.push(rect('!!band', 0, 0, 0.35, H, { fill: C.accent }))
  els.push(text('!!title', 0.8, 0.4, 11, 0.8, `Kesimpulan · ${s.name}`, { size: 30, bold: true, color: C.ink }))
  els.push(text('sub', 0.8, 1.15, 11, 0.4, `Total semua brand · ${rangeLabel(deck.range)}`, { size: 13, color: C.muted }))

  els.push(rect('card-total', 0.8, 1.8, 7.4, 4.35, { fill: C.card, line: C.line, radius: 0.15 }))
  els.push(text('total-head', 1.05, 1.95, 6.9, 0.4, 'Total semua brand per bulan', { size: 14, bold: true, color: C.accent }))
  const rh = Math.min(0.62, (4.35 - 0.9) / Math.max(st.perMonth.length, 1))
  st.perMonth.forEach((m, j) => {
    const y = 2.55 + j * rh
    els.push(text(`t-m-${j}`, 1.05, y, 1.1, 0.3, monthLabel(m.mk), { size: 11, color: C.muted }))
    els.push(text(`t-v-${j}`, 2.15, y, 1.9, 0.3, m.total == null ? '—' : rupiah(m.total), { size: 11, bold: true, align: 'right', color: C.ink }))
    els.push(rect(`t-tr-${j}`, 4.2, y + 0.09, 1.6, 0.12, { fill: C.track, radius: 0.06 }))
    if (m.pct != null && m.pct > 0) {
      els.push(rect(`t-bar-${j}`, 4.2, y + 0.09, 1.6 * Math.min(m.pct, 1), 0.12, { fill: pctColor(m.pct), radius: 0.06 }))
    }
    els.push(text(`t-p-${j}`, 5.85, y, 0.75, 0.3, m.pct == null ? '' : `${Math.round(m.pct * 100)}%`, { size: 11, bold: true, align: 'right', color: C.ink }))
    if (m.change != null) {
      const up = m.change >= 0
      els.push(
        text(`t-c-${j}`, 6.7, y, 1.3, 0.3, `${up ? '▲' : '▼'} ${Math.abs(Math.round(m.change * 100))}%`, {
          size: 11,
          bold: true,
          align: 'right',
          color: up ? '2E9E5B' : 'D9534F',
        }),
      )
    }
  })

  const bx = 8.5
  const bw = W - 0.5 - bx
  const brandCard = (id, y, label, b, color) => {
    els.push(rect(`${id}-card`, bx, y, bw, 2.05, { fill: C.card, line: C.line, radius: 0.15 }))
    els.push(text(`${id}-l`, bx + 0.25, y + 0.2, bw - 0.5, 0.3, label, { size: 11, color: C.muted }))
    if (b) {
      els.push(text(`${id}-n`, bx + 0.25, y + 0.6, bw - 0.5, 0.5, b.name, { size: 20, bold: true, color }))
      els.push(text(`${id}-p`, bx + 0.25, y + 1.2, bw - 0.5, 0.65, `${Math.round(b.pct * 100)}% dari target\n${rupiah(b.total)}`, { size: 12, color: C.muted }))
    } else {
      els.push(text(`${id}-n`, bx + 0.25, y + 0.6, bw - 0.5, 0.5, '—', { size: 20, bold: true, color: C.muted }))
    }
  }
  brandCard('top', 1.8, 'Brand tertinggi', st.top, '2E9E5B')
  brandCard('low', 4.1, 'Perlu perhatian', st.low, 'D9534F')

  const note =
    st.total != null
      ? `Total ${rangeLabel(deck.range)}: ${rupiah(st.total)} dari target ${rupiah(st.target)}${st.pct != null ? ` (${Math.round(st.pct * 100)}%)` : ''}.`
      : 'Belum ada omzet yang terisi untuk sales ini.'
  els.push(text('note', 0.8, 6.4, W - 1.3, 0.8, note, { size: 12, color: C.muted }))
  return { bg: C.bg, elements: els }
}

export function layoutSlide(slide, deck) {
  if (slide.kind === 'cover') return cover(deck)
  if (slide.kind === 'closing') return closing(deck)
  if (slide.kind === 'summary') return summary(slide, deck)
  return sales(slide, deck)
}
