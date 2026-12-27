import { useEffect, useMemo, useState } from 'react'
import { describeActivity, progress, warnings } from '../lib/adminInsights'
import { monthLabel } from '../lib/deckModel'
import { cn } from '../lib/utils'
import { blokirKey, fetchActivity, fetchBlocked, setSalesBlocked } from '../services/deckService'
import { Button } from './ui/button'
import { ManagePanel } from './ManagePanel'
import { Sheet, SheetContent } from './ui/sheet'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

function tone(p) {
  if (p == null) return '#9AA19C'
  if (p < 0.5) return '#D9534F'
  if (p < 0.8) return '#E8A33D'
  return '#18B56E'
}

function formatTime(iso) {
  try {
    return new Date(iso).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  } catch {
    return ''
  }
}

// Menu admin: progres pengisian, peringatan, riwayat aktivitas (hanya membaca),
// dan akses sales (blokir / buka blokir, dengan konfirmasi).
export function AdminDialog({ open, onOpenChange, deck, onGoto, updateSales, addSales, setSalesPhoto, renameSales }) {
  const [tab, setTab] = useState('progres')
  const [acts, setActs] = useState(null)
  const [actErr, setActErr] = useState('')
  const [blocked, setBlocked] = useState(null) // Set nama ternormalisasi, null = belum dimuat
  const [accErr, setAccErr] = useState('')
  const [confirm, setConfirm] = useState(null) // id sales yang menunggu konfirmasi
  const [busy, setBusy] = useState(null)
  const prog = useMemo(() => progress(deck), [deck])
  const warns = useMemo(() => warnings(deck), [deck])
  const warnCount = warns.filter((w) => w.level === 'warn').length
  const complete = prog.filter((p) => p.pct === 1).length

  useEffect(() => {
    if (!open || tab !== 'riwayat') return
    let alive = true
    setActs(null)
    setActErr('')
    fetchActivity()
      .then((d) => alive && setActs(d))
      .catch((e) => alive && setActErr(e.message || 'Gagal memuat riwayat.'))
    return () => {
      alive = false
    }
  }, [open, tab])

  useEffect(() => {
    if (!open || tab !== 'akses') return
    let alive = true
    setBlocked(null)
    setAccErr('')
    setConfirm(null)
    fetchBlocked()
      .then((d) => alive && setBlocked(new Set(d)))
      .catch((e) => alive && setAccErr(e.message || 'Gagal memuat daftar blokir.'))
    return () => {
      alive = false
    }
  }, [open, tab])

  const jump = (id) => {
    onGoto(id)
    onOpenChange(false)
  }

  async function toggle(s, nextBlocked) {
    setBusy(s.id)
    setAccErr('')
    try {
      await setSalesBlocked(s.name, nextBlocked)
      setBlocked((prev) => {
        const next = new Set(prev)
        if (nextBlocked) next.add(blokirKey(s.name))
        else next.delete(blokirKey(s.name))
        return next
      })
      setConfirm(null)
    } catch (e) {
      setAccErr(e.message || 'Gagal mengubah akses.')
    } finally {
      setBusy(null)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="center"
        title="Menu admin"
        description="Progres pengisian, peringatan, riwayat aktivitas, akses sales"
        className="max-h-[86dvh] w-[min(94vw,52rem)] overflow-y-auto"
      >
        <div className="space-y-4">
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList>
              <TabsTrigger value="progres" className="flex-1">Progres</TabsTrigger>
              <TabsTrigger value="peringatan" className="flex-1">
                Peringatan{warnCount ? ` (${warnCount})` : ''}
              </TabsTrigger>
              <TabsTrigger value="riwayat" className="flex-1">Riwayat</TabsTrigger>
              <TabsTrigger value="akses" className="flex-1">Akses</TabsTrigger>
              <TabsTrigger value="kelola" className="flex-1">Kelola</TabsTrigger>
            </TabsList>
          </Tabs>

          {tab === 'progres' && (
            <div className="space-y-3">
              <p className="text-xs text-muted">
                {complete} dari {prog.length} sales sudah lengkap mengisi omzet bulan yang jatuh tempo. Brand yang dilewati tidak dihitung.
              </p>
              {prog.map((p) => (
                <div key={p.id} className="space-y-2 rounded-2xl border border-line bg-white p-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-sm font-semibold">{p.name}</div>
                    <Button size="sm" variant="secondary" onClick={() => jump(p.id)}>
                      Buka
                    </Button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-black/10">
                      <div className="h-full rounded-full" style={{ width: `${(p.pct ?? 0) * 100}%`, background: tone(p.pct) }} />
                    </div>
                    <span className="w-10 text-right text-xs font-semibold tabular-nums">
                      {p.pct == null ? '—' : `${Math.round(p.pct * 100)}%`}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.perMonth.map((m) => (
                      <span
                        key={m.mk}
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[11px]',
                          m.expected === 0 || !m.due
                            ? 'bg-black/5 text-muted'
                            : m.omzet >= m.expected
                              ? 'bg-brand-soft text-brand'
                              : 'bg-amber-100 text-amber-700',
                        )}
                      >
                        {monthLabel(m.mk)} {m.omzet}/{m.expected}
                      </span>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}

          {tab === 'peringatan' && (
            <div className="space-y-2">
              {warns.length === 0 && (
                <p className="rounded-xl bg-brand-soft p-3 text-sm text-brand">Tidak ada temuan. Semua isian lengkap.</p>
              )}
              {warns.map((w, i) => (
                <div key={i} className="flex items-start gap-2 rounded-xl border border-line bg-white p-3">
                  <span
                    className={cn('mt-1.5 size-2 shrink-0 rounded-full', w.level === 'warn' ? 'bg-amber-500' : 'bg-black/25')}
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold">{w.sales}</div>
                    <div className="text-xs text-muted">{w.text}</div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => jump(w.salesId)}>
                    Buka
                  </Button>
                </div>
              ))}
            </div>
          )}

          {tab === 'riwayat' && (
            <div className="space-y-2">
              {actErr && <p className="text-sm text-red-600">{actErr}</p>}
              {!acts && !actErr && <p className="text-sm text-muted">Memuat riwayat…</p>}
              {acts && acts.length === 0 && <p className="text-sm text-muted">Belum ada aktivitas.</p>}
              {acts?.map((a) => {
                const d = describeActivity(a)
                return (
                  <div key={a.id} className="rounded-xl border border-line bg-white p-3">
                    <div className="flex items-baseline justify-between gap-2">
                      <div className="text-xs font-semibold">
                        {a.actor} <span className="font-normal text-muted">· {d.title}</span>
                      </div>
                      <div className="shrink-0 text-[11px] text-muted">{formatTime(a.last_at || a.at)}</div>
                    </div>
                    {d.lines.map((l, i) => (
                      <div key={i} className="mt-0.5 text-xs text-muted">
                        {l}
                      </div>
                    ))}
                  </div>
                )
              })}
              <p className="pt-1 text-[11px] text-muted">Menampilkan 60 aktivitas terbaru.</p>
            </div>
          )}

          {tab === 'kelola' && <ManagePanel deck={deck} updateSales={updateSales} addSales={addSales} setSalesPhoto={setSalesPhoto} renameSales={renameSales} onGoto={jump} />}

          {tab === 'akses' && (
            <div className="space-y-3">
              <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
                Sales yang diblokir tidak bisa masuk dan tidak bisa menyimpan perubahan. Slide dan angka mereka tetap ada dan tidak berubah.
                Blokir langsung berlaku di aplikasi presentasi lama juga, karena memakai daftar yang sama. Admin tidak terpengaruh.
              </p>
              {accErr && <p className="text-sm text-red-600">{accErr}</p>}
              {!blocked && !accErr && <p className="text-sm text-muted">Memuat daftar akses…</p>}
              {blocked &&
                (deck.sales || []).map((s) => {
                  const isBlocked = blocked.has(blokirKey(s.name))
                  const asking = confirm === s.id
                  return (
                    <div key={s.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-white p-3">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-sm font-semibold">{s.name}</div>
                        <span
                          className={cn(
                            'mt-1 inline-block rounded-full px-2 py-0.5 text-[11px] font-medium',
                            isBlocked ? 'bg-red-100 text-red-700' : 'bg-brand-soft text-brand',
                          )}
                        >
                          {isBlocked ? 'Diblokir' : 'Aktif'}
                        </span>
                      </div>
                      {asking ? (
                        <div className="flex items-center gap-2">
                          <span className="text-xs text-muted">{isBlocked ? 'Buka blokir?' : 'Blokir sales ini?'}</span>
                          <Button
                            size="sm"
                            variant={isBlocked ? 'default' : 'outline'}
                            className={isBlocked ? '' : 'border-red-300 text-red-700 hover:bg-red-50'}
                            disabled={busy === s.id}
                            onClick={() => toggle(s, !isBlocked)}
                          >
                            {busy === s.id ? 'Menyimpan…' : isBlocked ? 'Ya, buka' : 'Ya, blokir'}
                          </Button>
                          <Button size="sm" variant="ghost" disabled={busy === s.id} onClick={() => setConfirm(null)}>
                            Batal
                          </Button>
                        </div>
                      ) : (
                        <Button size="sm" variant="outline" onClick={() => setConfirm(s.id)}>
                          {isBlocked ? 'Buka blokir' : 'Blokir'}
                        </Button>
                      )}
                    </div>
                  )
                })}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
