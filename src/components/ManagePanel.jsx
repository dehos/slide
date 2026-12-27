import { useState } from 'react'
import { brandOff, monthLabel, monthsInRange } from '../lib/deckModel'
import { mirrorPhoto, needsTidy, readPhotoFile, tidyPhoto } from '../lib/salesPhoto'
import { cn } from '../lib/utils'
import { Button } from './ui/button'
import { Input } from './ui/input'

// Tab "Kelola" di menu admin: tambah sales baru, tambah/ganti nama/hapus brand, dan nonaktifkan brand per bulan.
// Perubahan disimpan lewat jalur admin biasa (updateSales / addSales) ke deck bersama.
const rid = (p) => `${p}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`
const clean = (v) => String(v || '').replace(/\s+/g, ' ').trim()
// Aturan sandi di database (lp_sales_ok): nama huruf kecil tanpa spasi + "123".
export const salesPass = (name) => `${String(name || '').trim().toLowerCase().replace(/\s/g, '')}123`

// Tanda di bawah nama brand: "mulai bulan", dan bulan tunggal di luar rentang (yang di dalam rentang terlihat di daftar centang).
function offText(b, months) {
  const o = b.off
  if (!o) return []
  const out = []
  if (o.from) out.push({ k: 'from', label: `Nonaktif mulai ${monthLabel(o.from)}` })
  for (const m of o.only || []) if (!months.includes(m)) out.push({ k: m, label: `Nonaktif hanya ${monthLabel(m)}` })
  return out
}

function BrandItem({ b, months, onRename, onRemove, onOff }) {
  const [name, setName] = useState(b.name)
  const [month, setMonth] = useState(months[months.length - 1] || '')
  const [ask, setAsk] = useState(false)
  const items = offText(b, months)
  const only = b.off?.only || []
  const from = b.off?.from || ''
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
        <>
          {/* Centang = brand nonaktif di bulan itu; boleh beberapa bulan, tidak harus berurutan. Langsung tersimpan. */}
          <div className="space-y-1">
            <div className="text-[11px] text-muted">Nonaktif hanya bulan (centang bulan yang dinonaktifkan)</div>
            <div className="flex flex-wrap gap-2">
              {months.map((m) => {
                const byFrom = !!from && m >= from
                const checked = byFrom || only.includes(m)
                return (
                  <label
                    key={m}
                    className={cn(
                      'flex h-9 cursor-pointer items-center gap-2 rounded-md border px-2.5 text-xs',
                      checked ? 'border-amber-300 bg-amber-100 text-amber-800' : 'border-line bg-white',
                      byFrom && 'cursor-default opacity-60',
                    )}
                    title={byFrom ? 'Sudah nonaktif lewat "mulai bulan"' : undefined}
                  >
                    <input
                      type="checkbox"
                      className="size-4 accent-amber-600"
                      checked={checked}
                      disabled={byFrom}
                      onChange={(e) => onOff(e.target.checked ? { mode: 'only', month: m } : { remove: m })}
                    />
                    {monthLabel(m)}
                  </label>
                )
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[11px] text-muted">Nonaktif mulai bulan</span>
            <select className="h-8 rounded-md border border-line bg-white px-2" value={month} onChange={(e) => setMonth(e.target.value)}>
              {months.map((m) => (
                <option key={m} value={m}>
                  {monthLabel(m)}
                </option>
              ))}
            </select>
            <Button size="sm" variant="outline" onClick={() => onOff({ mode: 'from', month })}>
              Terapkan
            </Button>
          </div>
        </>
      )}
    </div>
  )
}

function PhotoItem({ name, src, onSet }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [ask, setAsk] = useState(false)
  const run = async (job) => {
    setBusy(true)
    setErr('')
    try {
      const out = await job()
      if (out) onSet(out)
    } catch (e) {
      setErr(e.message || 'Foto gagal diproses.')
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="flex items-start gap-3 rounded-xl border border-line bg-white p-2.5">
      <div
        className="flex size-20 shrink-0 items-end justify-center overflow-hidden rounded-lg"
        style={{ background: 'repeating-conic-gradient(#e5e7eb 0 25%, #fff 0 50%) 0 0 / 14px 14px' }}
      >
        {src ? <img src={src} alt={`Foto ${name}`} className="max-h-full max-w-full" /> : <span className="self-center text-[11px] text-muted">Belum ada</span>}
      </div>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap gap-2">
          <label className={`inline-flex h-8 cursor-pointer items-center rounded-md border border-line bg-white px-3 text-xs font-medium ${busy ? 'pointer-events-none opacity-50' : ''}`}>
            {src ? 'Ganti foto' : 'Pilih foto'}
            <input
              type="file"
              accept="image/png"
              className="sr-only"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (file) run(() => readPhotoFile(file))
              }}
            />
          </label>
          {src && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => mirrorPhoto(src))}>
              Cermin
            </Button>
          )}
          {src && !ask && (
            <Button size="sm" variant="outline" disabled={busy} onClick={() => setAsk(true)}>
              Hapus foto
            </Button>
          )}
          {src && ask && (
            <>
              <Button
                size="sm"
                variant="outline"
                className="border-red-300 text-red-700 hover:bg-red-50"
                onClick={() => {
                  setAsk(false)
                  onSet(null)
                }}
              >
                Ya, hapus
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setAsk(false)}>
                Batal
              </Button>
            </>
          )}
        </div>
        <p className="text-[11px] text-muted">{busy ? 'Memproses foto…' : 'PNG berlatar transparan.'}</p>
        {err && <p className="text-[11px] text-red-600">{err}</p>}
      </div>
    </div>
  )
}

function RenameItem({ current, onRename }) {
  const [name, setName] = useState(current)
  const [ask, setAsk] = useState(false)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null) // { ok, text }
  const next = clean(name)
  const run = async () => {
    setBusy(true)
    setMsg(null)
    try {
      await onRename(next)
      setMsg({ ok: true, text: `Tersimpan. Login: ${next}, password: ${salesPass(next)}` })
      setAsk(false)
    } catch (e) {
      setMsg({ ok: false, text: e.message || 'Gagal mengganti nama.' })
    } finally {
      setBusy(false)
    }
  }
  if (current.trim().toLowerCase() === 'toni')
    return <p className="text-[11px] text-muted">Nama Toni dipakai khusus untuk pesan admin, jadi tidak bisa diganti.</p>
  return (
    <div className="space-y-1.5 rounded-xl border border-line bg-white p-2.5">
      <div className="text-xs font-medium">Nama sales</div>
      <div className="flex items-center gap-2">
        <Input
          value={name}
          maxLength={40}
          aria-label={`Nama sales ${current}`}
          onChange={(e) => {
            setName(e.target.value)
            setAsk(false)
            setMsg(null)
          }}
        />
        <Button size="sm" variant="outline" disabled={busy || !next || next === current} onClick={() => setAsk(true)}>
          Ganti nama
        </Button>
      </div>
      {ask && (
        <div className="space-y-1.5 rounded-lg bg-amber-50 p-2 text-xs text-amber-900">
          <p>
            Login jadi: <b>{next}</b>
            <br />
            Password baru: <b>{salesPass(next)}</b>
          </p>
          <div className="flex gap-2">
            <Button size="sm" disabled={busy} onClick={run}>
              {busy ? 'Menyimpan…' : 'Ya, ganti'}
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => setAsk(false)}>
              Batal
            </Button>
          </div>
        </div>
      )}
      {msg && <p className={`text-[11px] ${msg.ok ? 'text-brand' : 'text-red-600'}`}>{msg.text}</p>}
    </div>
  )
}

function SalesBlock({ s, photo, months, updateSales, setSalesPhoto, renameSales, onGoto }) {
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
        <RenameItem current={s.name} onRename={(n) => renameSales(s.id, n)} />
        <PhotoItem name={s.name} src={photo} onSet={(src) => setSalesPhoto(s.id, src)} />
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

// Sekali klik: semua foto yang ukurannya belum sama dengan foto lama dipotong, diperkecil, dan dipudarkan bagian bawahnya.
function TidyAll({ deck, setSalesPhoto }) {
  const [msg, setMsg] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    setMsg('')
    let n = 0
    let failed = 0
    for (const s of deck.sales || []) {
      const src = deck.photos?.[s.id]
      if (!src) continue
      try {
        if (!(await needsTidy(src))) continue
        setSalesPhoto(s.id, await tidyPhoto(src))
        n++
      } catch {
        failed++
      }
    }
    setBusy(false)
    setMsg(`${n ? `${n} foto disamakan.` : 'Semua foto sudah sama.'}${failed ? ` ${failed} foto gagal diproses.` : ''}`)
  }
  return (
    <div className="space-y-1.5 rounded-2xl border border-line bg-white p-3">
      <Button size="sm" variant="outline" disabled={busy} onClick={run}>
        {busy ? 'Memproses…' : 'Samakan semua foto'}
      </Button>
      <p className="text-[11px] text-muted">Menyamakan ukuran dan gradasi bawah foto yang baru diunggah dengan foto lainnya.</p>
      {msg && <p className="text-xs text-brand">{msg}</p>}
    </div>
  )
}

export function ManagePanel({ deck, updateSales, addSales, setSalesPhoto, renameSales, onGoto }) {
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
      <TidyAll deck={deck} setSalesPhoto={setSalesPhoto} />
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Nonaktif per bulan: di bulan itu kolom brand hilang dari grafik, tidak ikut total dan persen, dan tidak diberi peringatan. Angka yang
        sudah diisi tetap tersimpan. Hilangkan centang (atau klik tanda di bawah nama brand) untuk mengaktifkannya lagi. Untuk menonaktifkan
        sales (tidak bisa masuk), pakai tab Akses.
      </p>
      <div className="space-y-2">
        {(deck.sales || []).map((s) => (
          <SalesBlock
            key={s.id}
            s={s}
            photo={deck.photos?.[s.id]}
            months={months}
            updateSales={updateSales}
            setSalesPhoto={setSalesPhoto}
            renameSales={renameSales}
            onGoto={onGoto}
          />
        ))}
      </div>
    </div>
  )
}
