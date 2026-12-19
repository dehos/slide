// Dipakai SlideView dan exportPptx lewat vite.config.js (menggantikan './layout' -> canvasSlide.js -> berkas ini).
// Khusus slide Rencana: pesan yang dipakai adalah daftar semua sales (yang belum menulis tampil "Belum ada rencana"),
// bukan hanya pesan yang sudah ditulis. Slide lain tidak disentuh.
import { layoutSlide as baseLayout } from './canvasSlide'
import { planMessages } from './chat'

export * from './canvasSlide'

export function layoutSlide(slide, deck, opts) {
  return baseLayout(slide, slide.kind === 'plan' ? { ...deck, rencana: planMessages(deck), planExpanded: true } : deck, opts)
}
