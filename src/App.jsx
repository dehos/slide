import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  LogIn,
  LogOut,
  Pencil,
  PanelRightClose,
  PanelRightOpen,
  Play,
} from 'lucide-react'
import { buildSlides } from './lib/deckModel'
import { exportPptx } from './lib/exportPptx'
import { cn } from './lib/utils'
import { APP_VERSION } from './lib/version'
import { currentAdminEmail, logoutAdmin } from './services/deckService'
import { useDeck } from './state/useDeck'
import { Button } from './components/ui/button'
import { Sheet, SheetContent } from './components/ui/sheet'
import { SlideView } from './components/SlideView'
import { SlideList } from './components/SlideList'
import { EditorPanel } from './components/EditorPanel'
import { LoginDialog } from './components/LoginDialog'
import { PresentMode } from './components/PresentMode'

const STORE = 'slide.sales'
const STATUS_TEXT = {
  idle: '',
  dirty: 'Perubahan belum tersimpan…',
  saving: 'Menyimpan…',
  saved: 'Tersimpan',
  error: 'Gagal menyimpan, mencoba lagi…',
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORE) || 'null')
    } catch {
      return null
    }
  })
  const { deck, loadError, status, updateSales, updateTop, saveNow, reload } = useDeck(session)
  const [index, setIndex] = useState(0)
  const [loginOpen, setLoginOpen] = useState(false)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [focus, setFocus] = useState(false) // desktop: sembunyikan daftar slide dan panel agar kanvas lebih besar

  useEffect(() => {
    if (!session) currentAdminEmail().then((email) => email && setSession({ role: 'admin', email }))
  }, [session])

  const slides = useMemo(() => (deck ? buildSlides(deck) : []), [deck])
  const safeIndex = Math.min(index, Math.max(slides.length - 1, 0))
  const slide = slides[safeIndex]

  const canEdit = useMemo(() => {
    if (!session || !slide || !deck) return false
    if (session.role === 'admin') return true
    if (slide.kind !== 'sales') return false
    const s = deck.sales.find((x) => x.id === slide.salesId)
    return !!s && s.name.trim().toLowerCase() === session.name.trim().toLowerCase()
  }, [session, slide, deck])

  // Panah kiri/kanan pindah slide (tidak aktif saat mengetik di kolom isian atau ada dialog terbuka).
  useEffect(() => {
    const onKey = (e) => {
      if (presenting || loginOpen || sheetOpen) return
      const t = e.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      const max = slides.length - 1
      if (['ArrowRight', 'ArrowDown', 'PageDown'].includes(e.key)) {
        e.preventDefault()
        setIndex((i) => Math.min(Math.min(i, max) + 1, max))
      } else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) {
        e.preventDefault()
        setIndex((i) => Math.max(Math.min(i, max) - 1, 0))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [presenting, loginOpen, sheetOpen, slides.length])

  function onSession(s) {
    setSession(s)
    if (s.role === 'sales') {
      sessionStorage.setItem(STORE, JSON.stringify(s))
      const mine = slides.findIndex(
        (x) => x.kind === 'sales' && deck.sales.find((y) => y.id === x.salesId)?.name.trim().toLowerCase() === s.name.trim().toLowerCase(),
      )
      if (mine >= 0) setIndex(mine)
    }
  }

  async function logout() {
    saveNow()
    sessionStorage.removeItem(STORE)
    if (session?.role === 'admin') await logoutAdmin()
    setSession(null)
  }

  async function download() {
    setExporting(true)
    try {
      await exportPptx(deck)
    } finally {
      setExporting(false)
    }
  }

  if (loadError) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-sm text-muted">Data presentasi gagal dimuat: {loadError}</p>
        <Button onClick={reload}>Coba lagi</Button>
        <span className="text-[11px] text-muted">{APP_VERSION}</span>
      </div>
    )
  }
  if (!deck || !slide) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-1 text-sm text-muted">
        <span>Memuat presentasi…</span>
        <span className="text-[11px]">{APP_VERSION}</span>
      </div>
    )
  }

  const go = (d) => setIndex(Math.max(0, Math.min(slides.length - 1, safeIndex + d)))

  const panel = (
    <EditorPanel key={slide.key} slide={slide} deck={deck} canEdit={canEdit} updateSales={updateSales} updateTop={updateTop} />
  )

  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]">
      <header className="flex items-center gap-2 border-b border-line bg-ivory px-3 py-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <div className="truncate text-sm font-semibold">{deck.cover?.title || 'Presentasi'}</div>
            <span
              className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand"
              title="Versi aplikasi"
            >
              {APP_VERSION}
            </span>
          </div>
          <div className="truncate text-[11px] text-muted">
            {session ? `${session.role === 'admin' ? 'Admin' : session.name} · ` : 'Lihat saja · '}
            {STATUS_TEXT[status] || `Slide ${safeIndex + 1} dari ${slides.length}`}
          </div>
        </div>
        <Button
          variant="ghost"
          size="icon"
          className="hidden lg:inline-flex"
          onClick={() => setFocus((f) => !f)}
          aria-label={focus ? 'Tampilkan daftar slide dan panel' : 'Perbesar kanvas'}
          title={focus ? 'Tampilkan daftar slide dan panel' : 'Perbesar kanvas'}
        >
          {focus ? <PanelRightOpen /> : <PanelRightClose />}
        </Button>
        <Button variant="secondary" size="sm" onClick={() => setPresenting(true)}>
          <Play /> <span className="hidden sm:inline">Presentasi</span>
        </Button>
        {session?.role === 'admin' && (
          <Button variant="outline" size="sm" onClick={download} disabled={exporting}>
            <Download /> <span className="hidden sm:inline">{exporting ? 'Membuat…' : 'PPTX'}</span>
          </Button>
        )}
        {session ? (
          <Button variant="ghost" size="icon" onClick={logout} aria-label="Keluar">
            <LogOut />
          </Button>
        ) : (
          <Button size="sm" onClick={() => setLoginOpen(true)}>
            <LogIn /> Masuk
          </Button>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside
          className={cn(
            'order-3 border-t border-line bg-cream lg:order-1 lg:w-56 lg:shrink-0 lg:border-r lg:border-t-0 lg:overflow-y-auto',
            focus && 'lg:hidden',
          )}
        >
          <SlideList slides={slides} deck={deck} index={safeIndex} onSelect={setIndex} />
        </aside>

        {/* Kanvas mengisi seluruh ruang yang tersedia: lebar dan tinggi sama-sama dibatasi (rasio 16:9). */}
        <main className="order-1 min-h-0 min-w-0 flex-1 p-2 [container-type:size] lg:order-2 lg:p-5">
          <div className="flex h-full w-full items-center justify-center">
            <div
              className="overflow-hidden rounded-xl border border-line shadow-lg lg:rounded-2xl"
              style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
            >
              <SlideView slide={slide} deck={deck} />
            </div>
          </div>
        </main>

        <aside
          className={cn(
            'scroll-thin order-4 hidden overflow-y-auto border-l border-line bg-ivory p-4 lg:order-3 lg:w-80 lg:shrink-0',
            !focus && 'lg:block',
          )}
        >
          {panel}
        </aside>
      </div>

      <div className="flex items-center gap-2 border-t border-line bg-ivory p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden">
        <Button variant="outline" size="icon" onClick={() => go(-1)} disabled={safeIndex === 0} aria-label="Slide sebelumnya">
          <ChevronLeft />
        </Button>
        <Button className="flex-1" onClick={() => setSheetOpen(true)}>
          <Pencil /> {canEdit ? 'Edit slide' : 'Detail slide'}
          <span className="text-xs opacity-70">
            {safeIndex + 1}/{slides.length}
          </span>
        </Button>
        <Button
          variant="outline"
          size="icon"
          onClick={() => go(1)}
          disabled={safeIndex === slides.length - 1}
          aria-label="Slide berikutnya"
        >
          <ChevronRight />
        </Button>
      </div>

      <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
        <SheetContent title={`Slide ${safeIndex + 1}`}>{panel}</SheetContent>
      </Sheet>

      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} onSession={onSession} />

      {presenting && (
        <PresentMode slides={slides} deck={deck} index={safeIndex} onIndex={setIndex} onClose={() => setPresenting(false)} />
      )}
    </div>
  )
}
