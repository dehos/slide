import { memo, useEffect, useRef, useState } from 'react'
import { cn } from '../lib/utils'
import { H, ORB, W, FONT, layoutSlide } from '../lib/layout'
import { GLOSS, barPalette, barRadii, rgbStr } from '../lib/bar3d'
import { MORPH_MS } from '../lib/morph'

const pc = (v, total) => `${(v / total) * 100}%`

function salesOf(deck, slide) {
  return slide.salesId ? deck.sales.find((s) => s.id === slide.salesId) : null
}

function rgba(hex, a = 1) {
  const n = parseInt(hex, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

const ORB_BG = `radial-gradient(circle farthest-side at ${ORB.cx * 100}% ${ORB.cy * 100}%, ${ORB.stops
  .map(([o, c]) => `#${c} ${o * 100}%`)
  .join(', ')})`

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' }

// CSS transisi Morph. Elemen dengan id yang sama di slide lama dan baru bergeser/berubah ukuran
// (transition), elemen baru muncul perlahan (sv-in), elemen yang hilang memudar (sv-out).
const EASE = 'cubic-bezier(.4,0,.2,1)'
const MORPH_CSS = `
.sv-m{transition:left ${MORPH_MS}ms ${EASE},top ${MORPH_MS}ms ${EASE},width ${MORPH_MS}ms ${EASE},height ${MORPH_MS}ms ${EASE},font-size ${MORPH_MS}ms ${EASE},background-color ${MORPH_MS}ms ease,color ${MORPH_MS}ms ease,border-radius ${MORPH_MS}ms ease}
.sv-in{animation:sv-in ${MORPH_MS}ms ease both}
.sv-out{animation:sv-out ${MORPH_MS}ms ease both;pointer-events:none}
@keyframes sv-in{from{opacity:0}to{opacity:1}}
@keyframes sv-out{from{opacity:1}to{opacity:0}}
@media (prefers-reduced-motion:reduce){.sv-m{transition:none}.sv-in{animation:none}.sv-out{display:none}}
`

// Menentukan elemen apa yang digambar saat pindah slide.
// Hasil: daftar {e, cls, z}. Urutan DOM dijaga stabil (berdasarkan urutan kemunculan id) dan tumpukan
// diatur lewat z-index, supaya elemen yang sama tidak dipindah di DOM (pemindahan membatalkan transisi CSS).
function useMorph(elements, slideKey, enabled) {
  const last = useRef(elements)
  const order = useRef([])
  const [st, setSt] = useState({ key: slideKey, enter: null, leaving: [] })

  let cur = st
  if (st.key !== slideKey) {
    if (enabled) {
      const now = new Set(elements.map((e) => e.id))
      const before = new Set(last.current.map((e) => e.id))
      cur = {
        key: slideKey,
        enter: new Set([...now].filter((id) => !before.has(id))),
        leaving: last.current.filter((e) => !now.has(e.id)),
      }
    } else {
      cur = { key: slideKey, enter: null, leaving: [] }
    }
    setSt(cur)
  }

  useEffect(() => {
    last.current = elements
  })

  useEffect(() => {
    if (!st.enter && !st.leaving.length) return undefined
    const t = setTimeout(() => setSt((s) => (s === st ? { ...s, enter: null, leaving: [] } : s)), MORPH_MS + 80)
    return () => clearTimeout(t)
  }, [st])

  if (!enabled) return elements.map((e) => ({ e }))

  const byId = new Map()
  cur.leaving.forEach((e) => byId.set(e.id, { e, cls: 'sv-out', z: 0 }))
  elements.forEach((e, i) => byId.set(e.id, { e, cls: cur.enter?.has(e.id) ? 'sv-m sv-in' : 'sv-m', z: i + 1 }))
  byId.forEach((_, id) => {
    if (!order.current.includes(id)) order.current.push(id)
  })
  return order.current.filter((id) => byId.has(id)).map((id) => byId.get(id))
}

// Batang 3D halus (silinder). Resep warna dan bentuk dari bar3d.js, sama dengan gambar batang di export PPTX.
function barStyle(e, box, lite) {
  const r = barRadii(e.w, e.h)
  const radius = `${(r.top / W) * 100}cqw ${(r.top / W) * 100}cqw ${(r.bottom / W) * 100}cqw ${(r.bottom / W) * 100}cqw`
  if (e.kind === 'track') {
    return {
      ...box,
      boxSizing: 'border-box',
      borderRadius: radius,
      background: 'rgba(20, 60, 45, 0.09)',
      border: '1px solid rgba(255, 255, 255, 0.8)',
      boxShadow: lite ? undefined : 'inset 0 0.25cqw 0.55cqw rgba(0, 0, 0, 0.16), inset 0.15cqw 0 0.35cqw rgba(0, 0, 0, 0.07)',
    }
  }
  const p = barPalette(e.color)
  const body = `linear-gradient(90deg, ${p.stops.map(([o, k]) => `${rgbStr(p[k])} ${o * 100}%`).join(', ')})`
  const gloss = `linear-gradient(90deg, ${GLOSS.map(([o, a]) => `rgba(255, 255, 255, ${a}) ${o * 100}%`).join(', ')})`
  return {
    ...box,
    borderRadius: radius,
    background: `${gloss}, ${body}`,
    opacity: e.kind === 'flat' ? 0.8 : undefined,
    boxShadow: lite ? undefined : '0 0.45cqw 1.1cqw rgba(15, 40, 30, 0.28)',
  }
}

function renderEl(e, lite, cls, z) {
  const box = {
    position: 'absolute',
    left: pc(e.x, W),
    top: pc(e.y, H),
    width: pc(e.w, W),
    height: pc(e.h, H),
    ...(z != null ? { zIndex: z } : {}),
  }

  if (e.type === 'orb') {
    return <div key={e.id} className={cls} style={{ ...box, borderRadius: '50%', background: ORB_BG }} />
  }

  if (e.type === 'bar') {
    return <div key={e.id} className={cls} style={barStyle(e, box, lite)} />
  }

  if (e.type === 'photo') {
    return (
      <img
        key={e.id}
        className={cls}
        src={e.src}
        alt=""
        draggable={false}
        decoding="async"
        style={{ ...box, objectFit: 'contain', objectPosition: 'center bottom', pointerEvents: 'none', userSelect: 'none' }}
      />
    )
  }

  if (e.type === 'rect') {
    return (
      <div
        key={e.id}
        className={cls}
        style={{
          ...box,
          boxSizing: 'border-box',
          background: rgba(e.fill, e.alpha ?? 1),
          border: e.line ? `1px solid ${rgba(e.line, e.lineAlpha ?? 1)}` : undefined,
          borderRadius: e.radius ? `${(e.radius / W) * 100}cqw` : 0,
          boxShadow: e.shadow && !lite ? '0 0.8cqw 2.4cqw rgba(20, 70, 45, 0.10)' : undefined,
          backdropFilter: e.blur && !lite ? 'blur(1.1cqw)' : undefined,
          WebkitBackdropFilter: e.blur && !lite ? 'blur(1.1cqw)' : undefined,
        }}
      />
    )
  }

  const content = e.runs
    ? e.runs.map((r, k) => (
        <span key={k} style={{ color: `#${r.color}`, fontWeight: r.bold ? 700 : 400 }}>
          {r.text}
          {r.br && <br />}
        </span>
      ))
    : e.text
  return (
    <div
      key={e.id}
      className={cls}
      style={{
        ...box,
        display: 'flex',
        alignItems: e.valign === 'middle' ? 'center' : 'flex-start',
        justifyContent: JUSTIFY[e.align || 'left'],
        fontSize: `${(e.size / 960) * 100}cqw`,
        lineHeight: 1.2,
        color: `#${e.color}`,
        fontWeight: e.bold ? 700 : 400,
        overflow: 'hidden',
      }}
    >
      <div style={{ width: '100%', textAlign: e.align || 'left', whiteSpace: 'pre-wrap' }}>{content}</div>
    </div>
  )
}

// Menggambar elemen dari layout.js dengan satuan relatif terhadap lebar slide (cqw),
// jadi tampilan sama di thumbnail, kanvas, dan layar penuh.
// lite = thumbnail: tanpa blur latar, bayangan, dan animasi Morph agar daftar slide tetap ringan.
// Selain thumbnail, pindah slide memakai transisi Morph (elemen dengan id sama bergeser halus).
function SlideViewBase({ slide, deck, className, lite = false }) {
  const { bg, elements } = layoutSlide(slide, deck)
  const items = useMorph(elements, slide.key, !lite)
  return (
    <div
      className={cn('relative aspect-video w-full overflow-hidden', className)}
      style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: FONT }}
    >
      {!lite && <style>{MORPH_CSS}</style>}
      {items.map((it) => renderEl(it.e, lite, it.cls, it.z))}
    </div>
  )
}

export const SlideView = memo(
  SlideViewBase,
  (a, b) =>
    a.slide.key === b.slide.key &&
    a.slide.no === b.slide.no &&
    a.className === b.className &&
    a.lite === b.lite &&
    salesOf(a.deck, a.slide) === salesOf(b.deck, b.slide) &&
    // sampul memuat total semua sales, jadi ikut berubah bila data sales mana pun berubah
    (a.slide.kind !== 'cover' || a.deck.sales === b.deck.sales) &&
    a.deck.cover === b.deck.cover &&
    a.deck.closing === b.deck.closing &&
    a.deck.range === b.deck.range &&
    a.deck.photos === b.deck.photos,
)
