// Memperkecil foto dari HP (beberapa MB) menjadi JPEG sekitar 60 sampai 150 KB, ukuran yang sama dengan foto canvasing
// yang sudah ada, sebelum dikirim ke database. Dicoba dari ukuran terbesar; bila hasilnya masih terlalu besar,
// dicoba lagi lebih kecil. Latar putih menggantikan transparansi (PNG).
const STEPS = [
  [900, 0.72],
  [720, 0.65],
  [560, 0.6],
]
const MAX_CHARS = 220000

function load(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('Foto tidak bisa dibaca. Coba foto lain.'))
    }
    img.src = url
  })
}

export async function fotoKeDataUrl(file) {
  if (!file || !String(file.type).startsWith('image/')) throw new Error('Pilih berkas gambar (foto).')
  const img = await load(file)
  const sw = img.naturalWidth
  const sh = img.naturalHeight
  if (!sw || !sh) throw new Error('Foto tidak bisa dibaca. Coba foto lain.')
  let out = ''
  for (const [side, quality] of STEPS) {
    const k = Math.min(1, side / Math.max(sw, sh))
    const w = Math.max(1, Math.round(sw * k))
    const h = Math.max(1, Math.round(sh * k))
    const cv = document.createElement('canvas')
    cv.width = w
    cv.height = h
    const g = cv.getContext('2d')
    g.fillStyle = '#fff'
    g.fillRect(0, 0, w, h)
    g.drawImage(img, 0, 0, w, h)
    out = cv.toDataURL('image/jpeg', quality)
    if (out.length <= MAX_CHARS) break
  }
  if (!out.startsWith('data:image/')) throw new Error('Foto tidak bisa diproses. Coba foto lain.')
  return out
}
