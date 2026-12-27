// Foto sales: hanya PNG berlatar transparan. Dikecilkan (sisi terpanjang maks. 700 px) supaya data bersama tidak membengkak.
const MAX_SIDE = 700
const MAX_CHARS = 700000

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

export async function readPhotoFile(file) {
  if (!file) return null
  if (file.type !== 'image/png') throw new Error('File harus PNG berlatar transparan.')
  const url = URL.createObjectURL(file)
  try {
    const img = await loadImg(url)
    let side = MAX_SIDE
    let c = draw(img, side)
    if (!hasAlpha(c)) throw new Error('Latar foto ini tidak transparan. Hapus latarnya dulu, lalu unggah lagi sebagai PNG.')
    let out = c.toDataURL('image/png')
    while (out.length > MAX_CHARS && side > 300) {
      side -= 100
      c = draw(img, side)
      out = c.toDataURL('image/png')
    }
    return out
  } finally {
    URL.revokeObjectURL(url)
  }
}

// Balik kiri-kanan (cermin). Ukuran asli dipertahankan.
export async function mirrorPhoto(src) {
  const img = await loadImg(src)
  return draw(img, Math.max(img.naturalWidth, img.naturalHeight), true).toDataURL('image/png')
}
