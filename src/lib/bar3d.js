// Resep batang 3D halus (silinder): dipakai CSS di web (SlideView) dan canvas di export PPTX (exportPptx),
// supaya tampilannya sama. Batang = gradasi horizontal gelap-terang-gelap, kilau putih tipis di sisi kiri,
// ujung atas membulat, bayangan lembut di bawah.

export function shade(hex, amt) {
  const n = parseInt(hex, 16)
  const mix = (v) => Math.round(amt < 0 ? v * (1 + amt) : v + (255 - v) * amt)
  return [mix((n >> 16) & 255), mix((n >> 8) & 255), mix(n & 255)]
}

export const rgbStr = ([r, g, b], a = 1) => `rgba(${r}, ${g}, ${b}, ${a})`

export function barPalette(hex) {
  return {
    dark: shade(hex, -0.28),
    mid: shade(hex, 0),
    light: shade(hex, 0.32),
    // [posisi 0-1, warna]
    stops: [
      [0, 'dark'],
      [0.3, 'mid'],
      [0.5, 'light'],
      [0.7, 'mid'],
      [1, 'dark'],
    ],
  }
}

// Kilau putih tipis: [posisi 0-1, alpha]
export const GLOSS = [
  [0.12, 0],
  [0.26, 0.34],
  [0.4, 0],
]

// Ruang tambahan (inci) di sekeliling gambar batang PPTX untuk bayangan.
export const BAR_PAD = { x: 0.1, top: 0.04, bottom: 0.16 }

// Radius sudut: atas membulat penuh (setengah lebar), bawah sedikit.
export const barRadii = (w, h) => ({ top: Math.min(w / 2, h), bottom: w * 0.14 })
