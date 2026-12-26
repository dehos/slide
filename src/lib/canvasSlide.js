// Berkas ini menggantikan './layout' untuk SlideView dan exportPptx (lihat vite.config.js).
// Isinya: slide Canvasing, Ringkasan, logo dihapus, foto sales di kiri dengan kartu kaca dan lingkaran persen,
// brand tanpa target berwarna biru di grafik, dan tabel Kesimpulan dengan bulan terbaru di atas.
import { monthLabel as monthLabelY, monthsInRange, noTargetBrands, rupiah, summarize } from './deckModel'
import { C, H, W, compact, layoutSlide as baseLayout, sumExt, sumRowH } from './layout'
import { chatColor, planGrid, planItems, saranItems } from './chat'
import { chatCard, fontSize } from './fonts'
import { DHOUSE_LOGO, DHOUSE_LOGO_RATIO } from './dhouseLogo'
import { waIcon } from './waIcons'
// Slide tidak menampilkan tahun pada label bulan.
const monthLabel = (key) => monthLabelY(key, false)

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
// Tabel Kesimpulan: bulan terbaru di atas.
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
  const ext = slide.kind === 'summary' && sumExt(s)
  const rh = sumRowH(n, ext)
  const rowShift = (id) => {
    const m = /^t-(?:m|v|g|tr|bar|p|c)-(\d+)$/.exec(id)
    return m ? (n - 1 - 2 * Number(m[1])) * rh : 0
  }
  // Slide Sales: foto + kartu persen di strip atas, grafik selebar slide; Kesimpulan tetap memakai kolom kiri.
  const one = slide.kind === 'sales' && (slide.brands || []).length === 1 // 1 brand: foto di atas, kartu persen tepat di bawahnya (kolom kiri)
  const sl = slide.kind === 'sales' && !one
  const old = base.elements.find((e) => e.id === 'photo')
  const colX = 0.5
  const colW = 3.18
  const dx = sl ? -0.4 : one ? 2.15 : 3.13 // Sales: grafik selebar slide (mulai x 0,4), kartu digeser turun 0,4 untuk memberi tempat strip atas
  const dy = sl ? 0.4 : 0
  const titleX = sl ? 0.45 + (old ? old.w + 0.15 : 0) + 3.95 + 0.35 : 0
  // Catatan Kesimpulan (ringkasan brand) disusun di layout.js (summary), jadi tidak ditimpa di sini.
  const note = null
  const els = base.elements
    .filter((e) => !/^(!!logo|photo$|target-|top-|low-)/.test(e.id))
    .map((e) => {
      if (e.id === 'note' && note) return { ...e, text: note }
      if (/^(orb-|!!no|note)/.test(e.id)) return e
      if (sl && /^(!!title|sub)$/.test(e.id)) return { ...e, x: titleX, w: Math.min(e.w, 12.93 - titleX) }
      const moved = { ...e, x: e.x + dx, y: e.y + dy }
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
    els.push(text('nt-note', 4.23, ext ? 6.55 : 5.95, 8.0, 0.28, `${cut(label, 70)}: ${rupiah(extra)} · tidak ikut hitungan capaian`, { size: 10, color: BLUE.ink }))
  }
  if (one) {
    const cardY1 = old ? 2.6 : 1.75
    const top1 = old ? 3.9 : 3.0
    const d1 = 1.2
    const rx1 = 0.3 + (2.4 - d1) / 2
    if (old) els.push({ ...old, x: old.x - 9.65 + 0.3, y: old.y - 0.55 })
    els.push(glass('target-c', 0.3, cardY1, 2.4, 6.2 - cardY1))
    els.push({ type: 'photo', id: 'ring', x: rx1, y: top1, w: d1, h: d1, src: ringImage(st.pct) })
    els.push(text('target-p', rx1, top1, d1, d1, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 24, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle' }))
    els.push(text('target-v', 0.4, top1 + 1.3, 2.2, 0.22, st.target ? rupiah(st.totalT) : 'Belum ada target', { size: 11, bold: true, color: C.ink, align: 'center' }))
    if (st.target) els.push(text('target-t', 0.4, top1 + 1.53, 2.2, 0.2, `dari target ${rupiah(st.target)}`, { size: 9, color: C.muted, align: 'center' }))
    return { bg: base.bg, elements: els }
  }
  if (sl) {
    // Strip atas kiri: foto (sebagian badan tenggelam di balik kartu grafik pertama) + kartu persen berisi lingkaran, omzet, dan target.
    if (old) {
      const at = els.findIndex((e) => /^(card-|chart-empty)/.test(e.id))
      els.splice(at < 0 ? els.length : at, 0, { ...old, x: 0.45, y: 0.25 })
    }
    const cx = 0.45 + (old ? old.w + 0.15 : 0)
    const cy = 0.5
    const cw = 3.95
    const d = 1.1
    const rx = cx + 0.2
    const ry = cy + 0.2
    const tx = rx + d + 0.2
    const tw = cw - (d + 0.6)
    els.push(glass('target-c', cx, cy, cw, 1.5))
    els.push({ type: 'photo', id: 'ring', x: rx, y: ry, w: d, h: d, src: ringImage(st.pct) })
    els.push(text('target-p', rx, ry, d, d, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 22, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle' }))
    els.push(text('target-v', tx, cy + 0.42, tw, 0.28, st.target ? rupiah(st.totalT) : 'Belum ada target', { size: 13, bold: true, color: C.ink }))
    if (st.target) els.push(text('target-t', tx, cy + 0.74, tw, 0.24, `dari target ${rupiah(st.target)}`, { size: 9, color: C.muted }))
    return { bg: base.bg, elements: els }
  }
  const cardY = old ? 3.15 : 1.75
  if (old) els.push({ ...old, x: old.x - 9.65 + colX, y: old.y })
  els.push(glass('target-c', colX, cardY, colW, (ext ? 6.9 : 6.2) - cardY))
  const top = old ? 4.2 : 3.0
  const d = 1.45
  const vy = 1.5
  const rx = colX + (colW - d) / 2
  els.push({ type: 'photo', id: 'ring', x: rx, y: top, w: d, h: d, src: ringImage(st.pct) })
  els.push(text('target-p', rx, top, d, d, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: 28, bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle' }))
  els.push(text('target-v', colX + 0.1, top + vy, colW - 0.2, 0.22, st.target ? rupiah(st.totalT) : 'Belum ada target', { size: 11, bold: true, color: C.ink, align: 'center' }))
  if (st.target) {
    els.push(text('target-t', colX + 0.1, top + vy + 0.23, colW - 0.2, 0.2, `dari target ${rupiah(st.target)}`, { size: 9, color: C.muted, align: 'center' }))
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
  const geo = (w) => ({ cardH: w * 0.84, ph: w * 1.07 })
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
    const ch0 = g.cardH / 1.05 // posisi teks tetap seperti sebelum kartu dipanjangkan 5%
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
    els.push(text(`ov-n-${i}`, x + 0.08, cardY + 0.47 * ch0, cw - 0.16, 0.2, cut(sl.name, 18), { size: Math.max(7, Math.round(10 * s)), bold: true, color: C.ink, align: 'center', ...tag }))
    els.push(text(`ov-p-${i}`, x + 0.08, cardY + 0.58 * ch0, cw - 0.16, 0.3 * ch0, st.pct == null ? '—' : `${Math.round(st.pct * 100)}%`, { size: Math.round(20 * s), bold: true, color: st.pct == null ? C.muted : tone(st.pct), align: 'center', valign: 'middle', ...tag }))
    els.push(text(`ov-t-${i}`, x + 0.08, cardY + 0.875 * ch0, cw - 0.16, 0.17, st.target ? `${compact(st.totalT)} dari ${compact(st.target)}` : 'Belum ada target', { size: Math.max(6, Math.round(8 * s)), color: C.muted, align: 'center', ...tag }))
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
  // Keterangan: omzet dan target dihitung dari semua bulan di rentang (jumlah bulan mengikuti rentang deck).
  const hitung = months.length ? `omzet dan target dari ${months.length} bulan terakhir, brand yang punya target` : 'akumulasi brand yang punya target'
  els.push(text('sub', 0.8, 1.27, 8.4, 0.3, [range, hitung].filter(Boolean).join(' · '), { size: 12, color: C.muted }))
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
function planBubbles(items, grid, els, origin, pf = 'rc', avatars = {}) {
  const left0 = origin.x
  const top = origin.y
  grid.cols.forEach((idx, c) => {
    const cx0 = left0 + c * (grid.colW + grid.gap)
    let y0 = top
    for (const i of idx) {
      const r = items[i]
      const ox = r.dx || 0
      const oy = r.dy || 0
      const cx = cx0 + ox
      const y = y0 + oy
      const s = grid.ss?.[i] ?? grid.s
      const av = grid.avs?.[i] ?? grid.av
      const bw = grid.bws?.[i] ?? grid.bubbleW
      const h = grid.hs[i]
      const bx = cx + (r.noAvatar ? 0 : av + 0.1)
      const photo = avatars[String(r.sales || '').trim().toLowerCase()]
      if (!r.noAvatar && photo) els.push({ type: 'photo', id: `${pf}-a${i}`, x: cx, y, w: av, h: av, src: photo, square: true })
      else if (!r.noAvatar) els.push({ type: 'rect', id: `${pf}-a${i}`, x: cx, y, w: av, h: av, fill: chatColor(r.sales).slice(1), alpha: 1, radius: av / 2 })
      if (!r.noAvatar && !photo) els.push(text(`${pf}-ai${i}`, cx, y, av, av, String(r.sales).trim().charAt(0).toUpperCase(), { size: Math.max(8, Math.round(14 * s)), bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }))
      els.push({ type: 'rect', id: `${pf}-b${i}`, x: bx, y, w: bw, h, fill: 'FFFFFF', alpha: 1, radius: 0.12 * s + 0.04, shadow: true })
      if (!r.noName) els.push(text(`${pf}-n${i}`, bx + 0.2 * s, y + 0.1 * s, bw - 0.4 * s - 0.8, 0.23 * s, r.sales, { size: Math.max(7, Math.round(13 * s)), bold: true, color: chatColor(r.sales).slice(1) }))
      els.push(text(`${pf}-t${i}`, bx + 0.2 * s, y + 0.1 * s + (r.noName ? 0 : 0.23 * s), bw - 0.4 * s, h - (r.noName ? 0.32 : 0.33) * s - 0.07 * s, r.teks, { size: Math.max(7, Math.round(16 * s)), color: r.empty ? C.muted : C.ink }))
      els.push(text(`${pf}-h${i}`, bx + bw - 0.2 * s - 0.8, y + (r.noName ? h - 0.24 * s : 0.1 * s), 0.8, 0.23 * s, r.time, { size: Math.max(6, Math.round(9 * s)), color: C.muted, align: 'right' }))
      y0 += h + grid.rowGap
    }
  })
}

// Indikator "mengetik" statis untuk PPTX (diberi animasi masuk/keluar lewat XML saat export): avatar antre bertumpuk,
// gelembung putih berisi "Nama dan N lainnya mengetik" dan tiga titik. Id berawalan `${pf}-ty-` supaya export bisa mengenalinya.
function planTyping(list, els, pf, x, y, w, h) {
  if (!list.length) return
  const av = 0.34
  const shown = list.slice(0, 6)
  shown.forEach((r, i) => {
    const ax = x + i * (av - 0.12)
    els.push({ type: 'rect', id: `${pf}-ty-a${i}`, x: ax, y: y + (h - av) / 2, w: av, h: av, fill: chatColor(r.sales).slice(1), alpha: 1, line: 'FFFFFF', lineAlpha: 1, radius: av / 2 })
    els.push(text(`${pf}-ty-l${i}`, ax, y + (h - av) / 2, av, av, String(r.sales).trim().charAt(0).toUpperCase(), { size: 10, bold: true, color: 'FFFFFF', align: 'center', valign: 'middle' }))
  })
  const names = list.map((r) => r.sales)
  const label = `${names.length <= 2 ? names.join(' dan ') : `${names[0]} dan ${names.length - 1} lainnya`} mengetik`
  const px = x + shown.length * (av - 0.12) + 0.24
  const pw = Math.min(w - (px - x), label.length * 0.085 + 0.95)
  els.push({ type: 'rect', id: `${pf}-ty-p`, x: px, y: y + 0.03, w: pw, h: h - 0.06, fill: 'FFFFFF', alpha: 1, radius: 0.17, shadow: true })
  els.push(text(`${pf}-ty-t`, px + 0.16, y + 0.03, pw - 0.7, h - 0.06, label, { size: 11, bold: true, color: WA_HEAD, valign: 'middle' }))
  for (let i = 0; i < 3; i++) els.push({ type: 'rect', id: `${pf}-ty-d${i}`, x: px + pw - 0.52 + i * 0.14, y: y + h / 2 - 0.045, w: 0.09, h: 0.09, fill: '8696A0', alpha: 1, radius: 0.045 })
}

// Header ala WhatsApp: bilah hijau, avatar bulat putih berhuruf awal, judul dan keterangan.
const WA_HEAD = '008069'
function waHeader(els, id, x, y, w, title, sub, letter, round, pptx) {
  els.push({ type: 'rect', id: `${id}-bar`, x, y, w, h: 0.95, fill: WA_HEAD, alpha: 1, radius: round ? 0.25 : 0 })
  if (round) els.push({ type: 'rect', id: `${id}-pat`, x, y: y + 0.5, w, h: 0.45, fill: WA_HEAD, alpha: 1 })
  els.push({ type: 'rect', id: `${id}-av`, x: x + 0.28, y: y + 0.17, w: 0.62, h: 0.62, fill: 'FFFFFF', alpha: 1, radius: 0.31 })
  // Logo Dhouse di dalam lingkaran putih (foto grup).
  const lw = 0.44
  els.push({ type: 'photo', id: `${id}-logo`, x: x + 0.28 + (0.62 - lw) / 2, y: y + 0.17 + (0.62 - lw / DHOUSE_LOGO_RATIO) / 2, w: lw, h: lw / DHOUSE_LOGO_RATIO, src: DHOUSE_LOGO })
  els.push(text(`${id}-t`, x + 1.08, y + 0.14, w - 1.3, 0.4, title, { size: 17, bold: true, color: 'FFFFFF', valign: 'middle' }))
  // Sub judul: daftar nama anggota satu baris. Web memudar di ujung kanan seperti header grup WhatsApp;
  // PPTX tidak bisa memudar, jadi dipotong di koma terakhir yang muat dan diakhiri "…".
  // Nama anggota hanya terlihat di separuh lebar header (lalu memudar), seperti di WhatsApp.
  const subW = (w - 1.3) / 2
  let subText = sub
  let runs
  if (pptx) {
    // PPTX tidak punya mask gradien: huruf di ujung kanan diberi warna yang makin mendekati warna bilah header, jadi tampak memudar.
    const maxChars = Math.floor(subW / 0.075)
    subText = sub.slice(0, maxChars)
    const from = [0xd9, 0xf2, 0xec]
    const to = [0x00, 0x80, 0x69]
    const hex = (t) => from.map((v, i) => Math.round(v + (to[i] - v) * t).toString(16).padStart(2, '0')).join('').toUpperCase()
    const start = Math.floor(subText.length * 0.6)
    runs = [{ text: subText.slice(0, start), color: 'D9F2EC' }]
    for (let i = start; i < subText.length; i++) runs.push({ text: subText[i], color: hex(Math.min(1, ((i - start + 1) / (subText.length - start)) * 0.95)) })
    if (sub.length <= maxChars) runs = undefined
  }
  // Ikon header WhatsApp di kanan: panggilan video dan menu titik tiga.
  els.push({ type: 'photo', id: `${id}-vc`, x: x + w - 1.22, y: y + 0.3, w: 0.36, h: 0.36, src: waIcon('video') })
  els.push({ type: 'photo', id: `${id}-dt`, x: x + w - 0.62, y: y + 0.3, w: 0.36, h: 0.36, src: waIcon('dots') })
  els.push(text(`${id}-s`, x + 1.08, y + 0.53, subW, 0.28, subText, { size: 11, color: 'D9F2EC', valign: 'middle', fade: !pptx, ...(runs ? { runs } : {}) }))
}

// Bilah ketik WhatsApp di dasar kartu: kapsul putih (emoji, "Ketik pesan", klip kertas) dan tombol hijau mikrofon (voice note).
function waInput(els, id, x, w, h = PLAN_CARD.h) {
  const y = PLAN_CARD.y + h - 0.67
  const pw = w - 1.15
  els.push({ type: 'rect', id: `${id}-in`, x: x + 0.2, y, w: pw, h: 0.5, fill: 'FFFFFF', alpha: 1, radius: 0.25, shadow: true })
  els.push({ type: 'photo', id: `${id}-in-em`, x: x + 0.36, y: y + 0.09, w: 0.32, h: 0.32, src: waIcon('smile', '8696A0') })
  els.push(text(`${id}-in-t`, x + 0.82, y, pw - 1.5, 0.5, 'Ketik pesan', { size: 12, color: '8696A0', valign: 'middle' }))
  els.push({ type: 'photo', id: `${id}-in-cl`, x: x + 0.2 + pw - 0.5, y: y + 0.09, w: 0.32, h: 0.32, src: waIcon('clip', '8696A0') })
  els.push({ type: 'rect', id: `${id}-in-mc`, x: x + w - 0.75, y, w: 0.5, h: 0.5, fill: '00A884', alpha: 1, radius: 0.25, shadow: true })
  els.push({ type: 'photo', id: `${id}-in-mi`, x: x + w - 0.75 + 0.09, y: y + 0.09, w: 0.32, h: 0.32, src: waIcon('mic') })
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

// Mode gulir slide Rencana (hanya web). Bila semua gelembung hanya muat di skala huruf di bawah `minS` (terlalu kecil untuk
// dibaca, mis. 14 pesan di tiap kartu: huruf isi hanya sekitar 6 pt), chat tampil seperti chat sungguhan: satu kolom berhuruf
// besar (skala `s`, huruf isi 14 pt; pesan terpanjang sekitar 390 huruf masih muat utuh di kotak), pesan muncul satu per satu
// di bagian bawah dan pesan lama bergeser naik lalu terpotong di atas. Jeda tiap pesan mengikuti panjang teksnya
// (chatDelay), jadi pesan panjang ditahan lebih lama. Bila pesannya sedikit dan muat di skala nyaman, kisi biasa dipakai.
// PPTX selalu memakai kisi statis.
const PLAN_SCROLL = { minS: 0.75, s: 0.9 }
function scrollGrid(items, boxW) {
  const s = PLAN_SCROLL.s
  return { s, av: Math.max(0.3, 0.46 * s), colW: boxW, gap: 0, rowGap: 0.14 * s, cols: [items.map((_, i) => i)], scroll: true }
}

// Slide Rencana dan slide Masukan dan saran: satu kartu chat WhatsApp selebar slide per slide (Rencana sales: pesan
// semua sales dalam 2 kolom; Masukan dan saran: poin-poin saran). Kartu sempit hanya dipakai kartu pantun di penutup.
// Kartu menjorok dengan header WhatsApp membulat, wallpaper doodle di dalam kartu, dan gelembung yang muncul satu per satu.
const PLAN_CARD = { y: 0.35, w: 6.0, h: 6.5, margin: 0.45 }
function planSlide(slide, deck, opts = {}) {
  const base = baseLayout({ kind: 'closing', no: slide.no }, deck)
  const keep = base.elements.filter((e) => /^(orb-|!!no)/.test(e.id))
  const els = keep.filter((e) => !e.id.startsWith('!!no'))
  const nos = keep.filter((e) => e.id.startsWith('!!no'))
  const avatars = chatAvatars(deck)
  // Sisakan 0,45 inci untuk baris "sedang mengetik" dan 0,6 inci lagi untuk bilah ketik WhatsApp di dasar kartu.
  // Ukuran kartu chat bisa diatur admin (deck.boxes). Slide Rencana dan slide Masukan masing-masing satu kartu selebar slide
  // (persen pengaturan admin berlaku terhadap lebar penuh itu); kartu sempit (6 inci) hanya untuk kartu pantun (deck.planCols).
  const narrow = !!deck.planCols
  const isSaran = !narrow && slide.kind === 'saran'
  const wideK = narrow ? 1 : (W - 2 * PLAN_CARD.margin) / PLAN_CARD.w
  const cardOf = (key) => {
    const c = chatCard(deck, key)
    return { w: c.w * wideK, h: c.h }
  }
  // Kotak bubble = kartu dikurangi header, bilah ketik, dan baris mengetik.
  const cardRc = cardOf(deck.planBoxKey || 'rc-kartu')
  const cardSa = cardOf('sa-kartu')
  const boxOf = (c) => ({ w: c.w - 0.5, h: c.h - 2.45 })
  const boxRc = boxOf(cardRc)
  const boxSa = boxOf(cardSa)
  // Ukuran huruf per gelembung yang diatur admin (Atur tampilan): deck.layoutOv[kunci slide]['b:<id pesan>'].size dalam pt.
  const ovk = deck.layoutOv?.[deck.planOvKey || slide.key] || {}
  const withSz = (list) =>
    list.filter((r) => ovk[`b:${r.id}`]?.hidden !== true).map((r) => {
      const o = ovk[`b:${r.id}`]
      if (!o) return r
      const n = { ...r }
      if (typeof o.size === 'number' && o.size >= 6 && o.size <= 90) n.sz = o.size
      if (typeof o.dx === 'number' && Number.isFinite(o.dx)) n.dx = o.dx
      if (typeof o.dy === 'number' && Number.isFinite(o.dy)) n.dy = o.dy
      return n
    })
  const sa = withSz(saranItems(deck.sales))
  const items = withSz(planItems(deck))
  // deck.planCols = 1 (kartu pantun di slide penutup): pesan turun ke bawah dalam satu kolom, teks memanjang ke samping.
  const fc = deck.planCols || 0
  // Slide Rencana (kartu lebar): pesan semua sales dalam 2 kolom, kiri dan kanan, tiap kolom mengalir ke bawah.
  const fcR = narrow ? fc : 2
  // Pengaturan font admin (deck.fonts): ukuran huruf bubble dalam pt, 16 pt = skala 1. Bila diisi, ukuran itu dipakai persis
  // (bubble ikut membesar atau mengecil); bila kosong, skala dihitung otomatis supaya semua pesan muat di kartu.
  const fz = (key) => {
    const n = fontSize(deck, key)
    return n ? n / 16 : null
  }
  const mrc = fz(deck.planFontKey || 'rc-bubble')
  const msa = fz('sa-bubble')
  // Slide Masukan hanya 4 poin, jadi bubble boleh diperbesar sampai skala 1,4 (huruf sampai 22 pt) supaya mengisi kartu.
  const gl = isSaran && sa.length ? planGrid(sa, boxSa.w, boxSa.h, null, 0, msa || 1.4) : null
  const gr = !isSaran && items.length ? planGrid(items, boxRc.w, boxRc.h, null, fcR, mrc || 0.99) : null
  const sc = Math.min(gl ? gl.s : 1, gr ? gr.s : 1)
  // Terlalu kecil untuk dibaca di kisi: pakai mode gulir (web saja).
  // Kartu lebar (slide Rencana dan Masukan) tetap menampilkan semua pesan sampai skala 0,4 (ambang mode gulir hanya untuk kartu sempit).
  const scroll = !opts.pptx && !(isSaran ? msa : mrc) && sc < (narrow ? PLAN_SCROLL.minS : 0.4)

  const panel = (id, x0, title, list, letter, elId, delay, extra) => {
    const card = id === 'sa' ? cardSa : cardRc
    const box = id === 'sa' ? boxSa : boxRc
    els.push({ type: 'rect', id: `${id}-card`, doodle: true, x: x0, y: PLAN_CARD.y, w: card.w, h: card.h, fill: PLAN_BG, alpha: 1, line: 'FFFFFF', lineAlpha: 0.9, radius: 0.25, shadow: true })
    waHeader(els, `${id}-h`, x0, PLAN_CARD.y, card.w, title, (extra?.members || list.map((r) => r.sales)).join(', ') || 'Belum ada sales', letter, true, opts.pptx)
    waInput(els, `${id}-w`, x0, card.w, card.h)
    const bx = { x: x0 + 0.25, y: PLAN_CARD.y + 1.15, ...box }
    if (!list.length) {
      els.push(text(`${id}-empty`, bx.x, bx.y + bx.h / 2 - 0.2, bx.w, 0.4, 'Belum ada rencana yang ditulis.', { size: 14, color: C.muted, align: 'center', valign: 'middle' }))
      return
    }
    const g = scroll ? scrollGrid(list, bx.w) : planGrid(list, bx.w, bx.h, id === 'sa' ? msa || (gl ? gl.s : sc) : mrc || sc, id === 'sa' ? 0 : fcR)
    if (opts.pptx) {
      planBubbles(list, g, els, { x: bx.x, y: bx.y }, id, avatars)
      // Indikator "mengetik" tidak dimasukkan ke PPTX (hanya di web).
    }
    else els.push({ type: 'chat', id: elId, ...bx, items: list, grid: g, avatars, delay: scroll ? null : delay, ...(extra || {}), ...(extra?.typing ? { typing: { x: bx.x, y: bx.y + bx.h + 0.08, w: bx.w, h: 0.4 } } : {}) })
  }
  if (isSaran) panel('sa', PLAN_CARD.margin, 'Masukan dan saran', sa, 'M', 'chat-saran', 1200, { members: (deck.sales || []).map((x) => String(x.name || '').trim()).filter(Boolean) })
  else panel('rc', PLAN_CARD.margin, 'Rencana sales', items, 'R', 'chat', 1000, { typing: true })
  els.push(...nos)
  return { bg: base.bg, elements: els }
}

// opts.pptx: bentuk untuk export PPTX (tanpa animasi): Ringkasan jadi kisi diam.
export function layoutSlide(slide, deck, opts = {}) {
  if (slide.kind === 'plan' || slide.kind === 'saran') return planSlide(slide, deck, opts)
  if (slide.kind === 'overview') return overviewSlide(slide, deck, opts)
  if (slide.kind === 'canvas') return canvasSlide(slide, deck)
  if (slide.kind === 'sales' || slide.kind === 'summary') return personSlide(slide, deck)
  const base = baseLayout(slide, deck)
  return { bg: base.bg, elements: base.elements.filter((e) => e.id !== '!!logo') }
}
