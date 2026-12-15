import { memo } from 'react'
import { cn } from '../lib/utils'
import { H, ORB, W, FONT, layoutSlide } from '../lib/layout'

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

// Menggambar elemen dari layout.js dengan satuan relatif terhadap lebar slide (cqw),
// jadi tampilan sama di thumbnail, kanvas, dan layar penuh.
// lite = thumbnail: tanpa blur latar dan bayangan agar daftar slide tetap ringan.
function SlideViewBase({ slide, deck, className, lite = false }) {
  const { bg, elements } = layoutSlide(slide, deck)
  return (
    <div
      className={cn('relative aspect-video w-full overflow-hidden', className)}
      style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: FONT }}
    >
      {elements.map((e) => {
        const box = { position: 'absolute', left: pc(e.x, W), top: pc(e.y, H), width: pc(e.w, W), height: pc(e.h, H) }

        if (e.type === 'orb') {
          return <div key={e.id} style={{ ...box, borderRadius: '50%', background: ORB_BG }} />
        }

        if (e.type === 'rect') {
          return (
            <div
              key={e.id}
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
      })}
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
    a.deck.range === b.deck.range,
)
