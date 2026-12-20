// Ikon antarmuka WhatsApp untuk slide Rencana: kamera video, titik tiga, emoji, klip kertas, dan mikrofon.
// Digambar sekali ke PNG transparan (128 piksel) lewat canvas, jadi tampil sama di web dan PPTX tanpa berkas gambar.
const cache = new Map()

// Persegi membulat lewat arcTo (g.roundRect belum ada di semua peramban).
function rr(g, x, y, w, h, r) {
  g.moveTo(x + r, y)
  g.arcTo(x + w, y, x + w, y + h, r)
  g.arcTo(x + w, y + h, x, y + h, r)
  g.arcTo(x, y + h, x, y, r)
  g.arcTo(x, y, x + w, y, r)
  g.closePath()
}

const DRAW = {
  // Kamera video: badan membulat dan sudut lensa di kanan.
  video(g) {
    g.beginPath()
    rr(g, 10, 34, 72, 60, 12)
    g.fill()
    g.beginPath()
    g.moveTo(88, 58)
    g.lineTo(118, 38)
    g.lineTo(118, 90)
    g.lineTo(88, 70)
    g.closePath()
    g.fill()
  },
  // Titik tiga tegak.
  dots(g) {
    for (const y of [26, 64, 102]) {
      g.beginPath()
      g.arc(64, y, 10, 0, Math.PI * 2)
      g.fill()
    }
  },
  // Emoji tersenyum (garis).
  smile(g) {
    g.lineWidth = 8
    g.beginPath()
    g.arc(64, 64, 48, 0, Math.PI * 2)
    g.stroke()
    for (const x of [46, 82]) {
      g.beginPath()
      g.arc(x, 52, 6, 0, Math.PI * 2)
      g.fill()
    }
    g.beginPath()
    g.arc(64, 68, 28, 0.25 * Math.PI, 0.75 * Math.PI)
    g.stroke()
  },
  // Klip kertas, dimiringkan.
  clip(g) {
    g.lineWidth = 8
    g.translate(64, 64)
    g.rotate(0.75)
    g.beginPath()
    g.moveTo(22, -26)
    g.lineTo(22, 34)
    g.arc(0, 34, 22, 0, Math.PI)
    g.lineTo(-22, -34)
    g.arc(-6, -34, 16, Math.PI, 0)
    g.lineTo(10, 26)
    g.stroke()
  },
  // Mikrofon.
  mic(g) {
    g.beginPath()
    rr(g, 48, 10, 32, 62, 16)
    g.fill()
    g.lineWidth = 8
    g.beginPath()
    g.arc(64, 62, 30, 0, Math.PI)
    g.stroke()
    g.beginPath()
    g.moveTo(64, 94)
    g.lineTo(64, 114)
    g.moveTo(44, 114)
    g.lineTo(84, 114)
    g.stroke()
  },
}

export function waIcon(name, color = 'FFFFFF') {
  const key = `${name}|${color}`
  if (cache.has(key)) return cache.get(key)
  const cv = document.createElement('canvas')
  cv.width = 128
  cv.height = 128
  const g = cv.getContext('2d')
  g.fillStyle = `#${color}`
  g.strokeStyle = `#${color}`
  g.lineCap = 'round'
  g.lineJoin = 'round'
  DRAW[name](g)
  const src = cv.toDataURL('image/png')
  cache.set(key, src)
  return src
}
