import { useCallback, useEffect, useRef } from 'react'
import { X } from 'lucide-react'
import { SlideView } from './SlideView'

export function PresentMode({ slides, deck, index, onIndex, onClose }) {
  const ref = useRef(null)
  // onClose dibuat baru setiap App dirender; simpan di ref supaya efek layar penuh
  // hanya berjalan sekali dan tidak keluar-masuk fullscreen tiap pindah slide.
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })
  const last = slides.length - 1
  const go = useCallback((i) => onIndex(Math.max(0, Math.min(last, i))), [last, onIndex])

  useEffect(() => {
    ref.current?.requestFullscreen?.().catch(() => {})
    const onFs = () => {
      if (!document.fullscreenElement) closeRef.current()
    }
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {})
    }
  }, [])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') closeRef.current()
      else if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) go(index + 1)
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) go(index - 1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go, index])

  // Ketuk sisi kiri = mundur, sisi kanan = maju (untuk smartphone).
  const tap = (e) => {
    const r = e.currentTarget.getBoundingClientRect()
    go(e.clientX - r.left < r.width / 3 ? index - 1 : index + 1)
  }

  return (
    <div ref={ref} className="fixed inset-0 z-50 flex items-center justify-center bg-black" onClick={tap}>
      <div style={{ width: 'min(100vw, calc(100dvh * 16 / 9))' }}>
        <SlideView slide={slides[index]} deck={deck} />
      </div>
      <button
        onClick={(e) => { e.stopPropagation(); onClose() }}
        className="absolute right-3 top-3 rounded-full bg-white/15 p-2 text-white backdrop-blur"
        aria-label="Keluar dari mode presentasi"
      >
        <X className="size-5" />
      </button>
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/15 px-3 py-1 text-xs text-white backdrop-blur">
        {index + 1} / {slides.length}
      </div>
    </div>
  )
}
