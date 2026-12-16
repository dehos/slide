import { useCallback, useEffect, useRef, useState } from 'react'
import { CircleAlert, Eye, EyeOff, Info, LoaderCircle, RefreshCw } from 'lucide-react'
import { fetchSalesNames, loginAdmin, loginSales } from '../services/deckService'
import { Button } from './ui/button'
import { Input, NativeSelect } from './ui/input'
import { Label } from './ui/label'
import { Sheet, SheetContent } from './ui/sheet'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

// Memakai sistem login lama: sales = nama + password (fungsi lp_sales_login),
// admin = username + password (edge function login-username, tanpa email).
// Daftar nama sales datang dari lp_sales_names (sudah tanpa sales yang diblokir dan tanpa admin).
export function LoginDialog({ open, onOpenChange, onSession }) {
  const [tab, setTab] = useState('sales')
  const [names, setNames] = useState([])
  const [namesState, setNamesState] = useState('loading') // loading | ok | error
  const [name, setName] = useState('')
  const [pass, setPass] = useState('')
  const [username, setUsername] = useState('')
  const [showPass, setShowPass] = useState(false)
  const [capsOn, setCapsOn] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const formRef = useRef(null)
  const nameRef = useRef(null)
  const userRef = useRef(null)
  const passRef = useRef(null)

  const loadNames = useCallback(() => {
    setNamesState('loading')
    fetchSalesNames()
      .then((list) => {
        setNames(list)
        setNamesState('ok')
        // Nama yang dipilih sebelumnya bisa saja sudah diblokir atau dihapus.
        setName((cur) => (list.includes(cur) ? cur : ''))
      })
      .catch(() => setNamesState('error'))
  }, [])

  // Daftar dimuat ulang setiap dialog dibuka, supaya perubahan blokir admin langsung berlaku.
  useEffect(() => {
    if (open) loadNames()
  }, [open, loadNames])

  // Dialog ditutup: bersihkan sisa isian sensitif.
  useEffect(() => {
    if (!open) {
      setPass('')
      setShowPass(false)
      setCapsOn(false)
      setErr('')
    }
  }, [open])

  // Kursor langsung ke kolom pertama saat dialog dibuka atau tab diganti.
  useEffect(() => {
    if (!open) return
    const t = setTimeout(() => (tab === 'sales' ? nameRef : userRef).current?.focus(), 80)
    return () => clearTimeout(t)
  }, [open, tab])

  const ready = tab === 'sales' ? !!name && !!pass : !!username.trim() && !!pass

  function shake() {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    formRef.current?.animate(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-7px)' },
        { transform: 'translateX(7px)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 320, easing: 'ease-in-out' },
    )
  }

  function fail(message) {
    setErr(message)
    shake()
    // Password dibiarkan supaya bisa diintip dan dibetulkan; langsung terpilih agar mudah diganti.
    passRef.current?.focus()
    passRef.current?.select()
  }

  async function submit(e) {
    e.preventDefault()
    if (!ready || busy) return
    setBusy(true)
    setErr('')
    try {
      if (tab === 'sales') {
        const d = await loginSales(name, pass)
        if (!d) return fail('Nama atau password salah, atau akses dihentikan admin.')
        onSession({ role: 'sales', name, pass })
      } else {
        await loginAdmin(username, pass)
        onSession({ role: 'admin', username: username.trim().toLowerCase() })
      }
      setPass('')
      setShowPass(false)
      onOpenChange(false)
    } catch (e2) {
      fail(e2.message || 'Gagal masuk.')
    } finally {
      setBusy(false)
    }
  }

  const trackCaps = (e) => setCapsOn(!!e.getModifierState?.('CapsLock'))

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="center" title="Masuk untuk mengedit">
        <form ref={formRef} onSubmit={submit} className="space-y-4">
          <Tabs
            value={tab}
            onValueChange={(v) => {
              setTab(v)
              setErr('')
              setPass('')
              setShowPass(false)
              setCapsOn(false)
            }}
          >
            <TabsList>
              <TabsTrigger value="sales" className="flex-1">Sales</TabsTrigger>
              <TabsTrigger value="admin" className="flex-1">Admin</TabsTrigger>
            </TabsList>
          </Tabs>

          <p className="flex items-start gap-1.5 text-xs text-muted">
            <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
            {tab === 'sales'
              ? 'Pilih nama Anda lalu isi password. Anda hanya bisa mengedit slide milik sendiri.'
              : 'Masuk dengan username dan password admin untuk mengelola semua slide.'}
          </p>

          {tab === 'sales' ? (
            <div className="space-y-1.5">
              <Label htmlFor="lg-name">Nama</Label>
              <NativeSelect
                id="lg-name"
                ref={nameRef}
                value={name}
                disabled={namesState !== 'ok' || names.length === 0}
                className={namesState === 'loading' ? 'animate-pulse' : undefined}
                onChange={(e) => {
                  setName(e.target.value)
                  setErr('')
                  if (e.target.value) passRef.current?.focus()
                }}
                required
              >
                <option value="">
                  {namesState === 'loading'
                    ? 'Memuat daftar nama…'
                    : namesState === 'error'
                      ? 'Daftar nama gagal dimuat'
                      : names.length === 0
                        ? 'Belum ada sales aktif'
                        : 'Pilih nama…'}
                </option>
                {names.map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </NativeSelect>
              {namesState === 'error' && (
                <div className="flex items-center gap-2 text-xs text-red-600">
                  <span>Tidak bisa mengambil daftar nama.</span>
                  <button
                    type="button"
                    onClick={loadNames}
                    className="inline-flex items-center gap-1 font-medium underline underline-offset-2"
                  >
                    <RefreshCw className="size-3" aria-hidden /> Coba lagi
                  </button>
                </div>
              )}
              {namesState === 'ok' && names.length === 0 && (
                <p className="text-xs text-muted">Semua sales sedang tidak aktif. Hubungi admin.</p>
              )}
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="lg-user">Username admin</Label>
              <Input
                id="lg-user"
                ref={userRef}
                type="text"
                autoComplete="username"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={32}
                value={username}
                onChange={(e) => {
                  setUsername(e.target.value)
                  setErr('')
                }}
                required
              />
              <p className="text-xs text-muted">Bukan email. Huruf besar atau kecil tidak berpengaruh.</p>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor="lg-pass">Password</Label>
            <div className="relative">
              <Input
                id="lg-pass"
                ref={passRef}
                type={showPass ? 'text' : 'password'}
                autoComplete="current-password"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                className="pr-11"
                value={pass}
                onChange={(e) => {
                  setPass(e.target.value)
                  setErr('')
                }}
                onKeyDown={trackCaps}
                onKeyUp={trackCaps}
                onBlur={() => setCapsOn(false)}
                aria-invalid={!!err}
                aria-describedby="lg-pass-hint"
                required
              />
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()} // fokus tetap di kolom password
                onClick={() => setShowPass((s) => !s)}
                aria-label={showPass ? 'Sembunyikan password' : 'Intip password'}
                aria-pressed={showPass}
                title={showPass ? 'Sembunyikan password' : 'Intip password'}
                className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-xl text-muted transition hover:text-brand focus-visible:text-brand focus-visible:outline-none"
              >
                {showPass ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
            <p id="lg-pass-hint" className="text-xs text-muted">
              {capsOn ? (
                <span className="font-medium text-amber-600">Caps Lock sedang aktif.</span>
              ) : tab === 'sales' ? (
                'Lupa password? Hubungi admin.'
              ) : (
                'Percobaan salah berulang akan dikunci sementara.'
              )}
            </p>
          </div>

          {err && (
            <p role="alert" className="flex items-start gap-1.5 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
              <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {err}
            </p>
          )}

          <Button type="submit" className="w-full" disabled={busy || !ready}>
            {busy ? (
              <>
                <LoaderCircle className="animate-spin" /> Memeriksa…
              </>
            ) : (
              'Masuk'
            )}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  )
}
