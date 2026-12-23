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
// Jeda animasi slide Rencana (ms): dipakai web dan export PPTX supaya urutannya sama.
export const PLAN_ANIM = { first: 500, rencana: 1000, saran: 1200, gap: 900, fade: 450, pantunJeda: 12000 }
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
  // Urut dari pesan terpanjang; yang sama panjang tetap mengikuti urutan sales di deck; "Belum ada rencana" paling akhir.
  const list = []
  for (const s of sales || []) {
    const name = String(s.name || '').trim()
    const m = real.find((x) => key(x.sales) === key(name))
    if (m) used.add(m)
    list.push({ id: m ? m.id : `kosong-${s.id}`, name, teks: m ? String(m.teks) : PLAN_EMPTY, empty: !m })
  }
  for (const m of real) if (!used.has(m)) list.push({ id: m.id, name: String(m.sales || '').trim() || 'Sales', teks: String(m.teks), empty: false })
  list.sort((a, b) => (a.empty - b.empty) || (b.teks.length - a.teks.length))
  for (const r of list) push(r.id, r.name, r.teks)
  planCache = { rencana, sales, out }
  return out
}

// ---- Slide Rencana: semua sales dalam satu halaman ----
const norm = (v) => String(v || '').trim().toLowerCase()

// Gelembung untuk slide Rencana: satu per sales (urutan, jam, dan "Belum ada rencana" dari planMessages).
// Pesan ditampilkan utuh (tidak dipotong), berapa pun panjangnya; batas 100 huruf hanya berlaku di kotak input.
// Hasil disimpan per daftar pesan supaya identitas array stabil dan animasi tidak mengulang.
const itemCache = new WeakMap()
export function planItems(deck) {
  const msgs = deck?.planExpanded ? deck.rencana : planMessages(deck)
  if (!Array.isArray(msgs)) return []
  if (itemCache.has(msgs)) return itemCache.get(msgs)
  const rows = chatRows(msgs).map((r) => ({
    ...r,
    empty: String(r.id).startsWith('kosong-') || r.teks === PLAN_EMPTY,
  }))
  itemCache.set(msgs, rows)
  return rows
}

// Ukuran gelembung (inci) untuk skala huruf s dan lebar kolom colW; dipakai web dan PPTX.
export function bubbleMetrics(items, colW, s) {
  // Tanpa avatar (panel saran): gelembung memakai seluruh lebar kolom.
  const bare = items.length > 0 && items.every((r) => r.noAvatar)
  const av = bare ? 0 : Math.max(0.3, 0.46 * s)
  const bubbleW = bare ? colW : colW - av - 0.12
  // Tiap gelembung boleh punya ukuran huruf sendiri (r.sz dalam pt, diatur admin lewat Atur tampilan): skala, avatar, lebar
  // gelembung, dan tinggi dihitung per gelembung. Tanpa r.sz semuanya memakai skala umum s.
  const ss = items.map((r) => (r.sz ? r.sz / 16 : s))
  const avs = ss.map((si) => (bare ? 0 : Math.max(0.3, 0.46 * si)))
  const bws = ss.map((si, i) => (bare ? colW : colW - avs[i] - 0.12))
  // Lebar huruf rata-rata sekitar 0,1 inci per skala (dipakai 0,112 sebagai pengaman); baris dipotong per kata seperti di browser (bukan per huruf).
  const hs = items.map((r, i) => {
    const si = ss[i]
    const inner = bws[i] - 0.4 * si
    const cpl = Math.max(8, Math.floor(inner / (0.112 * si)))
    const countLines = (para) => {
      let lines = 1
      let len = 0
      for (const w of para.split(' ')) {
        let wl = w.length
        while (wl > cpl) {
          if (len > 0) lines++
          lines += Math.floor((wl - 1) / cpl)
          wl = ((wl - 1) % cpl) + 1
          len = 0
        }
        if (len === 0) len = wl
        else if (len + 1 + wl <= cpl) len += 1 + wl
        else {
          lines++
          len = wl
        }
      }
      return lines
    }
    const lines = String(r.teks).split('\n').reduce((x, l) => x + countLines(l), 0)
    return Math.max(avs[i], (0.17 + (r.noName ? 0.15 : 0.23)) * si + lines * 0.29 * si)
  })
  return { s, av, bubbleW, hs, ss, avs, bws, rowGap: 0.14 * s }
}

// Kotak tiap gelembung (inci) dalam sebuah elemen chat, untuk dipilih satu per satu di mode Atur tampilan.
export function bubbleRects(e) {
  const g = e?.grid
  if (!g || g.scroll || !g.cols) return []
  const out = []
  g.cols.forEach((idx, c) => {
    const x = e.x + c * (g.colW + g.gap)
    let y = e.y
    for (const i of idx) {
      const r = e.items[i]
      out.push({ id: r.id, i, x: x + (r.dx || 0), y: y + (r.dy || 0), w: g.colW, h: g.hs[i], dx: r.dx || 0, dy: r.dy || 0, sales: r.sales, pt: Math.round(16 * (g.ss?.[i] ?? g.s)) })
      y += g.hs[i] + g.rowGap
    }
  })
  return out
}

// Pembagian kolom dan skala huruf supaya semua gelembung muat utuh di kotak (inci). Dipakai web dan PPTX.
// Kolom diisi berurutan dari atas ke bawah; titik potong dipilih agar kolom tertinggi serendah mungkin (pesan panjang
// tidak membuat satu kolom penuh sebelah). Skala s mengecil dari 0,99 sampai 0,4 hingga semuanya muat.
function splitColumns(hs, rowGap, ncol) {
  const n = hs.length
  const hh = (i, j) => {
    let t = 0
    for (let k = i; k < j; k++) t += hs[k]
    return t + Math.max(0, j - i - 1) * rowGap
  }
  const memo = new Map()
  const best = (i, k) => {
    const key = `${i}:${k}`
    if (memo.has(key)) return memo.get(key)
    let out
    if (k === 1) out = { h: hh(i, n), cuts: [n] }
    else {
      out = { h: Infinity, cuts: [] }
      for (let j = i + 1; j <= n - (k - 1); j++) {
        const rest = best(j, k - 1)
        const h = Math.max(hh(i, j), rest.h)
        if (h < out.h - 1e-9) out = { h, cuts: [j, ...rest.cuts] }
      }
    }
    memo.set(key, out)
    return out
  }
  const k = Math.max(1, Math.min(ncol, n))
  const r = best(0, k)
  const cols = []
  let from = 0
  for (const c of r.cuts) {
    cols.push(Array.from({ length: c - from }, (_, x) => from + x))
    from = c
  }
  return { cols, maxH: r.h }
}

// maxS = skala terbesar yang dicoba (1 = huruf bubble 16 pt); admin bisa menaikkannya lewat pengaturan font.
export function planGrid(items, boxW = 11.29, boxH = 4.76, forceS = null, forceCols = 0, maxS = 0.99) {
  const n = items.length
  const narrow = boxW < 8
  let ncol = narrow ? (n <= 4 ? 1 : n <= 16 ? 2 : 3) : n <= 3 ? 1 : n <= 6 ? 2 : n <= 15 ? 3 : 4
  const gap = narrow ? 0.18 : 0.25
  if (forceCols) ncol = forceCols
  const colW = (boxW - (ncol - 1) * gap) / ncol
  const geo = (s) => {
    const m = bubbleMetrics(items, colW, s)
    const { cols, maxH } = splitColumns(m.hs, m.rowGap, ncol)
    return { ...m, cols, fit: maxH <= boxH * 0.9 }
  }
  if (forceS) return { colW, gap, boxH, ...geo(forceS) }
  let g = geo(maxS)
  for (let k = Math.round(maxS * 100) - 1; k >= 40 && !g.fit; k--) g = geo(k / 100)
  return { colW, gap, boxH, ...g }
}

// ---- Chat "Masukan dan saran" (kiri): percakapan saran tentang waktu izin keluar yang terbatas ----
// Tiap sales punya kalimat sendiri (maksimal 75 huruf); sales yang tidak ada di daftar memakai kalimat umum bergiliran.
// Ubah kalimatnya di sini; kuncinya nama sales dalam huruf kecil.
// Masukan dan saran: empat poin saja (bukan per sales) yang menyampaikan permohonan agar izin keluar 20 menit ditinjau kembali.
const SARAN_POIN = [
  'Mohon maaf Pak Agung, Bu HRD, kami ingin menyampaikan masukan soal izin keluar 20 menit',
  'Antre makan, hujan, atau macet sering membuat 20 menit terasa mepet dan kami telat kembali',
  'Kami tetap gantian jaga toko, jadi pelanggan tetap terlayani saat kami keluar',
  'Mohon dipertimbangkan, kalau berkenan waktunya ditambah dulu jadi 30 menit. Terima kasih Pak, Bu',
]
export function saranItems(sales) {
  if (!(Array.isArray(sales) && sales.some((sl) => norm(sl?.name)))) return []
  return SARAN_POIN.map((teks, i) => ({ id: `saran-${i + 1}`, sales: 'Saran', teks, time: `16:0${i}`, noName: true, noAvatar: true }))
}
