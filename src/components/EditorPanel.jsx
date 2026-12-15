import { useRef, useState } from 'react'
import { LogIn } from 'lucide-react'
import { dots, monthLabel, monthsInRange, pctOf, rupiah, toNum } from '../lib/deckModel'
import { Button } from './ui/button'
import { Input, Textarea } from './ui/input'
import { Label } from './ui/label'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

function Field({ label, htmlFor, children }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

// Kolom nominal: awalan Rp, rata kanan, pilih semua saat disentuh, keyboard angka.
function MoneyInput({ id, value, onChange, disabled }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-muted">Rp</span>
      <Input
        id={id}
        data-nav="true"
        inputMode="numeric"
        enterKeyHint="next"
        placeholder="0"
        disabled={disabled}
        className="pl-9 text-right tabular-nums"
        value={dots(value)}
        onFocus={(e) => e.target.select()}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      />
    </div>
  )
}

function pctTone(p) {
  if (p < 0.5) return '#D9534F'
  if (p < 0.8) return '#E8A33D'
  return '#2E9E5B'
}

// Umpan balik langsung: persen capaian muncul begitu omzet dan target terisi.
function Progress({ c }) {
  const p = pctOf(c)
  if (p != null) {
    return (
      <div className="flex items-center gap-2">
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/10">
          <div className="h-full rounded-full" style={{ width: `${Math.min(p, 1) * 100}%`, background: pctTone(p) }} />
        </div>
        <span className="text-xs font-semibold tabular-nums" style={{ color: pctTone(p) }}>
          {Math.round(p * 100)}%
        </span>
      </div>
    )
  }
  if (toNum(c.total) != null) return <p className="text-xs text-muted">Isi target untuk melihat persen capaian.</p>
  return <p className="text-xs text-muted">Isi omzet bulan ini.</p>
}

function CoverPanel({ deck, canEdit, updateTop }) {
  const c = deck.cover || {}
  const set = (k) => (e) => updateTop('cover', { ...c, [k]: e.target.value })
  const range = deck.range || {}
  const setRange = (k) => (e) => e.target.value && updateTop('range', { ...range, [k]: e.target.value })
  return (
    <div className="space-y-4">
      <Field label="Judul">
        <Input value={c.title || ''} onChange={set('title')} disabled={!canEdit} />
      </Field>
      <Field label="Sub judul">
        <Input value={c.sub || ''} onChange={set('sub')} disabled={!canEdit} />
      </Field>
      <Field label="Pembuat">
        <Input value={c.audience || ''} onChange={set('audience')} disabled={!canEdit} />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Bulan awal">
          <Input type="month" value={range.from || ''} onChange={setRange('from')} disabled={!canEdit} />
        </Field>
        <Field label="Bulan akhir">
          <Input type="month" value={range.to || ''} onChange={setRange('to')} disabled={!canEdit} />
        </Field>
      </div>
      <p className="text-xs text-muted">Rentang bulan berlaku untuk semua slide (maksimal 6 bulan).</p>
    </div>
  )
}

function ClosingPanel({ deck, canEdit, updateTop }) {
  const c = deck.closing || {}
  const set = (k) => (e) => updateTop('closing', { ...c, [k]: e.target.value })
  return (
    <div className="space-y-4">
      <Field label="Judul">
        <Input value={c.title || ''} onChange={set('title')} disabled={!canEdit} />
      </Field>
      <Field label="Teks penutup">
        <Textarea value={c.sub || ''} onChange={set('sub')} disabled={!canEdit} rows={5} />
      </Field>
    </div>
  )
}

function SalesPanel({ slide, deck, canEdit, updateSales }) {
  const ref = useRef(null)
  const sales = deck.sales.find((s) => s.id === slide.salesId)
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const [picked, setPicked] = useState(null)
  const month = months.includes(picked) ? picked : months[months.length - 1]
  if (!sales) return null
  const prevMonth = months[months.indexOf(month) - 1]

  const setCell = (brandId, field, value) =>
    updateSales(sales.id, (s) => {
      const data = s.data || {}
      const m = data[month] || {}
      return { ...s, data: { ...data, [month]: { ...m, [brandId]: { ...(m[brandId] || {}), [field]: value } } } }
    })

  // Enter = pindah ke kolom berikutnya (praktis untuk mengisi banyak angka berturut-turut).
  const onKeyDown = (e) => {
    if (e.key !== 'Enter' || e.target.dataset?.nav !== 'true') return
    e.preventDefault()
    const all = [...ref.current.querySelectorAll('input[data-nav="true"]:not([disabled])')]
    const next = all[all.indexOf(e.target) + 1]
    if (next) next.focus()
    else e.target.blur()
  }

  return (
    <div ref={ref} onKeyDown={onKeyDown} className="space-y-4">
      <div>
        <div className="text-xs text-muted">Sales</div>
        <div className="text-base font-semibold">{sales.name}</div>
      </div>
      {months.length > 0 && (
        <Tabs value={month} onValueChange={setPicked}>
          <TabsList>
            {months.map((m) => (
              <TabsTrigger key={m} value={m}>
                {monthLabel(m)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {slide.brands.length === 0 && <p className="text-sm text-muted">Sales ini belum punya brand.</p>}
      {slide.brands.map((b) => {
        const c = sales.data?.[month]?.[b.id] || {}
        const prevTarget = prevMonth ? sales.data?.[prevMonth]?.[b.id]?.target : null
        return (
          <div key={b.id} className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-sm font-semibold text-brand">{b.name}</div>
              <label className="flex items-center gap-1.5 text-[11px] text-muted">
                <input
                  type="checkbox"
                  className="size-4 accent-[#1b5e3a]"
                  checked={!!c.skip}
                  disabled={!canEdit}
                  onChange={(e) => setCell(b.id, 'skip', e.target.checked)}
                />
                Lewati bulan ini
              </label>
            </div>
            {c.skip ? (
              <p className="text-xs text-muted">Brand ini dilewati untuk {monthLabel(month)} dan tidak dihitung.</p>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-2">
                  <Field label="Omzet" htmlFor={`${b.id}-${month}-total`}>
                    <MoneyInput id={`${b.id}-${month}-total`} value={c.total} disabled={!canEdit} onChange={(v) => setCell(b.id, 'total', v)} />
                  </Field>
                  <Field label="Target" htmlFor={`${b.id}-${month}-target`}>
                    <MoneyInput id={`${b.id}-${month}-target`} value={c.target} disabled={!canEdit} onChange={(v) => setCell(b.id, 'target', v)} />
                  </Field>
                </div>
                {canEdit && toNum(prevTarget) && !toNum(c.target) && (
                  <button
                    type="button"
                    className="w-full rounded-lg bg-brand-soft px-3 py-2 text-left text-xs font-medium text-brand hover:bg-brand-soft/70"
                    onClick={() => setCell(b.id, 'target', String(prevTarget))}
                  >
                    Pakai target {monthLabel(prevMonth)}: {rupiah(toNum(prevTarget))}
                  </button>
                )}
                <Progress c={c} />
              </>
            )}
          </div>
        )
      })}
      <Field label="Catatan" htmlFor={`${sales.id}-note`}>
        <Textarea
          id={`${sales.id}-note`}
          rows={3}
          maxLength={300}
          disabled={!canEdit}
          value={sales.note || ''}
          onChange={(e) => updateSales(sales.id, (s) => ({ ...s, note: e.target.value }))}
        />
        <p className="text-right text-[11px] text-muted">{(sales.note || '').length}/300</p>
      </Field>
    </div>
  )
}

export function EditorPanel({ slide, deck, canEdit, loggedIn, onLogin, updateSales, updateTop }) {
  const isSummary = slide.kind === 'summary'
  const sales = isSummary ? deck.sales.find((s) => s.id === slide.salesId) : null
  return (
    <div className="space-y-4">
      {!canEdit && !isSummary && (
        <div className="space-y-2 rounded-xl bg-black/5 p-3">
          <p className="text-xs text-muted">
            {loggedIn
              ? 'Slide ini bukan milikmu, jadi hanya bisa dilihat.'
              : 'Mode lihat saja. Masuk dulu untuk mengubah angka dan catatan.'}
          </p>
          {!loggedIn && onLogin && (
            <Button size="sm" className="w-full" onClick={onLogin}>
              <LogIn /> Masuk untuk mengedit
            </Button>
          )}
        </div>
      )}
      {isSummary && (
        <div className="space-y-2">
          <div>
            <div className="text-xs text-muted">Kesimpulan</div>
            <div className="text-base font-semibold">{sales?.name}</div>
          </div>
          <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
            Dihitung otomatis dari data semua brand sales ini. Ubah omzet atau target di slide brand, dan kesimpulan ikut berubah.
          </p>
        </div>
      )}
      {slide.kind === 'cover' && <CoverPanel deck={deck} canEdit={canEdit} updateTop={updateTop} />}
      {slide.kind === 'closing' && <ClosingPanel deck={deck} canEdit={canEdit} updateTop={updateTop} />}
      {slide.kind === 'sales' && (
        <SalesPanel key={slide.salesId} slide={slide} deck={deck} canEdit={canEdit} updateSales={updateSales} />
      )}
    </div>
  )
}
