import { useRef, useState } from 'react'
import { dots, monthLabel, monthsInRange, pctOf, toNum } from '../lib/deckModel'
import { cn } from '../lib/utils'
import { chatTime } from '../lib/chat'
import { RENCANA_MAX, removeRencana, saveRencanaToni, sendRencana } from '../services/deckService'
import { Button } from './ui/button'
import { Input, Textarea } from './ui/input'
import { Label } from './ui/label'
import { Tabs, TabsList, TabsTrigger } from './ui/tabs'

// Tab bulan cukup nama bulan (Sep, Okt, Nov); rentang maksimal 6 bulan jadi tidak ada nama kembar.
const monthShort = (key) => monthLabel(key).split(' ')[0]

// Biru = brand tanpa target (sama dengan BLUE di layout.js).
const BLUE = '#2F80ED'

// Omzet sudah terisi tetapi target kosong: persen tidak bisa dihitung, ditandai biru (di slide juga biru).
const noTarget = (c) => !c.skip && toNum(c.total) != null && !toNum(c.target)

function BlueDot({ className }) {
  return (
    <span
      className={cn('inline-block size-2.5 rounded-full align-middle', className)}
      style={{ background: BLUE }}
      title="Tanpa target (biru di slide)"
      aria-label="Tanpa target"
    />
  )
}

function Field({ label, htmlFor, children }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
    </div>
  )
}

// Kolom nominal ringkas (satuan Rp ada di judul kolom): rata kanan, pilih semua saat disentuh, keyboard angka.
function MoneyInput({ id, label, value, onChange, onBlur, disabled }) {
  return (
    <Input
      id={id}
      aria-label={label}
      data-nav="true"
      inputMode="numeric"
      enterKeyHint="next"
      placeholder="0"
      disabled={disabled}
      className="h-9 px-2 text-right text-sm tabular-nums"
      value={dots(value)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => onChange(e.target.value.replace(/\D/g, ''))}
      onBlur={onBlur}
    />
  )
}

// Persen capaian: gradasi merah (0) sampai hijau (100). Di atas 100 tetap hijau.
function pctColor(p) {
  const x = Math.max(0, Math.min(p, 1))
  return `hsl(${Math.round(x * 120)} 72% 36%)`
}

const ROW = 'grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5'

// Satu baris per brand: Brand | Omzet | Target | %
function BrandRow({ b, c, month, canEdit, setCell, onTargetBlur }) {
  const p = c.skip ? null : pctOf(c)
  return (
    <div className={ROW}>
      <div className={cn('truncate text-sm font-semibold', c.skip ? 'text-muted line-through' : 'text-brand')} title={b.name}>
        {b.name}
      </div>
      <MoneyInput
        id={`${b.id}-${month}-total`}
        label={`Omzet ${b.name}`}
        value={c.total}
        disabled={!canEdit || !!c.skip}
        onChange={(v) => setCell(b.id, 'total', v)}
      />
      <MoneyInput
        id={`${b.id}-${month}-target`}
        label={`Target ${b.name}`}
        value={c.target}
        disabled={!canEdit || !!c.skip}
        onChange={(v) => setCell(b.id, 'target', v)}
        onBlur={onTargetBlur}
      />
      <div className="text-right text-sm font-bold tabular-nums" style={p == null ? undefined : { color: pctColor(p) }}>
        {p != null ? Math.round(p * 100) : noTarget(c) ? <BlueDot /> : <span className="font-normal text-muted">—</span>}
      </div>
    </div>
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

// Panel isian memuat SEMUA brand sales ini, tidak tergantung slide yang sedang tampil
// (satu slide brand hanya menampilkan sebagian brand, Kesimpulan tidak menampilkan brand).
function SalesPanel({ slide, deck, canEdit, updateSales }) {
  const ref = useRef(null)
  const sales = deck.sales.find((s) => s.id === slide.salesId)
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const [picked, setPicked] = useState(null)
  const month = months.includes(picked) ? picked : months[months.length - 1]
  if (!sales) return null
  const brands = sales.brands || []
  const prevMonth = months[months.indexOf(month) - 1]

  const setCell = (brandId, field, value) =>
    updateSales(sales.id, (s) => {
      const data = s.data || {}
      const m = data[month] || {}
      return { ...s, data: { ...data, [month]: { ...m, [brandId]: { ...(m[brandId] || {}), [field]: value } } } }
    })

  // Target pertama kali: begitu target sebuah brand diisi (saat kolom ditinggalkan), bulan lain di rentang yang
  // targetnya masih kosong ikut diisi nilai yang sama. Bulan yang sudah punya target tidak disentuh, jadi setelah itu
  // tiap bulan bebas diubah sendiri-sendiri.
  const spreadTarget = (brandId) => {
    const emptyOthers = (data) => months.filter((mk) => mk !== month && !toNum(data?.[mk]?.[brandId]?.target))
    if (!toNum(sales.data?.[month]?.[brandId]?.target) || !emptyOthers(sales.data).length) return
    updateSales(sales.id, (s) => {
      const data = s.data || {}
      const v = toNum(data[month]?.[brandId]?.target)
      if (!v) return s
      const next = { ...data }
      for (const mk of emptyOthers(data)) {
        next[mk] = { ...(data[mk] || {}), [brandId]: { ...(data[mk]?.[brandId] || {}), target: String(v) } }
      }
      return { ...s, data: next }
    })
  }

  // Salin target bulan sebelumnya untuk brand yang targetnya bulan ini masih kosong.
  const copyable = prevMonth
    ? brands.filter((b) => toNum(sales.data?.[prevMonth]?.[b.id]?.target) && !toNum(sales.data?.[month]?.[b.id]?.target))
    : []
  const copyPrev = () =>
    updateSales(sales.id, (s) => {
      const data = s.data || {}
      const m = { ...(data[month] || {}) }
      for (const b of copyable) m[b.id] = { ...(m[b.id] || {}), target: String(toNum(data[prevMonth]?.[b.id]?.target)) }
      return { ...s, data: { ...data, [month]: m } }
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

  const anyNoTarget = brands.some((b) => noTarget(sales.data?.[month]?.[b.id] || {}))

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
                {monthShort(m)}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      )}
      {brands.length === 0 ? (
        <p className="text-sm text-muted">Sales ini belum punya brand.</p>
      ) : (
        <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
          <div className={cn(ROW, 'text-[11px] text-muted')}>
            <div>Brand</div>
            <div className="text-right">Omzet (Rp)</div>
            <div className="text-right">Target (Rp)</div>
            <div className="text-right">%</div>
          </div>
          {brands.map((b) => (
            <BrandRow
              key={b.id}
              b={b}
              c={sales.data?.[month]?.[b.id] || {}}
              month={month}
              canEdit={canEdit}
              setCell={setCell}
              onTargetBlur={() => spreadTarget(b.id)}
            />
          ))}
          {anyNoTarget && (
            <div className="flex items-center gap-1.5 text-[11px] font-medium" style={{ color: BLUE }}>
              <BlueDot />
              Tanpa target: persen tidak dihitung, ditampilkan biru di slide
            </div>
          )}
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[11px] text-muted">
            <span>Lewati bulan ini:</span>
            {brands.map((b) => (
              <label key={b.id} className="flex items-center gap-1.5">
                <input
                  type="checkbox"
                  className="size-4 accent-[#1b5e3a]"
                  checked={!!sales.data?.[month]?.[b.id]?.skip}
                  disabled={!canEdit}
                  onChange={(e) => setCell(b.id, 'skip', e.target.checked)}
                />
                {b.name}
              </label>
            ))}
          </div>
        </div>
      )}
      {canEdit && copyable.length > 0 && (
        <button
          type="button"
          className="w-full rounded-lg bg-brand-soft px-3 py-2 text-left text-xs font-medium text-brand hover:bg-brand-soft/70"
          onClick={copyPrev}
        >
          Salin target {monthShort(prevMonth)} ke bulan ini ({copyable.length} brand)
        </button>
      )}
      <p className="text-[11px] text-muted">
        Target yang pertama kali diisi otomatis dipakai bulan lain yang masih kosong. Setelah itu tiap bulan bisa diubah sendiri.
      </p>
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

// Panel hanya dirender bila pengguna boleh mengedit slide ini (App.jsx menyembunyikan tempatnya bila tidak):
// sales hanya melihat slide sales lain, tanpa form.
// Slide brand dan Kesimpulan sama-sama membuka isian semua brand sales tersebut.
// Slide Rencana: sales menulis pesan untuk semua orang (tampil seperti chat grup di slide). Nama pengirim diambil dari
// akun yang masuk. Sales hanya bisa menghapus pesannya sendiri; admin bisa menghapus pesan siapa pun.
// Admin: tulis atau ubah pesan Toni (Toni sales sekaligus admin). Hanya untuk sales bernama Toni.
function ToniEditor({ msg, onChanged }) {
  const [text, setText] = useState(msg?.teks || '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)
  async function save() {
    const t = text.trim()
    if (!t || busy) return
    setBusy(true)
    setError('')
    setOk(false)
    try {
      await saveRencanaToni(t)
      await onChanged()
      setOk(true)
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }
  return (
    <div className="space-y-2 rounded-xl border border-line bg-white p-3">
      <div className="text-xs font-semibold">Pesan Toni {msg ? '(ubah)' : '(belum ada)'}</div>
      <Textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value.slice(0, RENCANA_MAX))
          setOk(false)
        }}
        rows={4}
        maxLength={RENCANA_MAX}
        placeholder="Tulis rencana Toni…"
        aria-label="Pesan Toni untuk slide Rencana"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">
          {ok ? 'Tersimpan.' : `${text.length}/${RENCANA_MAX}`}
        </span>
        <Button size="sm" onClick={save} disabled={busy || !text.trim() || text.trim() === (msg?.teks || '')}>
          {busy ? 'Menyimpan…' : 'Simpan'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

function PlanPanel({ deck, session, onChanged, embedded }) {
  const [text, setText] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const isAdmin = session?.role === 'admin'
  const me = String(session?.name || '').trim().toLowerCase()
  const list = [...(deck.rencana || [])].reverse().filter((m) => isAdmin || String(m.sales || '').trim().toLowerCase() === me)

  const sudah = !isAdmin && list.length > 0
  const hasToni = (deck.sales || []).some((x) => String(x.name || '').trim().toLowerCase() === 'toni')
  const toniMsg = (deck.rencana || []).find((m) => String(m.sales || '').trim().toLowerCase() === 'toni')

  async function send() {
    const t = text.trim()
    if (!t || busy || sudah) return
    setBusy(true)
    setError('')
    try {
      await sendRencana(session.name, session.pass, t)
      setText('')
      await onChanged()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  async function remove(m) {
    if (busy || !window.confirm('Hapus pesan ini dari slide Rencana?')) return
    setBusy(true)
    setError('')
    try {
      await removeRencana(session, m.id)
      await onChanged()
    } catch (e) {
      setError(e.message)
    }
    setBusy(false)
  }

  return (
    <div className="space-y-3">
      {embedded && <div className="text-sm font-semibold">Rencana</div>}
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        {isAdmin
          ? 'Slide Rencana: pesan dari semua sales tampil seperti chat grup. Sebagai admin Anda bisa menghapus pesan, dan menulis atau mengubah pesan Toni.'
          : sudah
            ? 'Rencana Anda sudah tampil di slide Rencana bersama nama Anda. Setiap sales hanya bisa menulis satu kali; hapus pesan di bawah bila ingin menulis ulang.'
            : 'Tulis rencana Anda di sini (hanya bisa satu kali). Pesan tampil di slide Rencana bersama nama Anda, seperti chat grup, dan dilihat semua orang.'}
      </p>
      {isAdmin && hasToni && <ToniEditor key={`${toniMsg?.id || 'baru'}:${toniMsg?.teks || ''}`} msg={toniMsg} onChanged={onChanged} />}
      {!isAdmin && !sudah && (
        <div className="space-y-2">
          <Textarea
            value={text}
            onChange={(e) => setText(e.target.value.slice(0, RENCANA_MAX))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                send()
              }
            }}
            rows={4}
            maxLength={RENCANA_MAX}
            placeholder="Tulis rencana Anda…"
            aria-label="Pesan untuk slide Rencana"
          />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] text-muted">
              {text.length}/{RENCANA_MAX}
            </span>
            <Button size="sm" onClick={send} disabled={busy || !text.trim()}>
              {busy ? 'Mengirim…' : 'Kirim'}
            </Button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
          {error}
        </p>
      )}
      <div className="space-y-2">
        <div className="text-xs font-medium text-muted">{isAdmin ? 'Semua pesan' : 'Pesan saya'}</div>
        {list.length === 0 && <p className="text-xs text-muted">Belum ada pesan.</p>}
        {list.map((m) => (
          <div key={m.id} className="rounded-xl border border-line bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-xs font-semibold">{m.sales}</span>
              <span className="shrink-0 text-[11px] text-muted">{chatTime(m.at)}</span>
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.teks}</p>
            <div className="mt-2 flex justify-end">
              <Button variant="outline" size="sm" onClick={() => remove(m)} disabled={busy}>
                Hapus
              </Button>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function EditorPanel({ slide, deck, canEdit, updateSales, updateTop, session, onRencana }) {
  if (!canEdit) return null
  const isSummary = slide.kind === 'summary'
  return (
    <div className="space-y-4">
      {isSummary && (
        <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
          Kesimpulan dihitung otomatis dari data semua brand sales ini. Ubah omzet atau target di bawah, dan kesimpulan ikut berubah.
        </p>
      )}
      {slide.kind === 'overview' && (
        <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
          Slide ini otomatis: foto dan persen capaian semua sales (akumulasi semua bulan, hanya brand yang punya target). Ubah omzet atau target di slide brand, dan persen di sini ikut berubah. Di web kartu bergerak; di export PPTX semua sales ditata diam dalam kisi yang sama.
        </p>
      )}
      {slide.kind === 'plan' && <PlanPanel deck={deck} session={session} onChanged={onRencana} />}
      {slide.kind === 'feedback' && (
        <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
          Slide ini otomatis: animasi chat grup sales (berkas public/masukan-sales.html) yang diputar sendiri setiap slide dibuka. Foto di chat diambil dari foto sales bernama Indah, Ralih, Yoga, Mia, Mas R, Waida, Yeni, April, Ardiansyah, Tita, Tyas, dan Barkah. Di export PPTX slide ini berisi video chat (public/masukan-sales.mp4) yang diputar dengan klik; video itu perlu dibuat ulang bila isi chat atau foto berubah (tools/buat-video-chat.mjs).
        </p>
      )}
      {slide.kind === 'cover' && <CoverPanel deck={deck} canEdit={canEdit} updateTop={updateTop} />}
      {slide.kind === 'closing' && <ClosingPanel deck={deck} canEdit={canEdit} updateTop={updateTop} />}
      {(slide.kind === 'sales' || isSummary) && (
        <SalesPanel key={slide.salesId} slide={slide} deck={deck} canEdit={canEdit} updateSales={updateSales} />
      )}
      {(slide.kind === 'sales' || isSummary) && session?.role === 'sales' && (
        <div className="border-t border-line pt-4">
          <PlanPanel deck={deck} session={session} onChanged={onRencana} embedded />
        </div>
      )}
    </div>
  )
}
