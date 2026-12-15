import { buildSlides } from './deckModel'
import { FONT, H, W, layoutSlide } from './layout'

// Export memakai daftar elemen yang sama dengan renderer web (layout.js).
// Hasilnya objek asli PowerPoint (kotak dan teks), bukan screenshot.
export async function exportPptx(deck) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'WIDE', width: W, height: H })
  pptx.layout = 'WIDE'
  pptx.title = deck.cover?.title || 'Presentasi'

  for (const slide of buildSlides(deck)) {
    const { bg, elements } = layoutSlide(slide, deck)
    const sl = pptx.addSlide()
    sl.background = { color: bg }
    const notes = []
    for (const e of elements) {
      if (e.type === 'rect') {
        sl.addShape(e.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fill: { color: e.fill },
          line: e.line ? { color: e.line, width: 0.75 } : { type: 'none' },
          ...(e.radius ? { rectRadius: e.radius } : {}),
          objectName: e.id,
        })
      } else if (e.text) {
        sl.addText(e.text, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fontFace: FONT,
          fontSize: e.size,
          color: e.color,
          bold: !!e.bold,
          align: e.align || 'left',
          valign: 'top',
          margin: 0,
          fit: 'none',
          objectName: e.id,
        })
        notes.push(e.text)
      }
    }
    sl.addNotes(notes.join('\n'))
  }

  const stamp = new Date().toISOString().slice(0, 10)
  await pptx.writeFile({ fileName: `presentasi-${stamp}.pptx` })
}
