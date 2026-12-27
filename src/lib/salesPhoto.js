// Foto sales: hanya PNG berlatar transparan. Disamakan dengan foto lama: ruang kosong dipotong, tinggi 440 px,
// dan 20% bagian bawah memudar bertahap sampai tembus pandang.
export const PHOTO_H = 440
const FADE_FROM = 0.795
const loadImg = (src) =>
  new Promise((res, rej) => {
    const img = new Image()
    img.onload = () => res(img)
    img.onerror = () => rej(new Error('Gambar tidak bisa dibaca.'))
    img.src = src
  })

function draw(img, side, mirror) {
  const k = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(img.naturalWidth * k))
  c.height = Math.max(1, Math.round(img.naturalHeight * k))
  const g = c.getContext('2d')
  if (mirror) {
    g.translate(c.width, 0)
    g.scale(-1, 1)
  }
  g.drawImage(img, 0, 0, c.width, c.height)
  return c
}

const hasAlpha = (c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let n = 0
  for (let i = 3; i < d.length; i += 4) if (d[i] < 16) n++
  // Minimal 1% piksel tembus pandang: PNG biasa dengan latar penuh ditolak.
  return n > d.length / 4 / 100
}

// Kotak terkecil yang berisi gambar (piksel yang tidak tembus pandang).
function bounds(c) {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data
  let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1
  for (let y = 0; y < c.height; y++)
    for (let x = 0; x < c.width; x++)
      if (d[(y * c.width + x) * 4 + 3] > 20) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 }
}

export async function tidyPhoto(src) {
  const img = await loadImg(src)
  const big = draw(img, 1600)
  const bb = bounds(big)
  if (!bb) throw new Error('Gambar kosong.')
  const c = document.createElement('canvas')
  c.height = PHOTO_H
  c.width = Math.max(1, Math.round((bb.w * PHOTO_H) / bb.h))
  const g = c.getContext('2d')
  g.imageSmoothingQuality = 'high'
  g.drawImage(big, bb.x, bb.y, bb.w, bb.h, 0, 0, c.width, c.height)
  // Bila bagian bawah sudah memudar, jangan dipudarkan dua kali.
  const row = g.getImageData(0, Math.round(PHOTO_H * 0.97), c.width, 1).data
  let max = 0
  for (let i = 3; i < row.length; i += 4) max = Math.max(max, row[i])
  if (max > 128) {
    const fade = g.createLinearGradient(0, PHOTO_H * FADE_FROM, 0, PHOTO_H)
    fade.addColorStop(0, 'rgba(0,0,0,1)')
    fade.addColorStop(1, 'rgba(0,0,0,0)')
    g.globalCompositeOperation = 'destination-in'
    g.fillStyle = fade
    g.fillRect(0, 0, c.width, PHOTO_H)
  }
  return c.toDataURL('image/png')
}

// True bila foto belum mengikuti ukuran foto lama.
export async function needsTidy(src) {
  return (await loadImg(src)).naturalHeight !== PHOTO_H
}

export async function readPhotoFile(file) {
  if (!file) return null
  if (file.type !== 'image/png') throw new Error('File harus PNG berlatar transparan.')
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImg(url)
    if (!hasAlpha(draw(img, 700))) throw new Error('Latar foto ini tidak transparan. Hapus latarnya dulu, lalu unggah lagi sebagai PNG.')
    return await tidyPhoto(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Balik kiri-kanan (cermin). Ukuran asli dipertahankan.
export async function mirrorPhoto(src) {
  const img = await loadImg(src)
  return draw(img, Math.max(img.naturalWidth, img.naturalHeight), true).toDataURL('image/png')
}
