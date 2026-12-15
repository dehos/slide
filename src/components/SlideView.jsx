import { memo } from 'react'
import { cn } from '../lib/utils'
import { H, W, FONT, layoutSlide } from '../lib/layout'

const pc = (v, total) => `${(v / total) * 100}%`

function salesOf(deck, slide) {
  return slide.salesId ? deck.sales.find((s) => s.id === slide.salesId) : null
}

// Menggambar elemen dari layout.js dengan satuan relatif terhadap lebar slide (cqw),
// jadi tampilan sama di thumbnail, kanvas, dan layar penuh.
function SlideViewBase({ slide, deck, className }) {
  const { bg, elements } = layoutSlide(slide, deck)
  return (
    <div
      className={cn('relative aspect-video w-full overflow-hidden', className)}
      style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: FONT }}
    >
      {elements.map((e) => {
        const box = { position: 'absolute', left: pc(e.x, W), top: pc(e.y, H), width: pc(e.w, W), height: pc(e.h, H) }
        if (e.type === 'rect') {
          return (
            <div
              key={e.id}
              style={{
                ...box,
                boxSizing: 'border-box',
                background: `#${e.fill}`,
                border: e.line ? `1px solid #${e.line}` : undefined,
                borderRadius: e.radius ? `${(e.radius / W) * 100}cqw` : 0,
              }}
            />
          )
        }
        return (
          <div
            key={e.id}
            style={{
              ...box,
              fontSize: `${(e.size / 960) * 100}cqw`,
              lineHeight: 1.2,
              color: `#${e.color}`,
              fontWeight: e.bold ? 700 : 400,
              textAlign: e.align || 'left',
              whiteSpace: 'pre-wrap',
              overflow: 'hidden',
            }}
          >
            {e.text}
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
    a.className === b.className &&
    salesOf(a.deck, a.slide) === salesOf(b.deck, b.slide) &&
    a.deck.cover === b.deck.cover &&
    a.deck.closing === b.deck.closing &&
    a.deck.range === b.deck.range,
)
