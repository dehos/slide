import { useEffect, useMemo, useState } from 'react'
import {
  ChevronLeft,
  ChevronRight,
  Download,
  LogIn,
  LogOut,
  Move,
  PanelRightClose,
  PanelRightOpen,
  Play,
  ShieldCheck,
} from 'lucide-react'
import { buildSlides } from './lib/deckModel'
import { exportPptx } from './lib/exportPptx'
import { cn } from './lib/utils'
import { APP_VERSION } from './lib/version'
import { currentAdminEmail, logoutAdmin } from './services/deckService'
import { useDeck } from './state/useDeck'
import { setEdit, useLayoutEdit } from './state/layoutEdit'
import { Button } from './components/ui/button'
import { SlideView } from './components/SlideView'
import { SlideList } from './components/SlideList'
import { EditorPanel } from './components/EditorPanel'
import { LayoutOverlay, LayoutToolbar } from './components/LayoutEditor'
import { LoginDialog } from './components/LoginDialog'
import { AdminDialog } from './components/AdminDialog'
import { AppSkeleton } from './components/AppSkeleton'
import { PresentMode } from './components/PresentMode'

const STORE = 'slide.sales'
const STATUS_TEXT = {
  idle: '',
  dirty: 'Perubahan belum tersimpan…',
  saving: 'Menyimpan…',
  saved: 'Tersimpan',
  error: 'Gagal menyimpan, mencoba lagi…',
}

// true bila layar selebar desktop (>= 1024px). Hanya satu tata letak yang dirender dalam satu waktu.
function useIsDesktop() {
  const query = '(min-width: 1024px)'
  const [value, setValue] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const onChange = () => setValue(m.matches)
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [])
  return value
}

export default function App() {
  const [session, setSession] = useState(() => {
    try {
      return JSON.parse(sessionStorage.getItem(STORE) || 'null')
    } catch {
      return null
    }
  })
  const { deck, loadError, status, updateSales, addSales, setSalesPhoto, renameSales, updateTop, saveNow, reload, refreshRencana } = useDeck(session)
  const isDesktop = useIsDesktop()
  const edit = useLayoutEdit() // mode "Atur tampilan" (admin): geser, ubah ukuran, dan ukuran huruf langsung di slide
  const [index, setIndex] = useState(0)
  const [tab, setTab] = useState('edit') // HP: 'edit' atau 'slide'
  const [loginOpen, setLoginOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(false)
  const [presenting, setPresenting] = useState(false)
  const [exporting, setExporting] = useState(false)
  const [exportFailed, setExportFailed] = useState(false)
  const [focus, setFocus] = useState(false) // desktop: sembunyikan daftar slide dan panel agar kanvas lebih besar

  useEffect(() => {
    if (!session) currentAdminEmail().then((email) => email && setSession({ role: 'admin', email }))
  }, [session])

  const slides = useMemo(() => (deck ? buildSlides(deck) : []), [deck])
  const safeIndex = Math.min(index, Math.max(slides.length - 1, 0))
  const slide = slides[safeIndex]
  const editing = edit.on && session?.role === 'admin'
  // Duplikat atau hapus salinan slide: buka slide yang diminta setelah daftar slide diperbarui.
  useEffect(() => {
    if (!edit.goto) return
    const i = slides.findIndex((x) => x.key === edit.goto)
    if (i >= 0) {
      setIndex(i)
      setEdit({ goto: null })
    }
  }, [edit.goto, slides])

  // Editor hanya ada di slide yang boleh diedit pengguna: admin di semua slide, sales hanya di slide brand miliknya
  // dan di slide Rencana (tempat semua sales menulis).
  // Di slide lain (sales lain, Kesimpulan, sampul, penutup) tempat editor dihilangkan, pengguna hanya melihat slide.
  const canEdit = useMemo(() => {
    if (!session || !slide || !deck) return false
    if (session.role === 'admin') return true
    if (slide.kind === 'plan') return true
    if (slide.kind !== 'sales') return false
    const s = deck.sales.find((x) => x.id === slide.salesId)
    return !!s && s.name.trim().toLowerCase() === session.name.trim().toLowerCase()
  }, [session, slide, deck])

  // Panah kiri/kanan pindah slide (tidak aktif saat mengetik di kolom isian atau dialog terbuka).
  useEffect(() => {
    const onKey = (e) => {
      if (presenting || loginOpen || adminOpen) return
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
  }, [presenting, loginOpen, adminOpen, slides.length])

  function onSession(s) {
    setSession(s)
    if (s.role === 'sales') {
      sessionStorage.setItem(STORE, JSON.stringify(s))
      const mine = slides.findIndex(
        (x) => x.kind === 'sales' && deck.sales.find((y) => y.id === x.salesId)?.name.trim().toLowerCase() === s.name.trim().toLowerCase(),
      )
      if (mine >= 0) {
        setIndex(mine)
        setTab('edit')
      }
    }
  }

  async function logout() {
    saveNow()
    sessionStorage.removeItem(STORE)
    if (session?.role === 'admin') await logoutAdmin()
    setAdminOpen(false)
    setEdit({ on: false, selId: null })
    setSession(null)
  }

  async function download() {
    setExporting(true)
    setExportFailed(false)
    try {
      await exportPptx(deck)
    } catch (e) {
      console.error(e)
      setExportFailed(true)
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
  // Skeleton selama data dimuat. showPanel: ada sesi tersimpan, jadi panel edit kemungkinan muncul setelah dimuat.
  if (!deck || !slide) return <AppSkeleton showPanel={!!session} />

  const go = (d) => setIndex(Math.max(0, Math.min(slides.length - 1, safeIndex + d)))

  // Dipakai menu admin: lompat ke slide brand pertama milik sales tertentu.
  const gotoSales = (id) => {
    const i = slides.findIndex((x) => x.kind === 'sales' && x.salesId === id)
    if (i >= 0) {
      setIndex(i)
      setTab('edit')
    }
  }

  const panel = (
    <EditorPanel
      key={slide.key}
      slide={slide}
      deck={deck}
      canEdit={canEdit}
      updateSales={updateSales}
      updateTop={updateTop}
      session={session}
      onRencana={refreshRencana}
    />
  )
  // Saat "Atur tampilan" menyala, panel di samping slide berisi pengaturan tata letak, bukan isian data.
  const side = editing ? <LayoutToolbar slide={slide} slides={slides} deck={deck} updateTop={updateTop} /> : panel

  const alert = (text, action, onClick) => (
    <div role="alert" className="flex items-center gap-3 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
      <span className="min-w-0 flex-1">{text}</span>
      <Button variant="outline" size="sm" onClick={onClick}>
        {action}
      </Button>
    </div>
  )

  const header = (
    <>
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
      {isDesktop && (
        <Button
          variant="ghost"
          size="icon"
          onClick={() => setFocus((f) => !f)}
          aria-label={focus ? 'Tampilkan daftar slide dan panel' : 'Perbesar kanvas'}
          title={focus ? 'Tampilkan daftar slide dan panel' : 'Perbesar kanvas'}
        >
          {focus ? <PanelRightOpen /> : <PanelRightClose />}
        </Button>
      )}
      <Button variant="secondary" size="sm" onClick={() => setPresenting(true)}>
        <Play /> <span className="hidden sm:inline">Presentasi</span>
      </Button>
      {session?.role === 'admin' && (
        <>
          <Button
            variant={editing ? 'default' : 'outline'}
            size="sm"
            aria-label="Atur tampilan slide"
            aria-pressed={editing}
            onClick={() => {
              setEdit({ on: !edit.on, selId: null })
              if (!edit.on) setTab('edit')
            }}
          >
            <Move /> <span className="hidden sm:inline">Atur tampilan</span>
          </Button>
          <Button variant="outline" size="sm" onClick={() => setAdminOpen(true)} aria-label="Menu admin">
            <ShieldCheck /> <span className="hidden sm:inline">Admin</span>
          </Button>
          <Button variant="outline" size="sm" onClick={download} disabled={exporting} aria-label="Unduh PPTX">
            <Download /> <span className="hidden sm:inline">{exporting ? 'Membuat…' : 'PPTX'}</span>
          </Button>
        </>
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
      {session &&
        status === 'error' &&
        alert(
          'Perubahan belum tersimpan, dicoba lagi otomatis. Periksa koneksi. Bila tetap gagal, masuk lagi dan jangan tutup halaman ini.',
          'Masuk lagi',
          () => setLoginOpen(true),
        )}
      {session?.role === 'admin' && exportFailed && alert('File PPTX gagal dibuat.', 'Coba lagi', download)}
    </>
  )

  // Slide sebesar mungkin di ruang yang tersedia (lebar dan tinggi dibatasi, rasio 16:9).
  // Saat "Atur tampilan" menyala, lapisan edit transparan menumpuk di atas slide (kelas sv-edit mematikan transisi
  // supaya elemen mengikuti jari atau kursor tanpa tertinggal).
  const canvas = (
    <div className="flex h-full w-full items-center justify-center">
      <div
        className={cn('relative overflow-hidden rounded-xl border border-line shadow-lg lg:rounded-2xl', editing && 'sv-edit')}
        style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))' }}
      >
        <SlideView slide={slide} deck={deck} />
        {editing && <LayoutOverlay slide={slide} deck={deck} updateTop={updateTop} />}
      </div>
    </div>
  )

  const overlays = (
    <>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} onSession={onSession} />
      {session?.role === 'admin' && (
        <AdminDialog open={adminOpen} onOpenChange={setAdminOpen} deck={deck} onGoto={gotoSales} updateSales={updateSales} addSales={addSales} setSalesPhoto={setSalesPhoto} renameSales={renameSales} />
      )}
      {presenting && (
        <PresentMode slides={slides} deck={deck} index={safeIndex} onIndex={setIndex} onClose={() => setPresenting(false)} />
      )}
    </>
  )

  if (isDesktop) {
    // Panel kanan hanya terbuka di slide yang boleh diedit; di slide lain lebarnya menutup (kanvas melebar).
    const showPanel = !focus && canEdit
    return (
      <div className="sk-fade flex h-full flex-col pt-[env(safe-area-inset-top)]">
        {header}
        <div className="flex min-h-0 flex-1">
          {!focus && (
            <aside className="w-56 shrink-0 overflow-y-auto border-r border-line bg-cream">
              <SlideList slides={slides} deck={deck} index={safeIndex} onSelect={setIndex} />
            </aside>
          )}
          <main className="min-h-0 min-w-0 flex-1 p-5 [container-type:size]">{canvas}</main>
          <aside
            className={cn(
              'shrink-0 overflow-hidden bg-ivory transition-[width] duration-300',
              showPanel ? 'w-96 border-l border-line' : 'w-0',
            )}
            inert={!showPanel}
          >
            <div className="scroll-thin h-full w-96 overflow-y-auto p-4">{canEdit && side}</div>
          </aside>
        </div>
        {overlays}
      </div>
    )
  }

  // HP: slide selalu terlihat di atas, panel edit menempel di bawahnya (tidak menutupi slide),
  // jadi perubahan angka langsung kelihatan saat mengetik. Di slide yang tidak boleh diedit,
  // tab Edit hilang dan yang tersisa hanya kisi slide.
  const activeTab = canEdit ? tab : 'slide'
  const tabItems = canEdit
    ? [
        ['edit', 'Edit'],
        ['slide', `Slide ${safeIndex + 1}/${slides.length}`],
      ]
    : [['slide', `Slide ${safeIndex + 1}/${slides.length}`]]
  return (
    <div className="sk-fade flex h-full flex-col pt-[env(safe-area-inset-top)]">
      {header}
      <main className="h-[36dvh] shrink-0 bg-cream p-2 [container-type:size] landscape:h-[52dvh]">{canvas}</main>
      <section className="flex min-h-0 flex-1 flex-col rounded-t-2xl border-t border-line bg-ivory shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
        <div className="flex items-center gap-2 border-b border-line p-2">
          <Button variant="outline" size="icon" onClick={() => go(-1)} disabled={safeIndex === 0} aria-label="Slide sebelumnya">
            <ChevronLeft />
          </Button>
          <div className="flex flex-1 rounded-xl bg-black/5 p-1" role="tablist">
            {tabItems.map(([key, label]) => (
              <button
                key={key}
                role="tab"
                aria-selected={activeTab === key}
                onClick={() => setTab(key)}
                className={cn(
                  'flex-1 rounded-lg px-2 py-2 text-xs font-medium transition',
                  activeTab === key ? 'bg-ivory text-brand shadow-sm' : 'text-muted',
                )}
              >
                {label}
              </button>
            ))}
          </div>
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
        <div className="scroll-thin min-h-0 flex-1 overflow-y-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))]">
          {activeTab === 'edit' ? (
            side
          ) : (
            <SlideList
              variant="grid"
              slides={slides}
              deck={deck}
              index={safeIndex}
              onSelect={(i) => {
                setIndex(i)
                setTab('edit')
              }}
            />
          )}
        </div>
      </section>
      {overlays}
    </div>
  )
}
