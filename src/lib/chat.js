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

// Jeda sebelum pesan berikutnya muncul: sebanding dengan panjang pesan yang baru tampil, supaya penonton sempat membaca.
// Pesan singkat cepat berlalu (paling cepat 0,9 detik); pesan panjang ditahan lebih lama:
// 0,6 detik ditambah 40 milidetik per huruf, paling lama 20 detik. Contoh: 17 huruf = 1,3 detik, 65 huruf = 3,2 detik, 375 huruf = 15,6 detik.
export const chatDelay = (row) => Math.min(20000, Math.max(900, 600 + 40 * String(row?.teks || '').length))

// Slide Rencana menampilkan SEMUA sales, urut sesuai daftar sales di deck. Sales yang belum menulis tampil dengan
// "Belum ada rencana". Jam disusun mulai 16.00 mengikuti pola chat Masukan Sales: tiap pesan satu menit setelah pesan
// sebelumnya, ditambah satu menit per 100 huruf (maksimal tiga menit) karena pesan panjang lebih lama diketik.
// Hari mengikuti tanggal pesan asli pertama (atau hari ini bila belum ada). Hasilnya disimpan selama data rencana
// dan daftar sales tidak berganti, supaya animasi chat di web tidak mengulang dari awal tiap tampilan dirender ulang.
export const PLAN_EMPTY = 'Belum ada rencana'
let planCache = null
export function planMessages(deck) {
  const rencana = deck?.rencana
  const sales = deck?.sales
  if (planCache && planCache.rencana === rencana && planCache.sales === sales) return planCache.out
  const key = (v) => String(v || '').trim().toLowerCase()
  const real = (Array.isArray(rencana) ? rencana : []).filter((m) => String(m?.teks ?? '').trim())
  const first = real.length ? new Date(real[0].at) : new Date()
  const day = Number.isNaN(first.getTime()) ? new Date() : first
  let min = 16 * 60
  const used = new Set()
  const out = []
  const push = (id, name, teks) => {
    const at = new Date(day.getFullYear(), day.getMonth(), day.getDate(), Math.floor(min / 60), min % 60)
    out.push({ id, sales: name, teks, at: at.toISOString() })
    min += 1 + Math.min(3, Math.floor(teks.length / 100))
  }
  for (const s of sales || []) {
    const name = String(s.name || '').trim()
    const m = real.find((x) => key(x.sales) === key(name))
    if (m) used.add(m)
    push(m ? m.id : `kosong-${s.id}`, name, m ? String(m.teks) : PLAN_EMPTY)
  }
  for (const m of real) if (!used.has(m)) push(m.id, String(m.sales || '').trim() || 'Sales', String(m.teks))
  planCache = { rencana, sales, out }
  return out
}
