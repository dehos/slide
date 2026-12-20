// Resep batang halus: dipakai CSS di web (SlideView) dan canvas di export PPTX (exportPptx), supaya tampilannya sama.
// Sengaja tipis: gradasi cahaya lembut dari kiri (sedikit lebih terang) ke kanan (sedikit lebih gelap), kilau hampir
// tak terlihat, sudut atas sedikit membulat, bayangan tipis. Jangan ditebalkan: versi v1.12 (silinder penuh) dinilai lebay.

export function shade(hex, amt) {
  const n = parseInt(hex, 16)
  const mix = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)
  return [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)]
}

export const rgbStr = ([r, g, b], a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`

export function barPalette(hex) {
  // Gaya modern: gradasi tegak lembut (atas lebih terang), kilau tipis di kiri, cahaya berwarna di bawah batang.
  return { top: shade(hex, 0.3), bottom: shade(hex, -0.06), glow: shade(hex, -0.1) }
}

// Kilau putih sangat tipis: [posisi 0-1, alpha]
export const GLOSS = [
  [0.1, 0],
  [0.22, 0.12],
  [0.34, 0],
]

// Bayangan tipis di bawah batang (dipakai web dan canvas PPTX).
export const BAR_SHADOW = { webCss: '0 0.15cqw 0.4cqw rgba(15, 40, 30, 0.14)', blurIn: 0.05, offsetIn: 0.02, alpha: 0.14 }

// Ruang tambahan (inci) di sekeliling gambar batang PPTX untuk bayangan.
export const BAR_PAD = { x: 0.06, top: 0.02, bottom: 0.09 }

// Radius sudut: atas sedikit membulat, bawah hampir siku.
export const barRadii = (w, h) => ({ top: Math.min(w * 0.5, h), bottom: Math.min(w * 0.16, h) })

// Batang 3D ala infografis: muka depan, tutup atas (lebih terang) dan sisi kanan (lebih gelap), semuanya di dalam kotak w x h.
// Satuan titik mengikuti w dan h yang diberikan (inci di web, piksel di canvas PPTX). Warna batang selalu biru, tidak lagi
// berubah dari merah ke hijau mengikuti persen.
export const BAR_BLUE = '2563EB'
export function barFaces(w, h) {
  const d = Math.min(w * 0.22, h * 0.35)
  return {
    d,
    front: [[0, d], [w - d, d], [w - d, h], [0, h]],
    top: [[0, d], [d, 0], [w, 0], [w - d, d]],
    side: [[w - d, d], [w, 0], [w, h - d], [w - d, h]],
  }
}
export function barFaceColors(hex) {
  return { front: [shade(hex, 0.04), shade(hex, -0.1)], top: shade(hex, 0.32), side: shade(hex, -0.3) }
}
