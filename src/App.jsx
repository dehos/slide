import { useEffect, useMemo, useState } from 'react'
import { Download, LogIn, LogOut, Pencil, Play } from 'lucide-react'
import { buildSlides } from './lib/deckModel'
import { exportPptx } from './lib/exportPptx'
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
        <aside className="order-3 border-t border-line bg-cream lg:order-1 lg:w-56 lg:shrink-0 lg:border-r lg:border-t-0 lg:overflow-y-auto">
          <SlideList slides={slides} deck={deck} index={safeIndex} onSelect={setIndex} />
        </aside>

        <main className="order-1 flex min-h-0 flex-1 items-center justify-center p-3 lg:order-2 lg:p-8">
          <div className="w-full max-w-5xl overflow-hidden rounded-2xl border border-line shadow-lg">
            <SlideView slide={slide} deck={deck} />
          </div>
        </main>

        <aside className="scroll-thin order-4 hidden overflow-y-auto border-l border-line bg-ivory p-4 lg:order-3 lg:block lg:w-80 lg:shrink-0">
          {panel}
        </aside>
      </div>

      <div className="border-t border-line bg-ivory p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] lg:hidden">
        <Button className="w-full" onClick={() => setSheetOpen(true)}>
          <Pencil /> {canEdit ? 'Edit slide' : 'Detail slide'}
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
