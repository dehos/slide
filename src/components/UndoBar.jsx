import { useEffect, useState } from 'react'

// Bilah "Urungkan" setelah tindakan hapus atau isi otomatis. Hilang sendiri setelah 10 detik.
export const offerUndo = (text, undo) => window.dispatchEvent(new CustomEvent('slide-undo', { detail: { text, undo } }))

export function UndoBar() {
  const [item, setItem] = useState(null)
  useEffect(() => {
    const on = (e) => setItem(e.detail)
    window.addEventListener('slide-undo', on)
    return () => window.removeEventListener('slide-undo', on)
  }, [])
  useEffect(() => {
    if (!item) return
    const t = setTimeout(() => setItem(null), 10000)
    return () => clearTimeout(t)
  }, [item])
  if (!item) return null
  return (
    <div
      role="status"
      // pointer-events dan stopPropagation: tetap bisa diklik saat dialog admin terbuka, tanpa menutup dialog.
      onPointerDown={(e) => e.stopPropagation()}
      className="pointer-events-auto fixed inset-x-3 bottom-3 z-[60] mx-auto flex max-w-sm items-center gap-3 rounded-xl bg-neutral-900 px-3 py-2 text-xs text-white shadow-lg"
    >
      <span className="min-w-0 flex-1">{item.text}</span>
      <button
        className="rounded-lg px-2 py-1 font-semibold underline"
        onClick={() => {
          item.undo()
          setItem(null)
        }}
      >
        Urungkan
      </button>
    </div>
  )
}
