// Dipakai SlideView dan exportPptx lewat vite.config.js (menggantikan './layout' -> canvasSlide.js -> berkas ini).
// Khusus slide Rencana: pesan yang dipakai adalah daftar semua sales (yang belum menulis tampil "Belum ada rencana"),
// bukan hanya pesan yang sudah ditulis. Khusus sampul: sub judul diisi otomatis (lihat fillCover).
import { layoutSlide as baseLayout } from './canvasSlide'
import { monthLabel, monthsInRange } from './deckModel'
import { planMessages } from './chat'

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
    periode = months.length === 1 ? a : a.split(' ')[1] === z.split(' ')[1] ? `${a.split(' ')[0]} – ${z}` : `${a} – ${z}`
  }
  const fill = (e) => {
    if (e.id !== '!!sub' || !/\{(periode|jumlah)\}/.test(e.text || '')) return e
    const text = e.text.replaceAll('{periode}', periode).replaceAll('{jumlah}', String((deck.sales || []).length))
    return { ...e, text, size: 11, y: 4.35, h: 1.0 }
  }
  return { ...base, elements: base.elements.filter((e) => e.id !== 'stat-n').map(fill) }
}

export function layoutSlide(slide, deck, opts) {
  const out = baseLayout(slide, slide.kind === 'plan' ? { ...deck, rencana: planMessages(deck), planExpanded: true } : deck, opts)
  return slide.kind === 'cover' ? fillCover(out, deck) : out
}
