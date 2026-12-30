import { cn } from '../lib/utils'
import { SlideView } from './SlideView'

// variant "rail": kolom vertikal di desktop. variant "grid": kisi thumbnail di HP.
// Thumbnail memakai SlideView lite (tanpa blur latar dan bayangan) agar daftar panjang tetap ringan.
export function SlideList({ slides, deck, index, onSelect, variant = 'rail' }) {
  const grid = variant === 'grid'
  return (
    <div
      className={cn(
        'scroll-thin',
        grid ? 'grid grid-cols-2 gap-2 sm:grid-cols-3' : 'flex flex-col gap-2 overflow-y-auto p-3',
      )}
    >
      {slides.map((s, i) => (
        <button
          key={s.key}
          onClick={() => onSelect(i)}
          className={cn(
            'rounded-xl p-1 text-left transition',
            grid ? 'flex flex-col gap-1' : 'flex w-full items-start gap-2',
            i === index ? 'bg-brand-soft ring-2 ring-brand' : 'hover:bg-black/5',
          )}
          aria-label={`Slide ${i + 1}`}
          aria-current={i === index}
        >
          <span className={cn('text-[11px] text-muted', grid ? 'px-1' : 'w-5 pt-1 text-right')}>{i + 1}</span>
          <span
            className={cn(
              'pointer-events-none block overflow-hidden rounded-md border border-line',
              grid ? 'w-full' : 'min-w-0 flex-1',
            )}
          >
            <SlideView slide={s} deck={deck} lite />
          </span>
        </button>
      ))}
      <details className={cn('rounded-xl border border-line p-2 text-xs text-muted', grid && 'col-span-full')}>
        <summary className="cursor-pointer font-medium">Cara pakai</summary>
        <ul className="mt-2 list-disc space-y-1 pl-4">
          <li>Sales: tekan Masuk, lalu isi angka di slide brand Anda. Simpan berjalan otomatis; tunggu “Tersimpan” sebelum menutup halaman.</li>
          <li>Rencana: buka slide Rencana untuk menulis pesan.</li>
          <li>Salah hapus brand atau foto: tekan “Urungkan” dalam 10 detik.</li>
          <li>Admin: tombol Admin untuk sales dan brand, “Atur tampilan” untuk tata letak, PPTX untuk mengunduh.</li>
        </ul>
      </details>
    </div>
  )
}
