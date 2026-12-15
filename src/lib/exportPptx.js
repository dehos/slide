import { buildSlides } from './deckModel'
import { FONT, H, ORB, W, layoutSlide } from './layout'

// Export memakai daftar elemen yang sama dengan renderer web (layout.js).
// Hasilnya objek asli PowerPoint (kotak dan teks), bukan screenshot:
// - kartu kaca = bentuk dengan isian transparan + bayangan (blur latar tidak ada di PowerPoint)
// - bola hijau = gambar PNG dengan gradasi yang sama dengan di web (PowerPoint library tidak punya gradasi bentuk)
// - judul dua warna = teks asli dengan beberapa warna, tetap bisa diedit

let orbCache = null
function orbData() {
  if (orbCache) return orbCache
  const s = 256
  const cv = document.createElement('canvas')
  cv.width = s
  cv.height = s
  const g = cv.getContext('2d')
  const grad = g.createRadialGradient(ORB.cx * s, ORB.cy * s, 0, ORB.cx * s, ORB.cy * s, ORB.r * s)
  ORB.stops.forEach(([o, c]) => grad.addColorStop(o, `#${c}`))
  g.beginPath()
  g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2)
  g.closePath()
  g.fillStyle = grad
  g.fill()
  // pptxgenjs menerima "image/png;base64,..." tanpa awalan "data:"
  orbCache = cv.toDataURL('image/png').replace(/^data:/, '')
  return orbCache
}

const transparency = (alpha) => Math.round((1 - (alpha ?? 1)) * 100)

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
      if (e.type === 'orb') {
        sl.addImage({ data: orbData(), x: e.x, y: e.y, w: e.w, h: e.h, objectName: e.id })
      } else if (e.type === 'rect') {
        const circle = e.radius && Math.abs(e.w - e.h) < 0.001 && e.radius >= e.w / 2 - 0.001
        const shape = circle ? pptx.ShapeType.ellipse : e.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect
        sl.addShape(shape, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fill: { color: e.fill, transparency: transparency(e.alpha) },
          line: e.line
            ? { color: e.line, width: 0.75, transparency: transparency(e.lineAlpha) }
            : { type: 'none' },
          ...(e.radius && !circle ? { rectRadius: e.radius } : {}),
          ...(e.shadow
            ? { shadow: { type: 'outer', color: '144630', opacity: 0.14, blur: 14, offset: 4, angle: 90 } }
            : {}),
          objectName: e.id,
        })
      } else if (e.text) {
        const content = e.runs
          ? e.runs.map((r) => ({
              text: r.text,
              options: { color: r.color, bold: !!r.bold, breakLine: !!r.br },
            }))
          : e.text
        sl.addText(content, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fontFace: FONT,
          fontSize: e.size,
          color: e.color,
          bold: !!e.bold,
          align: e.align || 'left',
          valign: e.valign === 'middle' ? 'middle' : 'top',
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
