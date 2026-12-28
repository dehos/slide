import { brandOff, cell, monthLabel as monthLabelY, monthsInRange, overall, rupiah, summarize, toNum } from './deckModel'
import { KREDIT, kreditIcon } from './kreditLogo'
import { BAR_BLUE } from './bar3d'
// Slide tidak menampilkan tahun pada label bulan.
const monthLabel = (key) => monthLabelY(key, false)

// Satu-satunya sumber tata letak slide. Satuan: inci pada kanvas 13,333 x 7,5.
// Renderer web (SlideView) dan export PPTX (exportPptx) sama-sama membaca daftar elemen ini.
//
// TEMA: Glassmorphism. Latar abu muda, kartu kaca putih tembus pandang, bola hijau bergradasi
// terpotong di tepi slide, judul dua warna (gelap + hijau), angka statistik hijau besar,
// tombol panah bulat, logo kecil kiri atas, nomor halaman kanan bawah.
//
// Jenis elemen:
//   rect : fill, alpha (0-1), line, lineAlpha, radius (inci), shadow, blur (blur latar, hanya web)
//   text : text atau runs[{text,color,bold,br}], size (pt), color, bold, align, valign ('top'|'middle')
//   orb  : bola hijau bergradasi (w = h)
//   photo: foto (data URL PNG/JPEG) dengan rasio asli; digambar sebelum kartu kaca agar bisa tertutup kartu
//   bar  : batang halus (lihat bar3d.js). kind: 'solid' (berwarna), 'flat' (abu, tanpa target), 'track' (jalur target, cekung tipis)
export const W = 13.333
export const H = 7.5
export const FONT = 'Aptos'

export const C = {
  bg: 'EEEEEE',
  ink: '2B302D',
  muted: '6E7570',
  green: '18B56E',
  deep: '0B7A52',
  track: 'D9E0DB',
  warn: 'E8A33D',
  bad: 'D9534F',
}

// Gradasi bola: dipakai CSS (web) dan canvas (PNG untuk PPTX) supaya tampilannya sama.
export const ORB = {
  stops: [
    [0, 'CDF79A'],
    [0.42, '22C070'],
    [1, '0A7A52'],
  ],
  cx: 0.35,
  cy: 0.3,
  r: 0.7,
}

const rect = (id, x, y, w, h, o = {}) => ({ type: 'rect', id, x, y, w, h, ...o })
const text = (id, x, y, w, h, t, o = {}) => ({ type: 'text', id, x, y, w, h, text: t, ...o })
const runsText = (id, x, y, w, h, runs, o = {}) => ({
  type: 'text',
  id,
  x,
  y,
  w,
  h,
  runs,
  text: runs.map((r) => r.text).join(''),
  ...o,
})
const orb = (id, x, y, d) => ({ type: 'orb', id, x, y, w: d, h: d })
const photo = (id, x, y, w, h, src) => ({ type: 'photo', id, x, y, w, h, src })
const bar = (id, x, y, w, h, kind, color) => ({ type: 'bar', id, x, y, w, h, kind, color })

const glass = (id, x, y, w, h, radius = 0.25, o = {}) =>
  rect(id, x, y, w, h, { fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius, shadow: true, blur: true, ...o })

const arrowBtn = (id, x, y, d = 0.38) => [
  rect(`${id}-c`, x, y, d, d, { fill: 'FFFFFF', alpha: 0.95, radius: d / 2, shadow: true }),
  text(`${id}-a`, x, y, d, d, '→', { size: 12, bold: true, color: C.green, align: 'center', valign: 'middle' }),
]

// ===== Warna persen capaian: merah (0%) lewat kuning ke hijau (100%), mulus. Di atas 100% hijau tua (teal). =====
function hslHex(h, s, l) {
  const sat = s / 100
  const lig = l / 100
  const k = (n) => (n + h / 30) % 12
  const a = sat * Math.min(lig, 1 - lig)
  const f = (n) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)))
  const x = (v) => Math.round(v * 255).toString(16).padStart(2, '0')
  return `${x(f(0))}${x(f(8))}${x(f(4))}`.toUpperCase()
}
const clamp01 = (p) => Math.max(0, Math.min(p, 1))
// "Lewat target" mengikuti angka yang tampil (dibulatkan), supaya 100,3% tidak tampil sebagai "100% ▲".
const isOver = (p) => Math.round(p * 100) > 100
// untuk teks angka
function pctTone(p) {
  return isOver(p) ? hslHex(160, 70, 30) : hslHex(clamp01(p) * 120, 68, 36)
}
// untuk batang dan bar (sedikit lebih terang)
function pctFill() {
  return BAR_BLUE // batang selalu biru (tidak lagi merah sampai hijau)
}
// untuk pil: latar sangat muda + teks gelap dengan hue sama
function pctPill(p) {
  if (isOver(p)) return { fill: hslHex(160, 45, 92), ink: hslHex(160, 70, 20) }
  const h = clamp01(p) * 120
  return { fill: hslHex(h, 65, 93), ink: hslHex(h, 80, 17) }
}

const shortMonth = (key) => monthLabel(key).split(' ')[0]

function rangeLabel(range) {
  const ms = monthsInRange(range?.from, range?.to)
  if (!ms.length) return ''
  return ms.length === 1 ? monthLabel(ms[0]) : `${monthLabel(ms[0])} – ${monthLabel(ms[ms.length - 1])}`
}

// Angka ringkas untuk grafik: 245 jt, 1,25 M (miliar), 800 rb.
function dec(n, d) {
  let s = n.toFixed(d)
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '')
  return s.replace('.', ',')
}
export function compact(n) {
  if (n == null) return '—'
  const a = Math.abs(n)
  if (a >= 1e9) return `${dec(n / 1e9, a >= 1e10 ? 1 : 2)} M`
  if (a >= 1e6) return `${dec(n / 1e6, a >= 1e8 ? 0 : 1)} jt`
  if (a >= 1e3) return `${dec(n / 1e3, 0)} rb`
  return String(Math.round(n))
}

// Rasio lebar/tinggi gambar dari header PNG (24 byte pertama), supaya foto tidak gepeng. Cadangan 0,75.
function imageAspect(src) {
  try {
    const i = src.indexOf(',')
    const bin = atob(src.slice(i + 1, i + 33))
    if (bin.charCodeAt(1) === 0x50 && bin.charCodeAt(2) === 0x4e && bin.charCodeAt(3) === 0x47) {
      const rd = (o) =>
        ((bin.charCodeAt(o) << 24) | (bin.charCodeAt(o + 1) << 16) | (bin.charCodeAt(o + 2) << 8) | bin.charCodeAt(o + 3)) >>> 0
      const w = rd(16)
      const h = rd(20)
      if (w > 0 && h > 0) return w / h
    }
  } catch {
    /* pakai cadangan */
  }
  return 0.75
}

// Judul dua warna: semua kata kecuali yang terakhir gelap, kata terakhir hijau.
function twoTone(t, br = false) {
  const words = String(t || '').trim().split(/\s+/).filter(Boolean)
  if (!words.length) return []
  if (words.length === 1) return [{ text: words[0], color: C.green, bold: true }]
  const head = words.slice(0, -1).join(' ')
  const last = words[words.length - 1]
  return br
    ? [
        { text: head, color: C.ink, bold: true, br: true },
        { text: last, color: C.green, bold: true },
      ]
    : [
        { text: `${head} `, color: C.ink, bold: true },
        { text: last, color: C.green, bold: true },
      ]
}

// Posisi bola hijau (x, y, diameter) berganti per slide agar tidak monoton; selalu di tepi, jauh dari judul.
const ORB_SETS = [
  [[-0.9, 5.4, 2.6], [12.3, -0.6, 1.5], [11.2, 6.6, 0.55]],
  [[11.2, 5.0, 3.0], [-0.5, 6.5, 0.9], [12.0, 0.2, 0.5]],
  [[-1.0, 4.6, 2.2], [11.6, -1.0, 2.0], [7.0, 6.9, 0.5]],
  [[10.5, 5.6, 2.4], [12.6, 1.2, 0.7], [-0.6, 5.9, 1.3]],
]

function backdrop(slide) {
  const set = ORB_SETS[(slide.no || 0) % ORB_SETS.length]
  return set.map(([x, y, d], i) => orb(`orb-${i}`, x, y, d))
}

// Logo kecil kiri atas + nomor halaman dalam lingkaran putih kanan bawah.
function chrome(slide) {
  const els = [
    runsText(
      '!!logo',
      0.8,
      0.3,
      3,
      0.25,
      [
        { text: 'Dhouse', color: C.ink, bold: true },
        { text: ' Presentasi', color: C.green, bold: true },
      ],
      { size: 9 },
    ),
  ]
  if (slide.no) {
    els.push(rect('!!no-c', 12.45, 6.9, 0.4, 0.4, { fill: 'FFFFFF', alpha: 0.9, radius: 0.2, shadow: true }))
    els.push(text('!!no', 12.45, 6.9, 0.4, 0.4, String(slide.no), { size: 9, bold: true, color: C.green, align: 'center', valign: 'middle' }))
  }
  return els
}

// Catatan sales di footer slide: kapsul putih hampir pekat bertepi hijau, label hijau "Catatan", dan teks gelap
// yang lebih besar supaya jelas terbaca di atas latar kaca dan bola hijau. Nama sales tidak diulang karena sudah
// ada di judul slide. Ukuran teks menyesuaikan panjang catatan (batas editor 300 karakter tetap muat).
function noteSize(t) {
  const n = String(t || '').length
  return n <= 90 ? 15 : n <= 160 ? 14 : n <= 230 ? 13 : 12
}

function notePill(s) {
  if (!s.note) return []
  const t = String(s.note).trim()
  return [
    rect('note-c', 0.8, 6.3, 11.4, 0.92, { fill: 'FFFFFF', alpha: 0.94, line: C.green, lineAlpha: 0.55, radius: 0.3, shadow: true, blur: true }),
    rect('note-chip', 1.05, 6.59, 1.05, 0.34, { fill: C.green, radius: 0.17 }),
    text('note-chip-t', 1.05, 6.59, 1.05, 0.34, 'Catatan', { size: 10, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }),
    text('note', 2.3, 6.3, 9.7, 0.92, `“${t}”`, { size: noteSize(t), color: C.ink, valign: 'middle' }),
  ]
}

// Kolom kanan slide sales dan Kesimpulan: foto sales di atas kartu `target-c`.
// Foto digambar sebelum kartu (kartu dipush pemanggil setelah ini), 30% tinggi foto berada di bawah tepi atas kartu
// sehingga badan tampak tenggelam di balik kaca tembus pandang. Isi kartu mulai di bawah foto (contentY).
// Tanpa foto, kartu setinggi grafik dan isi (setinggi contentH) di tengah.
function photoColumn(els, deck, s, contentH, phMax = 3.3, colWOverride) {
  const colX = 9.65
  const colW = colWOverride || W - 0.5 - colX
  const src = deck.photos?.[s.id]
  if (!(typeof src === 'string' && src.startsWith('data:image/'))) {
    return { colX, colW, cardY: 1.75, cardH: 4.45, contentY: 1.75 + (4.45 - contentH) / 2 }
  }
  const ar = imageAspect(src)
  let ph = phMax
  let pw = ph * ar
  if (pw > colW - 0.3) {
    pw = colW - 0.3
    ph = pw / ar
  }
  const cardY = 3.15
  const py = cardY - 0.7 * ph
  els.push(photo('photo', colX + (colW - pw) / 2, py, pw, ph, src))
  return { colX, colW, cardY, cardH: 3.05, contentY: py + ph + 0.12 }
}

// Baris kredit di sampul (tanpa label): logo dan nama Claude, GitHub, Supabase berderet.
// Logo digambar dari data jalur SVG ke PNG (kreditLogo.js); bila tidak ada canvas, hanya nama yang tampil.
function kreditRow(els, x0, y) {
  const icon = 0.26
  let x = x0
  for (const it of KREDIT) {
    const src = kreditIcon(it.key)
    const nameW = it.name.length * 0.085 + 0.1
    if (src) els.push(photo(`kr-i-${it.key}`, x, y, icon, icon, src))
    els.push(text(`kr-n-${it.key}`, x + (src ? icon + 0.08 : 0), y - 0.02, nameW, 0.3, it.name, { size: 10, bold: true, color: C.ink, valign: 'middle' }))
    x += (src ? icon + 0.08 : 0) + nameW + 0.3
  }
}

function cover(slide, deck) {
  const c = deck.cover || {}
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = overall(deck, months)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 1.1, 1.9, 6.9, 2.3, twoTone(c.title, true), { size: 46 }))
  els.push(text('!!sub', 1.1, 4.4, 6.2, 0.9, c.sub || '', { size: 14, color: C.muted }))
  els.push(glass('range-c', 1.1, 5.45, 3.7, 0.62, 0.31))
  els.push(text('range', 1.4, 5.45, 2.8, 0.62, rangeLabel(deck.range), { size: 14, bold: true, color: C.ink, valign: 'middle' }))
  els.push(...arrowBtn('range-btn', 4.3, 5.57, 0.38))
  kreditRow(els, 1.1, 6.36)
  els.push(text('audience', 1.1, 6.8, 6, 0.3, c.audience || '', { size: 10, color: C.muted }))

  els.push(glass('stat-c', 8.3, 1.9, 4.2, 3.7, 0.3))
  els.push(text('stat-l', 8.6, 2.2, 3.6, 0.3, 'Total omzet semua sales', { size: 12, color: C.muted }))
  els.push(text('stat-v', 8.6, 2.65, 3.6, 0.6, st.total == null ? '—' : rupiah(st.total), { size: 24, bold: true, color: C.green }))
  els.push(text('stat-t', 8.6, 3.3, 3.6, 0.3, st.total == null ? 'Belum ada omzet yang terisi' : `dari target ${rupiah(st.target)}`, { size: 11, color: C.muted }))
  els.push(text('stat-p', 8.6, 3.95, 3.6, 0.9, st.pct == null ? '' : `${Math.round(st.pct * 100)}%`, { size: 48, bold: true, color: st.pct == null ? C.muted : pctTone(st.pct) }))
  els.push(text('stat-pl', 8.6, 4.95, 3.6, 0.3, st.pct == null ? '' : 'capaian terhadap target', { size: 11, color: C.muted }))
  // Keterangan: omzet dan target dihitung dari semua bulan di rentang (jumlah bulan mengikuti rentang deck).
  if (months.length) {
    els.push(text('stat-n', 8.6, 5.22, 3.6, 0.28, `Omzet dan target dihitung dari ${months.length} bulan terakhir`, { size: 9, color: C.muted }))
  }
  return { bg: C.bg, elements: els }
}

function closing(slide, deck) {
  const c = deck.closing || {}
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 1.6, 2.4, 10.5, 1.4, twoTone(c.title), { size: 58 }))
  els.push(...arrowBtn('cap-btn', 1.6, 4.2, 0.42))
  els.push(text('sub', 2.25, 4.2, 9, 1.8, c.sub || '', { size: 14, color: C.muted, valign: 'middle' }))
  return { bg: C.bg, elements: els }
}

// Slide sales (maksimal 3 brand). Semua angka PER BULAN, tanpa akumulasi antar bulan, dan tanpa teks penjelasan.
// Satu kartu kaca per brand (lebar dibagi rata): nama brand di atas, lalu satu batang per bulan. Batang berwarna sesuai
// persen capaian (merah 0% ke hijau 100%, hijau tua bila lewat 100%) dan tumbuh di dalam jalur setinggi target; bila
// lewat target, batang menyembul di atas jalur (garis putih tipis = tinggi target). Pil berisi persen di atas batang
// (▲ bila lewat target): cukup besar untuk dibaca, dengan bantalan kiri-kanan dan jarak dari batang; bila jarak antar
// bulan sempit, pil bulan ganjil dinaikkan satu baris agar tidak berdempetan. Brand tanpa target: batang abu-abu dan
// pil abu-abu berisi omzet. Di bawah batang: nama bulan, omzet (tebal), target (abu). Skala tinggi dihitung per kartu.
// Kolom kanan: foto di atas kartu target (capaian bulan terakhir yang terisi).
// Sales dengan 1 atau 2 brand hanya punya satu slide (slide.merged): kartu kanan berisi Kesimpulan
// (akumulasi seluruh bulan boleh di sini).
function sales(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const brands = slide.brands || []
  const nb = brands.length
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 0.8, 0.62, 8.4, 0.65, twoTone(s.name), { size: 30 }))
  const sub = `${rangeLabel(deck.range)}${slide.pages > 1 ? ` · halaman ${slide.page + 1} dari ${slide.pages}` : ''} · abu-abu = target`
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, sub, { size: 12, color: C.muted }))

  // Data per bulan per brand. Aturan: bulan skip diabaikan, target hanya dihitung bila omzet bulan itu terisi.
  const per = months.map((mk) => ({
    mk,
    cells: brands.map((b) => {
      const c = cell(s, mk, b.id)
      const t = c.skip ? null : toNum(c.total)
      const g = t == null ? 0 : toNum(c.target) || 0
      return { t, g, pct: t != null && g > 0 ? t / g : null }
    }),
  }))

  // ===== Satu kartu per brand =====
  const areaX = 0.8
  const areaW = nb === 1 ? 8.6 : 12.53 // 1 brand: ukuran foto/kartu persen sama dengan slide Kesimpulan (kolom kiri 3,18 in); 1 brand: kolom foto + kartu persen di kiri (2,4 in); lainnya: grafik selebar slide (x 0,4 sampai 12,93 setelah digeser di canvasSlide); foto dan kartu persen di strip atas
  const gapC = 0.15
  const cardY = 1.75
  const cardH = 4.45
  // Tinggi batang mengikuti PERSEN capaian (bukan omzet mentah), jadi jalur target (abu-abu, 100%) sama tinggi di semua kartu
  // dan brand mudah dibandingkan. Batang dipotong di capPct (maksimal 150%, atau capaian tertinggi bila lebih rendah) dan diberi
  // tanda putus di puncaknya. Bila target tiap bulan sama, target ditulis sekali di bawah header kartu dan baris target di bawah
  // bulan dibuang; bila berbeda, baris target tetap ada.
  const gsOf = (i) => per.flatMap((pm) => (pm.cells[i].t != null && pm.cells[i].g > 0 ? [pm.cells[i].g] : []))
  const isFlat = (gs) => gs.length === 0 || Math.max(...gs) - Math.min(...gs) <= Math.max(...gs) * 0.01
  const flatAll = brands.every((_, i) => isFlat(gsOf(i)))
  const capPct = Math.min(1.5, Math.max(1, ...per.flatMap((pm) => pm.cells.map((c) => c.pct || 0))))
  const base = flatAll ? 5.55 : 5.4
  const plotH = base - 3.35
  // Satu brand: kartunya selebar satu kartu pada tampilan 3 brand dan diletakkan di tengah area (bukan melebar penuh).
  // Slide gabungan (1-2 brand): kartu brand + kartu Kesimpulan berjajar dengan lebar yang sama seperti tampilan 3 brand.
  // Kartu Kesimpulan sengaja lebih lebar daripada kartu brand supaya kalimatnya lega dan hurufnya besar.
  const mg = slide.merged && nb > 0
  const kw = nb === 1 ? 3.8 : 3.4
  const cw = mg ? (nb === 1 ? (areaW - 2 * gapC) / 3 : (areaW - nb * gapC - kw) / nb) : nb > 0 ? (areaW - (nb - 1) * gapC) / nb : areaW
  const offX = mg ? (areaW - (nb * cw + kw + nb * gapC)) / 2 : 0

  if (nb === 0) {
    els.push(glass('card-0', areaX, cardY, areaW, cardH, 0.25))
    els.push(text('chart-empty', areaX, 3.4, areaW, 0.4, 'Belum ada brand', { size: 12, color: C.muted, align: 'center', valign: 'middle' }))
  }

  // Ukuran angka omzet/target di bawah batang: sama untuk semua brand di slide ini, sebesar mungkin (7,5-11 pt) tanpa saling bersentuhan.
  const fitLine = Math.min(
    12,
    ...brands.map((b, i) => {
      const act = months.map((_, j) => j).filter((j) => !brandOff(b, months[j]))
      const chars = Math.max(3, ...act.flatMap((j) => [compact(per[j].cells[i].t).length, per[j].cells[i].g > 0 ? compact(per[j].cells[i].g).length : 0]))
      return ((cw - 0.5) / Math.max(months.length, 1) - 0.05) / (chars * 0.0075)
    }),
  )
  const lineSize = Math.max(9, Math.floor(fitLine * 2) / 2)
  brands.forEach((b, i) => {
    const cx0 = areaX + offX + i * (cw + gapC)
    const innerX = cx0 + 0.25
    const innerW = cw - 0.5
    els.push(glass(`card-${i}`, cx0, cardY, cw, cardH, 0.25))

    // Bulan tempat brand ini dinonaktifkan admin tidak punya kolom.
    const act = months.map((_, j) => j).filter((j) => !brandOff(b, months[j]))
    const cells = act.map((j) => per[j].cells[i])
    // Hasil keseluruhan brand ini (semua bulan), dua baris sederhana: "NAMA ..... 100%" (persen rata kanan) lalu
    // "50 jt dari 50 jt" (abu-abu kecil, seukuran target bulanan di dasar kartu). Persen hanya dari omzet yang ber-target.
    let tT = 0
    let tG = 0
    let tAll = 0
    let nAll = 0
    cells.forEach((c) => {
      if (c.t == null) return
      tAll += c.t
      nAll += 1
      if (c.g > 0) {
        tT += c.t
        tG += c.g
      }
    })
    const bPct = tG > 0 ? tT / tG : null
    const pctTxt = bPct != null ? `${Math.round(bPct * 100)}%${isOver(bPct) ? ' ▲' : ''}` : ''
    // Nama brand selalu 14 pt dan persen 16 pt di semua slide. Persen rata kanan di ujung kartu (tidak bergantung pada
    // perkiraan panjang nama); nama yang panjang turun ke baris berikutnya, keduanya rata bawah.
    const pw = pctTxt ? (pctTxt.length * 0.62 * 16) / 72 + 0.1 : 0
    els.push(text(`bn-${i}`, innerX, 1.79, innerW - (pw ? pw + 0.06 : 0), 0.45, b.name, { size: 14, bold: true, color: C.green, valign: 'bottom' }))
    if (pctTxt) {
      els.push(text(`bt-${i}`, innerX + innerW - pw, 1.79, pw, 0.45, pctTxt, { size: 16, bold: true, color: pctTone(bPct), align: 'right', valign: 'bottom' }))
    }
    els.push(text(`bs-${i}`, innerX, 2.24, innerW, 0.22, bPct != null ? `${compact(tT)} dari ${compact(tG)}` : nAll ? `${compact(tAll)} · tanpa target` : 'belum ada omzet', { size: lineSize, color: bPct != null ? '5B636D' : nAll ? '1E5AA8' : C.muted }))
    const gsB = cells.filter((c) => c.t != null && c.g > 0).map((c) => c.g)
    const gMax = Math.max(0, ...gsB)
    const flatTarget = gsB.length > 0 && isFlat(gsB)
    if (flatTarget && flatAll) els.push(text(`bg-${i}`, innerX, 2.46, innerW, 0.22, `target ${compact(gMax)} per bulan`, { size: lineSize, color: '5B636D' }))
    const targetH = plotH / capPct
    const maxT = Math.max(0, ...cells.map((c) => c.t || 0))
    if (!cells.some((c) => c.t != null)) {
      els.push(text(`empty-${i}`, innerX, 3.6, innerW, 0.3, 'Belum ada omzet', { size: 10, color: C.muted, align: 'center', valign: 'middle' }))
    }
    // Lebar kolom selalu mengikuti jumlah bulan penuh (tidak dilebarkan saat ada bulan nonaktif); kolom yang aktif diletakkan di tengah kartu.
    const gw = innerW / Math.max(months.length, 1)
    const offG = (innerW - act.length * gw) / 2
    const bw = Math.max(0.14, gw) // batang selebar kolom: antar bulan menempel tanpa celah
    const pillSize = 12
    const pillH = 0.29
    // Bila pil (kira-kira selebar "100%") hampir selebar jarak antar bulan, pil bulan ganjil dinaikkan satu baris.
    const stagger = 4 * pillSize * 0.0078 + 0.2 > gw * 0.92
    cells.forEach((c, j) => {
      const x0 = innerX + offG + gw * j
      const bx = x0 + (gw - bw) / 2
      els.push(text(`mo-${i}-${j}`, x0, base + 0.08, gw, 0.22, shortMonth(months[act[j]]), { size: 10, bold: true, color: '3F4650', align: 'center' }))

      if (c.t == null) {
        els.push(text(`lb-${i}-${j}`, x0, base - 0.26, gw, pillH, '—', { size: pillSize, color: 'B5BBB7', align: 'center', valign: 'middle' }))
        return
      }
      let hT
      let hG = 0
      if (c.g > 0) {
        hG = targetH
        hT = Math.max(Math.min(c.pct, capPct) * targetH, 0.03)
      } else if (gsB.length) {
        hT = Math.max(Math.min(c.t / gMax, capPct) * targetH, 0.03) // tanpa target di bulan ini: pakai skala target brand
      } else {
        hT = Math.max(maxT > 0 ? (c.t / maxT) * plotH * 0.9 : 0, 0.03) // brand tanpa target: skala omzet sendiri
      }
      const topY = base - Math.max(hT, hG)
      if (c.g > 0) {
        els.push(bar(`tr-${i}-${j}`, bx, base - hG, bw, hG, 'track', 'DDE3DF'))
        els.push(bar(`bar-${i}-${j}`, bx, base - hT, bw, hT, 'solid', pctFill(c.pct)))
        if (c.pct > 1 && c.pct <= capPct) els.push(rect(`tg-${i}-${j}`, bx + 0.03, base - hG - 0.01, bw - 0.06, 0.02, { fill: 'FFFFFF', alpha: 0.85 }))
        if (c.pct > capPct) els.push(rect(`cp-${i}-${j}`, bx, base - hT + 0.12, bw, 0.035, { fill: 'FFFFFF', alpha: 0.9 }))
      } else {
        els.push(bar(`bar-${i}-${j}`, bx, base - hT, bw, hT, 'flat', 'A9AFAB'))
      }
      const txt = c.pct != null ? `${Math.round(c.pct * 100)}%${isOver(c.pct) ? ' ▲' : ''}` : compact(c.t)
      const pw = Math.max(0.42, txt.length * pillSize * 0.0078 + 0.2)
      const py = topY - 0.31 - (stagger && j % 2 ? pillH + 0.04 : 0)
      const look = c.pct != null ? pctPill(c.pct) : { fill: 'E8EAE9', ink: C.muted }
      els.push(rect(`pl-${i}-${j}`, x0 + gw / 2 - pw / 2, py, pw, pillH, { fill: look.fill, radius: pillH / 2 }))
      els.push(text(`lb-${i}-${j}`, x0 + gw / 2 - pw / 2, py, pw, pillH, txt, { size: pillSize, color: look.ink, align: 'center', valign: 'middle' }))

      els.push(text(`om-${i}-${j}`, x0, base + 0.34, gw, 0.22, compact(c.t), { size: lineSize, bold: true, color: C.ink, align: 'center' }))
      if (c.g > 0 && !flatAll) els.push(text(`ts-${i}-${j}`, x0, base + 0.55, gw, 0.22, compact(c.g), { size: lineSize, color: '5B636D', align: 'center' }))
    })
  })

  // ===== Kartu Kesimpulan di samping kartu grafik (slide gabungan 1-2 brand) =====
  if (slide.merged && nb > 0) {
    const st = summarize(s, months)
    const kx = areaX + offX + nb * (cw + gapC)
    const ix = kx + 0.25
    const iw = kw - 0.5
    els.push(glass('kc', kx, cardY, kw, cardH, 0.25))
    els.push(text('kc-t', ix, 1.95, iw, 0.3, 'Kesimpulan', { size: 15, bold: true, color: C.green }))
    // Kesimpulan berupa kalimat (tanpa grafik/angka per bulan yang sudah ada di kartu brand): naik/turun dan bulan tertinggi/terendah.
    const list = (a) => (a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} dan ${a[a.length - 1]}`)
    const filled = st.perMonth.filter((mm) => mm.total != null)
    const up = filled.filter((mm) => mm.change != null && mm.change > 0).map((mm) => monthLabel(mm.mk))
    const down = filled.filter((mm) => mm.change != null && mm.change < 0).map((mm) => monthLabel(mm.mk))
    const blocks = []
    if (!filled.length) blocks.push({ mark: '•', color: C.muted, t: 'Belum ada omzet yang terisi untuk sales ini.' })
    else {
      if (st.pct != null) {
        // Di atas 75% dianggap bagus.
        const good = st.pct > 0.75
        const verdict = isOver(st.pct) ? 'melampaui target' : st.pct >= 1 ? 'mencapai target' : good ? 'tergolong bagus dan mendekati target' : 'masih perlu ditingkatkan'
        blocks.push({ mark: '•', color: good ? C.green : 'D97706', t: `Secara keseluruhan capaian ${Math.round(st.pct * 100)}%, ${verdict}.` })
      }
      if (up.length) blocks.push({ mark: '▲', color: C.green, t: `Omzet naik pada ${list(up)}.` })
      if (down.length) blocks.push({ mark: '▼', color: C.bad, t: `Omzet turun pada ${list(down)}.` })
      if (!up.length && !down.length) blocks.push({ mark: '•', color: C.muted, t: 'Belum ada bulan pembanding untuk melihat naik atau turun.' })
      if (filled.length >= 2) {
        const hi = filled.reduce((x, y) => (y.total > x.total ? y : x))
        const lo = filled.reduce((x, y) => (y.total < x.total ? y : x))
        if (hi.mk !== lo.mk) blocks.push({ mark: '•', color: C.muted, t: `Omzet tertinggi di ${monthLabel(hi.mk)}, terendah di ${monthLabel(lo.mk)}.` })
      }
    }
    const mb = mostBrandsText(deck, s)
    if (mb) blocks.push({ mark: '★', color: C.green, t: mb })
    // Font besar supaya terbaca saat presentasi; mengecil otomatis hanya bila teks tidak muat di kartu.
    const avail = cardY + cardH - 0.3 - 2.4
    const fit = (fs) => {
      const perLine = Math.floor((iw - 0.4) / (fs * 0.0066))
      const lh = fs * 0.0215
      let tot = 0
      const hs = blocks.map((bl) => {
        const h = Math.max(1, Math.ceil(bl.t.length / perLine)) * lh + 0.08
        tot += h + 0.18
        return h
      })
      return { hs, tot, lh }
    }
    let fs = 17
    while (fs > 11 && fit(fs).tot > avail) fs -= 0.5
    const { hs } = fit(fs)
    let ky = 2.4
    blocks.forEach((bl, j) => {
      els.push(text(`kc-k-${j}`, ix, ky, 0.36, 0.34, bl.mark, { size: fs, bold: true, color: bl.color }))
      els.push(text(`kc-s-${j}`, ix + 0.4, ky, iw - 0.4, hs[j], bl.t, { size: fs, color: C.ink }))
      ky += hs[j] + 0.18
    })
  }

  // ===== Kolom kanan: foto + kartu target =====
  const col = nb === 1 ? photoColumn(els, deck, s, 1.8) : photoColumn(els, deck, s, 1.8, 2.2, 3.0) // 1 brand: kolom kiri; lainnya: foto di strip atas
  els.push(glass('target-c', col.colX, col.cardY, col.colW, col.cardH, 0.25))
  const tx = col.colX + 0.3
  const tw = col.colW - 0.6
  const y0 = col.contentY

  let card
  let change = null
  {
    let lastJ = -1
    per.forEach((pm, j) => {
      if (pm.cells.some((c) => c.t != null)) lastJ = j
    })
    let mt = null
    let mg = 0
    if (lastJ >= 0) {
      per[lastJ].cells.forEach((c) => {
        if (c.t != null) {
          mt = (mt || 0) + c.t
          mg += c.g
        }
      })
    }
    card = {
      label: lastJ >= 0 ? `Capaian ${monthLabel(per[lastJ].mk)}` : 'Capaian bulan ini',
      pct: mt != null && mg > 0 ? mt / mg : null,
      total: mt,
      target: mg,
    }
  }
  els.push(text('target-l', tx, y0, tw, 0.26, card.label, { size: 11, bold: true, color: C.green }))
  els.push(text('target-p', tx, y0 + 0.26, tw, 0.62, card.pct == null ? '—' : `${Math.round(card.pct * 100)}%${isOver(card.pct) ? ' ▲' : ''}`, { size: 36, bold: true, color: card.pct == null ? C.muted : pctTone(card.pct) }))
  els.push(rect('target-tr', tx, y0 + 0.92, tw, 0.12, { fill: C.track, radius: 0.06 }))
  if (card.pct != null && card.pct > 0) {
    els.push(rect('target-bar', tx, y0 + 0.92, tw * Math.min(card.pct, 1), 0.12, { fill: pctFill(card.pct), radius: 0.06 }))
  }
  els.push(text('target-v', tx, y0 + 1.1, tw, 0.25, card.total == null ? 'Belum ada omzet' : rupiah(card.total), { size: 11, bold: true, color: C.ink }))
  els.push(text('target-t', tx, y0 + 1.33, tw, 0.22, card.total == null || !card.target ? '' : `dari target ${rupiah(card.target)}`, { size: 9, color: C.muted }))
  if (slide.merged && change != null) {
    const up = change >= 0
    els.push(text('target-d', tx, y0 + 1.56, tw, 0.22, `${up ? '▲' : '▼'} ${Math.abs(Math.round(change * 100))}% dibanding bulan sebelumnya`, { size: 9, bold: true, color: up ? C.green : C.bad }))
  }

  if (slide.merged) els.push(...notePill(s)) // catatan sales hanya di slide Kesimpulan (gabungan 1-2 brand atau slide Kesimpulan tersendiri)
  return { bg: C.bg, elements: els }
}

// Slide Kesimpulan (sales dengan 2 brand atau lebih): total semua brand per bulan (omzet, target, capaian, naik/turun
// vs bulan sebelumnya), lalu brand tertinggi dan brand yang perlu perhatian (akumulasi seluruh bulan boleh di sini).
// Foto sales tetap tampil di atas kartu di kolom kanan, sama seperti slide brand.
// Tinggi baris tabel Kesimpulan: tabel berhenti di y 4,5 supaya ringkasan brand muat di dalam kartu di bawahnya.
// Tanpa catatan sales, kotak total di bawah dihapus dan kartu diperpanjang (sumExt) sampai y 6,9; bila ada catatan, catatan tampil di bawah.
// Kalimat bila sales ini memegang brand terbanyak di antara semua sales (null bila tidak atau hanya ada satu sales).
export function mostBrandsText(deck, s) {
  const all = deck.sales || []
  if (all.length < 2) return null
  const n = (x) => (x.brands || []).length
  const max = Math.max(...all.map(n))
  if (!max || n(s) !== max) return null
  const same = all.filter((x) => x.id !== s.id && n(x) === max).map((x) => String(x.name || '').trim()).filter(Boolean)
  const list = same.length < 2 ? same.join('') : `${same.slice(0, -1).join(', ')} dan ${same[same.length - 1]}`
  return `${String(s.name || '').trim()} memegang brand terbanyak (${max} brand)${same.length ? `, sama dengan ${list}` : ' dibanding sales lain'}.`
}
export const sumExt = (s) => !String(s?.note || '').trim()
export const sumRowH = (n, ext) => Math.min(0.62, ((ext ? 4.75 : 4.4) - 2.8) / Math.max(n, 1))

function summary(slide, deck) {
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return { bg: C.bg, elements: [] }
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const els = [...backdrop(slide), ...chrome(slide)]
  els.push(runsText('!!title', 0.8, 0.62, 8.4, 0.65, [{ text: 'Kesimpulan', color: C.green, bold: true }], { size: 30 }))
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `${s.name} · ${rangeLabel(deck.range)}`, { size: 12, color: C.muted }))

  const ext = sumExt(s)
  els.push(glass('card-0', 0.8, 1.75, 8.6, ext ? 5.15 : 4.45, 0.25))
  els.push(text('bn-0', 1.1, 1.95, 6, 0.3, 'Total semua brand', { size: 15, bold: true, color: C.green }))
  const head = { size: 11, color: C.muted }
  els.push(text('h-m', 1.1, 2.4, 0.9, 0.22, 'Bulan', head))
  els.push(text('h-v', 2.0, 2.4, 1.9, 0.26, 'Omzet', { ...head, align: 'right' }))
  els.push(text('h-g', 4.0, 2.4, 1.9, 0.22, 'Target', { ...head, align: 'right' }))
  els.push(text('h-p', 7.4, 2.4, 0.75, 0.22, 'Capaian', { ...head, align: 'right' }))
  els.push(text('h-c', 8.2, 2.4, 1.0, 0.22, 'Vs bulan lalu', { ...head, align: 'right' }))
  const rh = sumRowH(st.perMonth.length, ext)
  st.perMonth.forEach((mm, j) => {
    const y = 2.8 + j * rh
    els.push(text(`t-m-${j}`, 1.1, y, 0.9, 0.3, monthLabel(mm.mk), { size: 14, color: C.muted }))
    els.push(text(`t-v-${j}`, 2.0, y, 1.9, 0.3, mm.total == null ? '—' : rupiah(mm.total), { size: 14, bold: true, align: 'right', color: C.ink }))
    els.push(text(`t-g-${j}`, 4.0, y, 1.9, 0.3, mm.total == null || !mm.target ? '—' : rupiah(mm.target), { size: 13, align: 'right', color: C.muted }))
    els.push(rect(`t-tr-${j}`, 6.05, y + 0.1, 1.3, 0.1, { fill: C.track, radius: 0.05 }))
    if (mm.pct != null && mm.pct > 0) {
      els.push(rect(`t-bar-${j}`, 6.05, y + 0.1, 1.3 * Math.min(mm.pct, 1), 0.1, { fill: pctFill(mm.pct), radius: 0.05 }))
    }
    els.push(text(`t-p-${j}`, 7.4, y, 0.75, 0.3, mm.pct == null ? '' : `${Math.round(mm.pct * 100)}%`, { size: 14, bold: true, align: 'right', color: mm.pct == null ? C.muted : pctTone(mm.pct) }))
    if (mm.change != null) {
      const up = mm.change >= 0
      els.push(text(`t-c-${j}`, 8.2, y, 1.0, 0.3, `${up ? '▲' : '▼'} ${Math.abs(Math.round(mm.change * 100))}%`, { size: 13, bold: true, align: 'right', color: up ? C.green : C.bad }))
    }
  })

  // Kolom kanan: foto + satu kartu berisi brand tertinggi dan brand yang perlu perhatian.
  const col = photoColumn(els, deck, s, 1.65)
  els.push(glass('target-c', col.colX, col.cardY, col.colW, col.cardH, 0.25))
  const tx = col.colX + 0.3
  const tw = col.colW - 0.6
  const statRow = (id, y, label, b) => {
    els.push(text(`${id}-l`, tx, y, tw, 0.22, label, { size: 10, bold: true, color: C.green }))
    if (b) {
      els.push(text(`${id}-n`, tx, y + 0.22, tw - 1.05, 0.3, b.name, { size: 14, bold: true, color: C.ink }))
      els.push(text(`${id}-p`, tx + tw - 1.0, y + 0.1, 1.0, 0.5, `${Math.round(b.pct * 100)}%`, { size: 24, bold: true, align: 'right', color: pctTone(b.pct) }))
      els.push(text(`${id}-t`, tx, y + 0.54, tw, 0.22, `${compact(b.total)} dari ${compact(b.target)}`, { size: 9, color: C.muted }))
    } else {
      els.push(text(`${id}-n`, tx, y + 0.28, tw, 0.4, '—', { size: 20, bold: true, color: C.muted }))
    }
  }
  statRow('top', col.contentY, 'Brand tertinggi', st.top)
  statRow('low', col.contentY + 0.9, 'Perlu perhatian', st.low)

  const note =
    st.total != null
      ? `Total ${rangeLabel(deck.range)}: ${rupiah(st.total)} dari target ${rupiah(st.target)}${st.pct != null ? ` (${Math.round(st.pct * 100)}%)` : ''}.`
      : 'Belum ada omzet yang terisi untuk sales ini.'
  // Ringkasan brand (bertarget maupun tidak): jumlah brand, omzet terbesar/terkecil, capaian tertinggi/terendah, yang di atas 75%.
  const brandRows = (s.brands || []).filter((b) => !months.length || months.some((mk) => !brandOff(b, mk))).map((b) => {
    let omzet = 0
    let any = false
    for (const mk of months) {
      const c = cell(s, mk, b.id)
      if (c.skip) continue
      const t = toNum(c.total)
      if (t == null) continue
      omzet += t
      any = true
    }
    const sb = st.perBrand?.find((x) => x.id === b.id)
    return { name: b.name, omzet: any ? omzet : null, pct: sb?.pct ?? null }
  })
  const nB = brandRows.length
  const withPct = brandRows.filter((b) => b.pct != null)
  const withOmzet = brandRows.filter((b) => b.omzet != null)
  const lines = [note, `Ada ${nB} brand: ${withPct.length} bertarget dan ${nB - withPct.length} tanpa target.`]
  if (withOmzet.length >= 2) {
    const big = withOmzet.reduce((x, y) => (y.omzet > x.omzet ? y : x))
    const sml = withOmzet.reduce((x, y) => (y.omzet < x.omzet ? y : x))
    lines[1] += ` Omzet terbesar dari ${big.name} (${compact(big.omzet)}), terkecil dari ${sml.name} (${compact(sml.omzet)}).`
  }
  const mb = mostBrandsText(deck, s)
  if (mb) lines.push(mb)
  if (withPct.length >= 2) {
    const hi = withPct.reduce((x, y) => (y.pct > x.pct ? y : x))
    const lo = withPct.reduce((x, y) => (y.pct < x.pct ? y : x))
    const good = withPct.filter((b) => b.pct > 0.75).length
    lines.push(`Capaian tertinggi ${hi.name} (${Math.round(hi.pct * 100)}%), terendah ${lo.name} (${Math.round(lo.pct * 100)}%); ${good} dari ${withPct.length} brand bertarget sudah di atas 75%.`)
  }
  // Ringkasan brand ditaruh di dalam kartu Kesimpulan (di bawah tabel bulan), bukan di catatan bawah.
  const sbLines = lines.slice(1)
  const sbTop = ext ? 4.85 : 4.55
  const sbAvail = (ext ? 6.75 : 6.05) - sbTop
  const sbFit = (fs) => {
    const perLine = Math.floor(8.1 / (fs * 0.0066))
    const lh = fs * 0.0215
    const hs = sbLines.map((t) => Math.max(1, Math.ceil(t.length / perLine)) * lh + 0.06)
    return { hs, tot: hs.reduce((x, y) => x + y + 0.1, 0) }
  }
  let sfs = ext ? 15 : 14
  while (sfs > 10.5 && sbFit(sfs).tot > sbAvail) sfs -= 0.5
  const sbH = sbFit(sfs).hs
  let sy = sbTop
  sbLines.forEach((t, k) => {
    els.push(text(`sb-${k}`, 1.1, sy, 8.1, sbH[k], t, { size: sfs, color: C.ink }))
    sy += sbH[k] + 0.1
  })
  // Kotak total di bawah dihapus; catatan dari sales (bila ada) tetap tampil.
  els.push(...notePill(s))
  return { bg: C.bg, elements: els }
}

export function layoutSlide(slide, deck) {
  if (slide.kind === 'cover') return cover(slide, deck)
  if (slide.kind === 'closing') return closing(slide, deck)
  if (slide.kind === 'summary') return summary(slide, deck)
  return sales(slide, deck)
}
