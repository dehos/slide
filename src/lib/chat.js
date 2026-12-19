// Pembantu slide Rencana (chat sales): warna nama, jam, pemisah hari, dan tempo munculnya pesan.
// Dipakai tampilan web (SlideView) dan tata letak PPTX (canvasSlide).

// Warna nama pengirim (cukup gelap di atas bubble putih). Satu nama selalu mendapat warna yang sama.
const NAME_COLORS = ['#1F8A70', '#C2410C', '#7C3AED', '#0E7490', '#B91C1C', '#A16207', '#1D4ED8', '#BE185D', '#15803D', '#6D28D9', '#0F766E', '#9A3412']

export function chatColor(name) {
  let h = 7
  for (const ch of String(name || '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return NAME_COLORS[h % NAME_COLORS.length]
}

// "08:46" menurut jam perangkat.
export function chatTime(at) {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return ''
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu']
const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']

function dayParts(at) {
  const d = new Date(at)
  if (Number.isNaN(d.getTime())) return null
  return { key: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, label: `${HARI[d.getDay()]}, ${d.getDate()} ${BULAN[d.getMonth()]}` }
}

// Daftar pesan yang sudah rapi: teks dibersihkan dan pesan pertama tiap hari membawa label harinya.
export function chatRows(messages) {
  const out = []
  let lastDay = null
  for (const m of Array.isArray(messages) ? messages : []) {
    const teks = String(m?.teks ?? '').replace(/\r/g, '').trim()
    if (!teks) continue
    const dp = dayParts(m.at)
    const row = { id: String(m.id ?? out.length), sales: String(m.sales || '').trim() || 'Sales', teks, time: chatTime(m.at) }
    if (dp && dp.key !== lastDay) {
      row.day = dp.label
      lastDay = dp.key
    }
    out.push(row)
  }
  return out
}

// Jeda sebelum pesan berikutnya muncul: sebanding dengan panjang pesan yang baru tampil (waktu membaca), 0,9 sampai 2,6 detik.
export const chatDelay = (row) => Math.min(2600, 900 + 28 * String(row?.teks || '').length)
