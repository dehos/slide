import { useState } from 'react'
import { dots, monthLabel, monthsInRange } from '../lib/deckModel'
import { Input, Textarea } from './ui/input'
import { Label } from './ui/label'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

function Field({ label, children }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function MoneyInput({ value, onChange, disabled }) {
  return (
    <Input
      inputMode="numeric"
      placeholder="0"
      disabled={disabled}
      value={dots(value)}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
    />
  )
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
  const sales = deck.sales.find((s) => s.id === slide.salesId)
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const [picked, setPicked] = useState(null)
  const month = months.includes(picked) ? picked : months[months.length - 1]
  if (!sales) return null

  const setCell = (brandId, field, value) =>
    updateSales(sales.id, (s) => {
      const data = s.data || {}
      const m = data[month] || {}
      return { ...s, data: { ...data, [month]: { ...m, [brandId]: { ...(m[brandId] || {}), [field]: value } } } }
    })

  return (
    <div className="space-y-4">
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
        return (
          <div key={b.id} className="space-y-2 rounded-2xl border border-line bg-white p-3">
            <div className="text-sm font-semibold text-brand">{b.name}</div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Omzet (Rp)">
                <MoneyInput value={c.total} disabled={!canEdit} onChange={(v) => setCell(b.id, 'total', v)} />
              </Field>
              <Field label="Target (Rp)">
                <MoneyInput value={c.target} disabled={!canEdit} onChange={(v) => setCell(b.id, 'target', v)} />
              </Field>
            </div>
          </div>
        )
      })}
      <Field label="Catatan">
        <Textarea
          rows={3}
          maxLength={300}
          disabled={!canEdit}
          value={sales.note || ''}
          onChange={(e) => updateSales(sales.id, (s) => ({ ...s, note: e.target.value }))}
        />
      </Field>
    </div>
  )
}

export function EditorPanel({ slide, deck, canEdit, updateSales, updateTop }) {
  const isSummary = slide.kind === 'summary'
  const sales = isSummary ? deck.sales.find((s) => s.id === slide.salesId) : null
  return (
    <div className="space-y-4">
      {!canEdit && !isSummary && (
        <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
          Mode lihat saja. Login untuk mengubah slide ini.
        </p>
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
