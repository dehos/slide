// Dipakai SlideView dan exportPptx lewat vite.config.js (menggantikan './layout' -> canvasSlide.js -> berkas ini).
// Khusus slide Rencana: pesan yang dipakai adalah daftar semua sales (yang belum menulis tampil "Belum ada rencana"),
// bukan hanya pesan yang sudah ditulis. Khusus sampul: sub judul diisi otomatis (lihat fillCover). Khusus penutup:
// tiap baris teks penutup menjadi satu bubble chat WhatsApp (lihat closingChat).
// Paling akhir, hasil layout ditimpa pengaturan admin: ukuran huruf per jenis teks (applyFonts) lalu posisi, ukuran, dan
// ukuran huruf per elemen yang diatur langsung di slide (applyLayoutOv), jadi web, presentasi, dan PPTX sama.
import { W, layoutSlide as baseLayout } from './canvasSlide'
import { monthLabel as monthLabelY, monthsInRange, buildSlides } from './deckModel'
import { planMessages } from './chat'
import { applyFonts, chatCard } from './fonts'
import { applyLayoutOv, kidsOf } from './layoutOv'
import { rapikanGrafik } from './grafikRapi'
// Slide tidak menampilkan tahun pada label bulan.
const monthLabel = (key) => monthLabelY(key, false)

export * from './canvasSlide'

// Sub judul sampul boleh memuat {periode} (rentang bulan deck, mis. "Sep – Nov 2026") dan {jumlah} (jumlah SPO di deck).
// Keduanya diisi otomatis supaya tidak ketinggalan zaman saat rentang atau daftar SPO berubah. Teks keterangan lebih
// panjang daripada sub judul biasa, jadi ukurannya dikecilkan dan kotaknya dipertinggi (tetap di atas tombol rentang bulan).
// Keterangan kecil "dihitung dari N bulan terakhir" di kartu kanan (stat-n) dibuang: rentang bulan sudah ada di tombol
// rentang, jadi tidak diulang di slide yang sama.
function fillCover(base, deck) {
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  let periode = ''
  if (months.length) {
    const a = monthLabel(months[0])
    const z = monthLabel(months[months.length - 1])
    periode = months.length === 1 ? a : `${a} – ${z}`
  }
  const fill = (e) => {
    if (e.id !== '!!sub' || !/\{(periode|jumlah)\}/.test(e.text || '')) return e
    const text = e.text.replaceAll('{periode}', periode).replaceAll('{jumlah}', String((deck.sales || []).length))
    return { ...e, text, size: 11, y: 4.35, h: 1.0 }
  }
  return { ...base, elements: base.elements.filter((e) => e.id !== 'stat-n').map(fill) }
}

// Penutup: tiap baris "Teks penutup" jadi satu bubble di kartu chat WhatsApp (sama dengan kartu di slide Rencana), dikirim
// bergantian oleh Indah, Barkah, Mas R, dan Mia (baris ke-5 dan seterusnya mengulang dari Indah). Kartunya diambil dari
// penyusun slide Rencana dengan deck rekaan (pengirim dan pesan sendiri), lalu digeser ke kanan; judul dan teks "Terima
// kasih" tetap di kiri. Jam pesan 23.55 dan seterusnya pada 31 Desember. Tanpa teks penutup, tampilan lama dipakai.
// Setelah baris-baris itu, Yoga menambah satu pesan penutup: chat diam 10 detik, lalu Yoga mengetik dan pesannya tampil.
const PANTUN = {
  judul: 'Pantun Akhir Tahun',
  // Pengirim dicari lewat id sales (tetap sama walau namanya diganti admin); nama hanya cadangan bila id tidak ada.
  pengirim: [{ id: 'zq505wc', name: 'Indah' }, { id: '93mzy7i', name: 'Barkah' }, { id: 'z7medda', name: 'Mas R' }, { id: 'qyaxvct', name: 'Mia' }],
  susulan: { id: 'oac0rjp', sales: 'Yoga', teks: 'Mari pulang marilah pulang bersama sama', jeda: 10000 },
}
function closingChat(slide, deck, opts) {
  const base = baseLayout(slide, deck, opts)
  const lines = String(deck.closing?.sub || '').split('\n').map((l) => l.trim()).filter(Boolean)
  if (!lines.length) return base
  const year = Number(String(deck.range?.to || '').slice(0, 4)) || new Date().getFullYear()
  const cari = (id, name) =>
    (deck.sales || []).find((x) => x.id === id) ||
    (deck.sales || []).find((x) => String(x.name || '').trim().toLowerCase() === name.toLowerCase()) ||
    { id: `pantun-${name}`, name }
  const senders = PANTUN.pengirim.map((p) => cari(p.id, p.name))
  const rencana = lines.map((teks, i) => ({
    id: `pantun-${i}`,
    sales: senders[i % senders.length].name,
    teks,
    at: new Date(year, 11, 31, 23, 55 + i).toISOString(),
  }))
  const { susulan } = PANTUN
  const yoga = cari(susulan.id, susulan.sales)
  rencana.push({ id: 'pantun-susulan', sales: yoga.name, teks: susulan.teks, at: new Date(year, 11, 31, 23, 55 + lines.length).toISOString() })
  const plan = baseLayout({ kind: 'plan', key: 'plan', no: slide.no }, { ...deck, sales: [...senders, yoga], rencana, planExpanded: true, planCols: 1, planFontKey: 'pt-bubble', planBoxKey: 'pt-kartu', planOvKey: slide.key }, opts)
  const dx = W - 0.45 - chatCard(deck, 'pt-kartu').w - 0.45
  const panel = plan.elements
    .filter((e) => e.id === 'chat' || e.id.startsWith('rc-'))
    .map((e) => {
      const out = { ...e, id: e.id === 'chat' ? 'chat-pantun' : e.id.replace(/^rc-/, 'pt-'), x: e.x + dx }
      if (e.typing) out.typing = { ...e.typing, x: e.typing.x + dx }
      if (e.id === 'chat') out.items = e.items.map((it) => (it.id === 'pantun-susulan' ? { ...it, pause: susulan.jeda } : it))
      if (e.id === 'rc-h-t') out.text = PANTUN.judul
      return out
    })
  const keep = base.elements.filter((e) => e.id !== 'sub' && !e.id.startsWith('cap-btn'))
  const title = keep.map((e) => (e.id === '!!title' ? { ...e, x: 0.8, y: 2.7, w: 5.6, h: 1.6, size: 44 } : e))
  return { ...base, elements: [...title.filter((e) => !e.id.startsWith('!!no')), ...panel, ...title.filter((e) => e.id.startsWith('!!no'))] }
}

// Kesimpulan: kalimat "; N dari M brand bertarget sudah di atas 75%" ditulis "; N brand bertarget sudah di atas 75%"
// (tanpa "dari M"), dan dibuang sama sekali bila N = 0 supaya kalimat berhenti di capaian tertinggi dan terendah.
const BAGUS = /; (\d+) dari \d+ brand bertarget sudah di atas 75%\./
// Penanda halaman ("halaman 1 dari 2") tidak ditampilkan: di subjudul slide brand (" \u00b7 halaman N dari M") dan sebagai
// subjudul sendiri di slide Canvasing ("Halaman N dari M"). Nomor slide di pojok sudah cukup.
const HALAMAN = / \u00b7 halaman \d+ dari \d+/i
const HALAMAN_SENDIRI = /^halaman \d+ dari \d+$/i
function rapikanTeks(base) {
  let changed = false
  const elements = []
  for (const e of base.elements) {
    const t = typeof e.text === 'string' ? e.text : null
    if (t && HALAMAN_SENDIRI.test(t.trim())) {
      changed = true
      continue
    }
    let next = t
    if (next && HALAMAN.test(next)) next = next.replace(HALAMAN, '')
    if (next && BAGUS.test(next)) next = next.replace(BAGUS, (all, n) => (n === '0' ? '.' : `; ${n} brand bertarget sudah di atas 75%.`))
    if (next !== t) {
      changed = true
      elements.push({ ...e, text: next })
    } else {
      elements.push(e)
    }
  }
  return changed ? { ...base, elements } : base
}

// Item yang dipindahkan admin dari slide lain (deck.moved = [{from, to, id}]): ditempel di atas slide tujuan, lengkap dengan
// isinya bila kartu. Tata letak asal dihitung penuh (termasuk atur tampilan di sana) dengan item itu ditampilkan kembali.
export const MV = 'mv|'
export const mvId = (from, id) => `${MV}${from}|${id}`
function pullMoved(layout, slide, deck, opts) {
  const recs = (deck.moved || []).filter((m) => m && m.to === slide.key && m.from !== slide.key)
  if (!recs.length || opts?._noPull) return layout
  const all = buildSlides(deck)
  const extra = []
  for (const [from, list] of Object.entries(recs.reduce((a, m) => ((a[m.from] ||= []).push(m), a), {}))) {
    const src = all.find((x) => x.key === from)
    if (!src) continue
    const ov = { ...(deck.layoutOv?.[from] || {}) }
    for (const m of list) ov[m.id] = { ...(ov[m.id] || {}), hidden: false }
    const els = layoutSlide(src, { ...deck, layoutOv: { ...deck.layoutOv, [from]: ov } }, { ...opts, _noPull: true }).elements
    for (const m of list) {
      const el = els.find((e) => e.id === m.id)
      if (!el || el.type === 'chat') continue
      for (const e of [el, ...kidsOf(els, el)]) if (e.type !== 'chat') extra.push({ ...e, id: mvId(from, e.id) })
    }
  }
  return extra.length ? { ...layout, elements: [...layout.elements, ...extra] } : layout
}

export function layoutSlide(slide, deck, opts) {
  if (slide.kind === 'closing')
    return applyLayoutOv(pullMoved(applyFonts(closingChat(slide, deck, opts), slide, deck), slide, deck, opts), slide, deck)
  const out = baseLayout(slide, slide.kind === 'plan' ? { ...deck, rencana: planMessages(deck), planExpanded: true } : deck, opts)
  // Slide Masukan (saran) memakai aturan font yang sama dengan slide Rencana (peran font 'sa-*' terdaftar untuk jenis 'plan').
  const fontSlide = slide.kind === 'saran' ? { ...slide, kind: 'plan' } : slide
  const rapi = rapikanTeks(slide.kind === 'cover' ? fillCover(out, deck) : out)
  const fonted = applyFonts(slide.kind === 'sales' ? rapikanGrafik(rapi) : rapi, fontSlide, deck)
  return applyLayoutOv(pullMoved(fonted, slide, deck, opts), slide, deck)
}
