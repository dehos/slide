// Berkas ini menggantikan './layout' untuk SlideView dan exportPptx (lihat vite.config.js).
// Isinya: slide Canvasing, Ringkasan, logo dihapus, foto sales di kiri dengan kartu kaca dan lingkaran persen,
// brand tanpa target berwarna biru di grafik, dan tabel Kesimpulan dengan bulan terbaru di atas.
import { monthLabel, monthsInRange, noTargetBrands, rupiah, summarize } from './deckModel'
import { C, H, W, compact, layoutSlide as baseLayout } from './layout'
import { chatColor, planFeed, planGrid, planItems, saranItems } from './chat'

export * from './layout'

const text = (id, x, y, w, h, t, o) => ({ type: 'text', id, x, y, w, h, text: t, ...o })
const glass = (id, x, y, w, h) => ({ type: 'rect', id, x, y, w, h, fill: 'FFFFFF', alpha: 0.55, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true, blur: true })
const cut = (v, n) => {
  const t = String(v || '').trim()
  return t.length > n ? `${t.slice(0, n - 1)}…` : t
}

// Warna brand yang tidak punya target di semua bulan.
const BLUE = { bar: '4C8DDB', pill: 'DDEBFB', ink: '1E5AA8' }

// Rasio lebar/tinggi foto JPEG atau PNG, supaya tidak gepeng di web maupun PPTX.
function ratio(src) {
  try {
    const bin = atob(src.slice(src.indexOf(',') + 1))
    const at = (o) => bin.charCodeAt(o)
    const u16 = (o) => (at(o) << 8) | at(o + 1)
    if (at(1) === 0x50) return u16(18) / u16(22) || 0.75
    let o = 2
    while (o + 8 < bin.length && at(o) === 0xff) {
      if (at(o + 1) >= 0xc0 && at(o + 1) <= 0xc3) return u16(o + 7) / u16(o + 5) || 0.75
      o += 2 + u16(o + 2)
    }
  } catch {
    /* pakai cadangan */
  }
  return 0.75
}

// Semua sales digabung: 2 x 2 kartu, foto di kiri, keterangan di kanan.
function canvasSlide(slide, deck) {
  // Latar bola dan nomor halaman diambil dari slide penutup.
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const els = base.elements.filter((e) => /^(orb-|!!no)/.test(e.id))
  els.push(text('!!title', 0.8, 0.62, 8.4, 0.65, 'Canvasing', { size: 30, bold: true, color: C.green }))
  if (slide.pages > 1) {
    els.push(text('sub', 0.8, 1.27, 8.4, 0.3, `Halaman ${slide.page + 1} dari ${slide.pages}`, { size: 12, color: C.muted }))
  }
  slide.items.forEach((c, i) => {
    const x = 0.8 + (i % 2) * 5.96
    const y = 1.75 + Math.floor(i / 2) * 2.6
    const tx = x + 2.55
    const tw = 3.0
    els.push(glass(`card-${i}`, x, y, 5.77, 2.45))
    if (typeof c.foto === 'string' && c.foto.startsWith('data:image/')) {
      const ar = ratio(c.foto)
      const h = Math.min(2.15, 2.2 / ar)
      const w = h * ar
      els.push({ type: 'photo', id: `cv-${c.id}`, x: x + 0.15 + (2.2 - w) / 2, y: y + 0.15 + (2.15 - h) / 2, w, h, src: c.foto })
    } else {
      els.push(text(`cv-no-${i}`, x + 0.15, y + 1.05, 2.2, 0.3, 'Tanpa foto', { size: 11, color: C.muted, align: 'center' }))
    }
    const date = c.tanggal
      ? new Date(c.tanggal).toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Jakarta' })
      : ''
    els.push(text(`cv-k-${i}`, tx, y + 0.2, tw, 0.3, cut(c.kontraktor, 28) || '—', { size: 14, bold: true, color: C.ink }))
    els.push(text(`cv-p-${i}`, tx, y + 0.55, tw, 0.25, cut(c.produk, 36), { size: 11, bold: true, color: C.green }))
    els.push(text(`cv-c-${i}`, tx, y + 0.88, tw, 0.95, cut(c.catatan, 140), { size: 10, color: C.muted }))
    els.push(text(`cv-d-${i}`, tx, y + 2.0, tw, 0.22, [c.sales, date].filter(Boolean).join(' · '), { size: 9, color: C.muted }))
  })
  return { bg: base.bg, elements: els }
}

// Warna persen: merah (0%) ke hijau (100%), hijau tua bila lewat 100%. Hex agar bisa dipakai di PPTX.
function tone(p) {
  const over = Math.round(p * 100) > 100
  const h = over ? 160 : Math.max(0, Math.min(p, 1)) * 120
  const l = over ? 0.3 : 0.38
  const a = 0.7 * Math.min(l, 1 - l)
  const f = (n) => {
    const k = (n + h / 30) % 12
    const v = l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))
    return Math.round(v * 255).toString(16).padStart(2, '0')
  }
  return `${f(0)}${f(8)}${f(4)}`.toUpperCase()
}

// Lingkaran persen digambar sebagai PNG, jadi tampil sama di web dan PPTX.
const rings = new Map()
function ringImage(pct) {
  const p = pct == null ? 0 : Math.max(0, Math.min(pct, 1))
  const key = pct == null ? 'kosong' : Math.round(pct * 100)
  if (!rings.has(key)) {
    const cv = document.createElement('canvas')
    cv.width = 360
    cv.height = 360
    const g = cv.getContext('2d')
    g.lineWidth = 34
    g.lineCap = 'round'
    const arc = (to, color) => {
      g.strokeStyle = color
      g.beginPath()
      g.arc(180, 180, 158, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * to)
      g.stroke()
    }
    arc(1, `#${C.track}`)
    if (p > 0) arc(p, `#${tone(pct)}`)
    rings.set(key, cv.toDataURL('image/png'))
  }
  return rings.get(key)
}

// Slide sales dan Kesimpulan: foto di kiri, di belakang kartu kaca. Lingkaran persen (akumulasi semua brand
// dan semua bulan, hanya omzet yang ber-target) sama di slide brand maupun Kesimpulan.
// Grafik brand: bulan horizontal, lama ke baru dari kiri ke kanan; brand tanpa target berwarna biru.
// Tabel Kesimpulan: bulan terbaru di baris paling atas.
function personSlide(slide, deck) {
  const base = baseLayout(slide, deck)
  const s = (deck.sales || []).find((x) => x.id === slide.salesId)
  if (!s) return base
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const st = summarize(s, months)
  const noTarget = noTargetBrands(s, months)
  const blue = new Set(noTarget.map((b) => b.id))
  const isBlue = (id) => {
    const m = /^(?:bar|pl|lb)-(\d+)-/.exec(id)
    return !!m && blue.has((slide.brands || [])[Number(m[1])]?.id)
  }
  // Baris tabel Kesimpulan dibalik: baris j pindah ke posisi n-1-j (tinggi baris sama dengan layout dasar).
  const n = Math.max(st.perMonth.length, 1)
  const rh = Math.min(0.62, (6.0 - 2.75) / n)
  const rowShift = (id) => {
    const m = /^t-(?:m|v|g|tr|bar|p|c)-(\d+)$/.exec(id)
    return m ? (n - 1 - 2 * Number(m[1])) * rh : 0
  }
  const colX = 0.5
  const colW = 3.18
  const dx = 3.13
  const old = base.elements.find((e) => e.id === 'photo')
  const note =
    slide.kind === 'summary' && st.top
      ? `Brand tertinggi: ${st.top.name} (${Math.round(st.top.pct * 100)}%)` +
        (st.low ? `  ·  Perlu perhatian: ${st.low.name} (${Math.round(st.low.pct * 100)}%)` : '')
      : null
  const els = base.elements
    .filter((e) => !/^(!!logo|photo$|target-|top-|low-)/.test(e.id))
    .map((e) => {
      if (e.id === 'note' && note) return { ...e, text: note }
      if (/^(orb-|!!no|note)/.test(e.id)) return e
      const moved = { ...e, x: e.x + dx }
      if (slide.kind === 'summary') return { ...moved, y: e.y + rowShift(e.id) }
      if (slide.kind !== 'sales' || !isBlue(e.id)) return moved
      if (e.id.startsWith('bar-') && e.kind === 'flat') return { ...moved, color: BLUE.bar }
      if (e.id.startsWith('pl-')) return { ...moved, fill: BLUE.pill }
      if (e.id.startsWith('lb-') && e.text !== '—') return { ...moved, color: BLUE.ink }
      return moved
    })
  // Omzet brand/bulan tanpa target ada di kolom Omzet tabel, tetapi tidak ikut capaian: dijelaskan di sini.
  const extra = st.total != null ? st.total - st.totalT : 0
  if (slide.kind === 'summary' && extra > 0) {
    const names = noTarget.map((b) => String(b.name).trim()).join(', ')
    const label = names ? `Omzet tanpa target (${names})` : 'Omzet bulan tanpa target'
    els.push(text('nt-note', 4.23, 5.82, 8.0, 0.28, `${cut(label, 70)}: ${rupiah(extra)} · tidak ikut hitungan capaian`, { size: 10, color: BLUE.ink }))
  }
  const cardY = old ? 3.15 : 1.75
  if (old) els.push({ ...old, x: old.x - 9.65 + colX })
  els.push(glass('target-c', colX, cardY, colW, 6.2 - cardY))
  const top = old ? 4.2 : 3.0
  const d = 1.45
  const rx = colX + (colW - d) / 2
  els.push({ type: 'photo', id: 'ring', x: rx, y: top, w: d, h: d, src: ringImage(st.pct) })
  els.push(text('target-p', rx, top, d, d, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 28, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle' }))
  els.push(text('target-v', colX + 0.1, top + 1.5, colW - 0.2, 0.22, st.target ? rupiah(st.totalT) : 'Belum ada target', { size: 11, bold: true, color: C.ink, align: 'center' }))
  if (st.target) {
    els.push(text('target-t', colX + 0.1, top + 1.73, colW - 0.2, 0.2, `dari target ${rupiah(st.target)}`, { size: 9, color: C.muted, align: 'center' }))
  }
  return { bg: base.bg, elements: els }
}

// Slide Ringkasan (setelah sampul): satu strip berisi kartu semua sales yang terus bergerak dari kanan ke kiri.
// Tiap kartu = foto sales (30% tinggi badan tenggelam di balik kartu kaca, ukuran sama dengan slide sales) + persen
// capaian akumulasi semua bulan dari brand yang punya target (sama dengan lingkaran persen di slide sales).
// Elemen strip bertanda `marq` (= panjang satu putaran, inci); SlideView menggambarnya di dalam wadah yang
// digeser dengan animasi CSS. Strip diulang beberapa kali agar putarannya mulus tanpa celah.
const OV = { cw: 3.183, gap: 0.3, x0: 0.8, cardY: 4.15, cardH: 2.2, ph: 3.3 }

const ratios = new Map()
function photoRatio(src) {
  if (!ratios.has(src)) {
    if (ratios.size > 60) ratios.clear()
    ratios.set(src, ratio(src))
  }
  return ratios.get(src)
}

// Jenis animasi slide Ringkasan: 'gelombang' = semua sales tampil sekaligus dalam kisi dan tiap kartu naik turun
// bergantian seperti gelombang; 'strip' = satu baris kartu yang bergerak terus dari kanan ke kiri (kode di bawah).
const OV_ANIM = 'gelombang'

// Kisi semua sales (maksimal 7 kolom). Elemen satu sales bertanda `bob` (nomor kartu) dan `bobD` (jeda dalam detik,
// bertambah ke kanan dan ke bawah supaya naik-turunnya merambat seperti gelombang); SlideView menggambarnya dalam
// satu wadah per kartu yang digerakkan dengan animasi CSS. Kartu, foto, dan teks memakai resep yang sama dengan strip.
function gridOverview(els, list, stats, deck) {
  const n = list.length
  const cols = n <= 7 ? n : Math.ceil(n / 2)
  const rows = Math.ceil(n / cols)
  const gap = 0.2
  const rowGap = 0.3
  const area = { y: 1.9, h: 5.0 }
  const geo = (w) => ({ cardH: w * 0.8, ph: w * 1.07 })
  const varH = (w) => rows * (0.7 * geo(w).ph + geo(w).cardH)
  let cw = Math.min(2.2, (W - 1.6 - (cols - 1) * gap) / cols)
  if (varH(cw) + (rows - 1) * rowGap > area.h) cw *= (area.h - (rows - 1) * rowGap) / varH(cw)
  const g = geo(cw)
  const s = cw / 1.5
  const y0 = area.y + (area.h - (varH(cw) + (rows - 1) * rowGap)) / 2
  list.forEach((sl, i) => {
    const st = stats[i]
    const r = Math.floor(i / cols)
    const c = i % cols
    const rowN = Math.min(cols, n - r * cols)
    const x = (W - (rowN * cw + (rowN - 1) * gap)) / 2 + c * (cw + gap)
    const cardY = y0 + r * (0.7 * g.ph + g.cardH + rowGap) + 0.7 * g.ph
    const tag = {} // tanpa animasi naik-turun (permintaan pengguna); kisi tampil diam
    const src = deck.photos?.[sl.id]
    if (typeof src === 'string' && src.startsWith('data:image/')) {
      const ar = photoRatio(src)
      let ph = g.ph
      let pw = ph * ar
      if (pw > cw - 0.2) {
        pw = cw - 0.2
        ph = pw / ar
      }
      els.push({ type: 'photo', id: `ov-ph-${i}`, x: x + (cw - pw) / 2, y: cardY - 0.7 * ph, w: pw, h: ph, src, ...tag })
    }
    els.push({ ...glass(`ov-c-${i}`, x, cardY, cw, g.cardH), blur: false, ...tag })
    els.push(text(`ov-n-${i}`, x + 0.08, cardY + 0.47 * g.cardH, cw - 0.16, 0.2, cut(sl.name, 18), { size: Math.max(7, Math.round(10 * s)), bold: true, color: C.ink, align: 'center', ...tag }))
    els.push(text(`ov-p-${i}`, x + 0.08, cardY + 0.58 * g.cardH, cw - 0.16, 0.3 * g.cardH, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: Math.round(20 * s), bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle', ...tag }))
    els.push(text(`ov-t-${i}`, x + 0.08, cardY + 0.875 * g.cardH, cw - 0.16, 0.17, st.target ? `${compact(st.totalT)} dari ${compact(st.target)}` : 'Belum ada target', { size: Math.max(6, Math.round(8 * s)), color: C.muted, align: 'center', ...tag }))
  })
}

function overviewSlide(slide, deck, opts = {}) {
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const els = base.elements.filter((e) => /^(orb-|!!no)/.test(e.id))
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const list = deck.sales || []
  const range = !months.length
    ? ''
    : months.length === 1
      ? monthLabel(months[0])
      : `${monthLabel(months[0])} – ${monthLabel(months[months.length - 1])}`
  const title = [
    { text: 'Capaian Semua ', color: C.ink, bold: true },
    { text: 'Sales', color: C.green, bold: true },
  ]
  els.push({ type: 'text', id: '!!title', x: 0.8, y: 0.62, w: 8.4, h: 0.65, runs: title, text: 'Capaian Semua Sales', size: 30 })
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, [range, 'akumulasi brand yang punya target'].filter(Boolean).join(' · '), { size: 12, color: C.muted }))
  if (!list.length) return { bg: base.bg, elements: els }

  const stats = list.map((s) => summarize(s, months))
  // Export PPTX selalu memakai kisi (tanpa animasi), apa pun jenis animasi di web.
  if (OV_ANIM === 'gelombang' || opts.pptx) {
    // Bola hijau yang jatuh di belakang kisi dibuang (kartu kaca di atas bola tampak bergaris pucat).
    for (let i = els.length - 1; i >= 0; i--) {
      const o = els[i]
      if (o.type === 'orb' && o.x < W - 0.6 && o.x + o.w > 0.6 && o.y < 6.9 && o.y + o.h > 1.8) els.splice(i, 1)
    }
    gridOverview(els, list, stats, deck)
    return { bg: base.bg, elements: els }
  }
  const pitch = OV.cw + OV.gap
  const loop = list.length * pitch
  const copies = Math.ceil(W / loop) + 1
  // k mulai dari -1: satu salinan tambahan di kiri mengisi tepi kiri layar (0 sampai x0) saat putaran mengulang,
  // jadi isi strip di awal dan di akhir putaran sama persis dan tidak ada sepotong kartu yang tiba-tiba muncul.
  for (let k = -1; k < copies; k++) {
    list.forEach((s, i) => {
      const st = stats[i]
      const id = `${k}-${i}`
      const x = OV.x0 + k * loop + i * pitch
      const src = deck.photos?.[s.id]
      if (typeof src === 'string' && src.startsWith('data:image/')) {
        const ar = photoRatio(src)
        let ph = OV.ph
        let pw = ph * ar
        if (pw > OV.cw - 0.3) {
          pw = OV.cw - 0.3
          ph = pw / ar
        }
        els.push({ type: 'photo', id: `ov-ph-${id}`, x: x + (OV.cw - pw) / 2, y: OV.cardY - 0.7 * ph, w: pw, h: ph, src, marq: loop })
      }
      // Tanpa blur latar: kartu ini ikut bergerak, dan blur pada elemen bergerak berat di HP.
      els.push({ ...glass(`ov-c-${id}`, x, OV.cardY, OV.cw, OV.cardH), blur: false, marq: loop })
      els.push(text(`ov-n-${id}`, x + 0.15, OV.cardY + 1.1, OV.cw - 0.3, 0.27, cut(s.name, 24), { size: 13, bold: true, color: C.ink, align: 'center', marq: loop }))
      els.push(text(`ov-p-${id}`, x + 0.15, OV.cardY + 1.37, OV.cw - 0.3, 0.5, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 26, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle', marq: loop }))
      els.push(text(`ov-t-${id}`, x + 0.15, OV.cardY + 1.88, OV.cw - 0.3, 0.2, st.target ? `${compact(st.totalT)} dari ${compact(st.target)}` : 'Belum ada target', { size: 9, color: C.muted, align: 'center', marq: loop }))
    })
  }
  return { bg: base.bg, elements: els }
}

// Slide Rencana (sebelum Penutup): tiap sales menulis pesan (tabel lp_rencana, deck.rencana) dan semuanya tampil
// seperti chat grup di satu slide. Web: elemen `chat` (SlideView) memunculkan pesan satu per satu dan menggulir ke
// yang terbaru. PPTX (opts.pptx): bubble diam yang ditumpuk dari bawah; pesan lama yang tidak muat tidak ikut.
const PLAN_BG = 'EFEAE2'

// Perkiraan jumlah baris teks 16 pt di lebar tertentu (inci), dipakai untuk menaksir tinggi bubble di PPTX.
// PPTX: semua gelembung ditata statis memakai pembagian kolom yang sama dengan tampilan web (planGrid).
function planBubbles(items, grid, els, origin) {
  const left0 = origin.x
  const top = origin.y
  const s = grid.s
  grid.cols.forEach((idx, c) => {
    const cx = left0 + c * (grid.colW + grid.gap)
    let y = top
    for (const i of idx) {
      const r = items[i]
      const h = grid.hs[i]
      const bx = cx + grid.av + 0.1
      els.push({ type: 'rect', id: `rc-a${i}`, x: cx, y, w: grid.av, h: grid.av, fill: chatColor(r.sales).slice(1), alpha: 1, radius: grid.av / 2 })
      els.push(text(`rc-ai${i}`, cx, y, grid.av, grid.av, String(r.sales).trim().charAt(0).toUpperCase(), { size: Math.max(8, Math.round(14 * s)), bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }))
      els.push({ type: 'rect', id: `rc-b${i}`, x: bx, y, w: grid.bubbleW, h, fill: 'FFFFFF', alpha: 1, radius: 0.12 * s + 0.04, shadow: true })
      els.push(text(`rc-n${i}`, bx + 0.2 * s, y + 0.1 * s, grid.bubbleW - 0.4 * s - 0.8, 0.23 * s, r.sales, { size: Math.max(7, Math.round(13 * s)), bold: true, color: chatColor(r.sales).slice(1) }))
      els.push(text(`rc-t${i}`, bx + 0.2 * s, y + 0.1 * s + 0.23 * s, grid.bubbleW - 0.4 * s, h - 0.33 * s - 0.07 * s, r.teks, { size: Math.max(7, Math.round(16 * s)), color: r.empty ? C.muted : C.ink }))
      els.push(text(`rc-h${i}`, bx + grid.bubbleW - 0.2 * s - 0.8, y + 0.1 * s, 0.8, 0.23 * s, r.time, { size: Math.max(6, Math.round(9 * s)), color: C.muted, align: 'right' }))
      y += h + grid.rowGap
    }
  })
}

// PPTX: chat "Masukan dan saran" statis, rata bawah, hanya gelembung terbaru yang muat.
function feedBubbles(items, box, els) {
  const f = planFeed(items, box.w, box.h)
  const s = f.s
  let y = box.y + box.h
  for (let i = items.length - 1; i >= f.start; i--) {
    const r = items[i]
    const h = f.hs[i]
    y -= h
    const bx = box.x + f.av + 0.1
    els.push({ type: 'rect', id: `sa-a${i}`, x: box.x, y, w: f.av, h: f.av, fill: chatColor(r.sales).slice(1), alpha: 1, radius: f.av / 2 })
    els.push(text(`sa-ai${i}`, box.x, y, f.av, f.av, String(r.sales).trim().charAt(0).toUpperCase(), { size: Math.max(8, Math.round(14 * s)), bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }))
    els.push({ type: 'rect', id: `sa-b${i}`, x: bx, y, w: f.bubbleW, h, fill: 'FFFFFF', alpha: 1, radius: 0.12 * s + 0.04, shadow: true })
    els.push(text(`sa-n${i}`, bx + 0.2 * s, y + 0.1 * s, f.bubbleW - 0.4 * s - 0.8, 0.23 * s, r.sales, { size: Math.max(7, Math.round(13 * s)), bold: true, color: chatColor(r.sales).slice(1) }))
    els.push(text(`sa-t${i}`, bx + 0.2 * s, y + 0.1 * s + 0.23 * s, f.bubbleW - 0.4 * s, h - 0.33 * s - 0.07 * s, r.teks, { size: Math.max(7, Math.round(16 * s)), color: C.ink }))
    els.push(text(`sa-h${i}`, bx + f.bubbleW - 0.2 * s - 0.8, y + 0.1 * s, 0.8, 0.23 * s, r.time, { size: Math.max(6, Math.round(9 * s)), color: C.muted, align: 'right' }))
    y -= f.rowGap
  }
}

// Header ala WhatsApp: bilah hijau, avatar bulat putih berhuruf awal, judul dan keterangan.
const WA_HEAD = '008069'
function waHeader(els, id, x, y, w, title, sub, letter, round) {
  els.push({ type: 'rect', id: `${id}-bar`, x, y, w, h: 0.95, fill: WA_HEAD, alpha: 1, radius: round ? 0.25 : 0 })
  if (round) els.push({ type: 'rect', id: `${id}-pat`, x, y: y + 0.5, w, h: 0.45, fill: WA_HEAD, alpha: 1 })
  els.push({ type: 'rect', id: `${id}-av`, x: x + 0.28, y: y + 0.17, w: 0.62, h: 0.62, fill: 'FFFFFF', alpha: 1, radius: 0.31 })
  els.push(text(`${id}-avl`, x + 0.28, y + 0.17, 0.62, 0.62, letter, { size: 18, bold: true, color: WA_HEAD, align: 'center', valign: 'middle' }))
  els.push(text(`${id}-t`, x + 1.08, y + 0.14, w - 1.3, 0.4, title, { size: 17, bold: true, color: 'FFFFFF', valign: 'middle' }))
  els.push(text(`${id}-s`, x + 1.08, y + 0.53, w - 1.3, 0.28, sub, { size: 11, color: 'D9F2EC', valign: 'middle' }))
}

// Foto sales (jika ada) untuk avatar bulat di chat, dicari lewat nama.
function chatAvatars(deck) {
  const out = {}
  for (const sl of deck.sales || []) {
    const src = deck.photos?.[sl.id]
    if (typeof src === 'string' && src.startsWith('data:image/')) out[String(sl.name || '').trim().toLowerCase()] = src
  }
  return out
}

// Slide Rencana dibagi dua: kiri chat "Masukan dan saran" (semua sales mengetik kalimat yang sama), kanan chat
// "Rencana sales" dengan wallpaper doodle penuh setengah slide (terpotong di tengah). Judul besar "Rencana"
// digantikan header WhatsApp di kanan.
const SARAN_CARD = { x: 0.5, y: 0.5, w: 5.95, h: 6.5 }
function planSlide(slide, deck, opts = {}) {
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const keep = base.elements.filter((e) => /^(orb-|!!no)/.test(e.id))
  const els = keep.filter((e) => !e.id.startsWith('!!no'))
  const nos = keep.filter((e) => e.id.startsWith('!!no'))
  const avatars = chatAvatars(deck)
  const HALF = W / 2

  // Kiri: Masukan dan saran
  const sa = saranItems(deck.sales)
  els.push({ type: 'rect', id: 'sa-card', doodle: true, ...SARAN_CARD, fill: PLAN_BG, alpha: 1, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true })
  waHeader(els, 'sa-h', SARAN_CARD.x, SARAN_CARD.y, SARAN_CARD.w, 'Masukan dan saran', sa.length ? `${sa.length} sales` : 'Belum ada sales', 'M', true)
  const sbox = { x: SARAN_CARD.x + 0.25, y: SARAN_CARD.y + 1.15, w: SARAN_CARD.w - 0.5, h: SARAN_CARD.h - 1.4 }
  if (sa.length) {
    if (opts.pptx) feedBubbles(sa, sbox, els)
    else els.push({ type: 'chat', mode: 'feed', id: 'chat-saran', ...sbox, items: sa, s: 0.85, avatars })
  }

  // Kanan: Rencana sales, wallpaper doodle penuh setengah slide
  const items = planItems(deck)
  els.push({ type: 'rect', id: 'rc-card', doodle: true, x: HALF, y: 0, w: HALF, h: H, fill: PLAN_BG, alpha: 1 })
  waHeader(els, 'rc-h', HALF, 0, HALF, 'Rencana sales', items.length ? `${items.length} sales` : 'Belum ada sales', 'R', false)
  const box = { x: HALF + 0.3, y: 1.15, w: 5.35, h: 5.85 }
  if (!items.length) {
    els.push(text('rc-empty', box.x, box.y + box.h / 2 - 0.2, box.w, 0.4, 'Belum ada rencana yang ditulis.', { size: 14, color: C.muted, align: 'center', valign: 'middle' }))
  } else {
    const grid = planGrid(items, box.w, box.h)
    if (opts.pptx) planBubbles(items, grid, els, { x: box.x, y: box.y })
    else els.push({ type: 'chat', id: 'chat', ...box, items, grid, avatars })
  }
  els.push(...nos)
  return { bg: base.bg, elements: els }
}

// opts.pptx: bentuk untuk export PPTX (tanpa animasi): Ringkasan jadi kisi diam.
export function layoutSlide(slide, deck, opts = {}) {
  if (slide.kind === 'plan') return planSlide(slide, deck, opts)
  if (slide.kind === 'overview') return overviewSlide(slide, deck, opts)
  if (slide.kind === 'canvas') return canvasSlide(slide, deck)
  if (slide.kind === 'sales' || slide.kind === 'summary') return personSlide(slide, deck)
  const base = baseLayout(slide, deck)
  return { bg: base.bg, elements: base.elements.filter((e) => e.id !== '!!logo') }
}
