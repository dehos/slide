import { useState } from 'react'
import { brandOff, monthLabel, monthsInRange } from '../lib/deckModel'
import { Button } from './ui/button'
import { Input } from './ui/input'

// Tab "Kelola" di menu admin: tambah sales baru, tambah/ganti nama/hapus brand, dan nonaktifkan brand per bulan.
// Perubahan disimpan lewat jalur admin biasa (updateSales / addSales) ke deck bersama.
const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim()
// Aturan sandi di database (lp_sales_ok): nama huruf kecil tanpa spasi + "123".
export const salesPass = (name) => `${String(name || '').trim().toLowerCase().replace(/\s/g, '')}123`

function offText(b) {
  const o = b.off
  if (!o) return []
  const out = []
  if (o.from) out.push({ k: 'from', label: `Nonaktif mulai ${monthLabel(o.from)}` })
  for (const m of o.only || []) out.push({ k: m, label: `Nonaktif hanya ${monthLabel(m)}` })
  return out
}

function BrandItem({ b, months, onRename, onRemove, onOff }) {
  const [name, setName] = useState(b.name)
  const [mode, setMode] = useState('from')
  const [month, setMonth] = useState(months[months.length - 1] || '')
  const [ask, setAsk] = useState(false)
  const items = offText(b)
  return (
    <div className="space-y-2 rounded-xl border border-line bg-white p-2.5">
      <div className="flex items-center gap-2">
        <Input
          value={name}
          aria-label={`Nama brand ${b.name}`}
          onChange={(e) => setName(e.target.value)}
          onBlur={() => {
            const v = clean(name)
            if (v && v !== b.name) onRename(v)
            else setName(b.name)
          }}
        />
        {ask ? (
          <>
            <Button size="sm" variant="outline" className="border-red-300 text-red-700 hover:bg-red-50" onClick={onRemove}>
              Ya, hapus
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setAsk(false)}>
              Batal
            </Button>
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setAsk(true)}>
            Hapus
          </Button>
        )}
      </div>
      {ask && <p className="text-[11px] text-red-700">Brand dihapus dari slide dan isian. Untuk sementara saja, lebih aman dinonaktifkan per bulan.</p>}
      {items.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {items.map((it) => (
            <button
              key={it.k}
              type="button"
              className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 hover:bg-amber-200"
              onClick={() => onOff({ remove: it.k })}
              title="Klik untuk mengaktifkan lagi"
            >
              {it.label} ✕
            </button>
          ))}
        </div>
      )}
      {months.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select className="h-8 rounded-md border border-line bg-white px-2" value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="from">Nonaktif mulai bulan</option>
            <option value="only">Nonaktif hanya bulan</option>
          </select>
          <select className="h-8 rounded-md border border-line bg-white px-2" value={month} onChange={(e) => setMonth(e.target.value)}>
            {months.map((m) => (
              <option key={m} value={m}>
                {monthLabel(m)}
              </option>
            ))}
          </select>
          <Button size="sm" variant="outline" onClick={() => onOff({ mode, month })}>
            Terapkan
          </Button>
        </div>
      )}
    </div>
  )
}

function SalesBlock({ s, months, updateSales, onGoto }) {
  const [newBrand, setNewBrand] = useState('')
  const setBrands = (fn) => updateSales(s.id, (x) => ({ ...x, brands: fn(x.brands || []) }))
  const addBrand = () => {
    const v = clean(newBrand)
    if (!v || (s.brands || []).some((b) => b.name.toLowerCase() === v.toLowerCase())) return
    setBrands((l) => [...l, { id: rid('b'), name: v }])
    setNewBrand('')
  }
  const applyOff = (b, a) =>
    setBrands((l) =>
      l.map((x) => {
        if (x.id !== b.id) return x
        const off = { ...(x.off || {}) }
        if (a.remove) {
          if (a.remove === 'from') delete off.from
          else off.only = (off.only || []).filter((m) => m !== a.remove)
        } else if (a.mode === 'from') off.from = a.month
        else off.only = [...new Set([...(off.only || []), a.month])].sort()
        if (!off.from) delete off.from
        if (!off.only?.length) delete off.only
        const { off: _o, ...rest } = x
        return Object.keys(off).length ? { ...rest, off } : rest
      }),
    )
  return (
    <details className="rounded-2xl border border-line bg-white p-3">
      <summary className="cursor-pointer text-sm font-semibold">
        {s.name} <span className="font-normal text-muted">· {(s.brands || []).length} brand</span>
      </summary>
      <div className="mt-3 space-y-2">
        {(s.brands || []).map((b) => (
          <BrandItem
            key={b.id}
            b={b}
            months={months}
            onRename={(v) => setBrands((l) => l.map((x) => (x.id === b.id ? { ...x, name: v } : x)))}
            onRemove={() => setBrands((l) => l.filter((x) => x.id !== b.id))}
            onOff={(a) => applyOff(b, a)}
          />
        ))}
        <div className="flex items-center gap-2">
          <Input value={newBrand} placeholder="Nama brand baru" onChange={(e) => setNewBrand(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addBrand()} />
          <Button size="sm" onClick={addBrand} disabled={!clean(newBrand)}>
            Tambah brand
          </Button>
        </div>
        <Button size="sm" variant="ghost" onClick={() => onGoto(s.id)}>
          Buka slide {s.name}
        </Button>
      </div>
    </details>
  )
}

export function ManagePanel({ deck, updateSales, addSales, onGoto }) {
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const [name, setName] = useState('')
  const [brands, setBrands] = useState('')
  const [err, setErr] = useState('')
  const [done, setDone] = useState(null)
  const create = () => {
    const n = clean(name)
    const list = [...new Set(brands.split(/[,\n]/).map(clean).filter(Boolean))]
    if (!n) return setErr('Nama sales belum diisi.')
    if (n.length > 40) return setErr('Nama sales maksimal 40 huruf.')
    if ((deck.sales || []).some((s) => clean(s.name).toLowerCase() === n.toLowerCase())) return setErr('Nama itu sudah dipakai sales lain.')
    setErr('')
    addSales({ id: rid('s'), name: n, note: '', brands: list.map((b) => ({ id: rid('b'), name: b })), data: {} })
    setDone({ name: n, pass: salesPass(n) })
    setName('')
    setBrands('')
  }
  return (
    <div className="space-y-4">
      <div className="space-y-2 rounded-2xl border border-line bg-white p-3">
        <div className="text-sm font-semibold">Tambah sales baru</div>
        <Input value={name} placeholder="Nama sales" onChange={(e) => setName(e.target.value)} />
        <Input value={brands} placeholder="Brand awal, pisahkan dengan koma (boleh kosong)" onChange={(e) => setBrands(e.target.value)} />
        {err && <p className="text-xs text-red-600">{err}</p>}
        <Button size="sm" onClick={create}>
          Tambah sales
        </Button>
        {done && (
          <p className="rounded-lg bg-brand-soft p-2 text-xs text-brand">
            Sales {done.name} ditambahkan. Masuk dengan nama itu dan kata sandi <b>{done.pass}</b> (nama huruf kecil tanpa spasi + 123).
            Slide-nya muncul di bagian sales.
          </p>
        )}
      </div>
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Nonaktif per bulan: di bulan itu kolom brand hilang dari grafik, tidak ikut total dan persen, dan tidak diberi peringatan. Angka yang
        sudah diisi tetap tersimpan. Klik tanda di bawah nama brand untuk mengaktifkannya lagi. Untuk menonaktifkan sales (tidak bisa masuk),
        pakai tab Akses.
      </p>
      <div className="space-y-2">
        {(deck.sales || []).map((s) => (
          <SalesBlock key={s.id} s={s} months={months} updateSales={updateSales} onGoto={onGoto} />
        ))}
      </div>
    </div>
  )
}
