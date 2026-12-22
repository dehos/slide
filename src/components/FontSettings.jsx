import { useState } from 'react'
import { BOX_MAX, BOX_MIN, BOX_ROLES, FONT_GROUPS, FONT_MAX, FONT_MIN } from '../lib/fonts'
import { Button } from './ui/button'
import { Input } from './ui/input'

// Tab Tampilan di menu admin: tiap bagian slide punya kolom font (pt) di kiri dan kolom kotak (lebar dan tinggi, persen
// dari ukuran sekarang) di kanan. Kolom kosong = bawaan. Disimpan di deck.fonts dan deck.boxes (lewat onSave).
export function FontSettings({ fonts, boxes, onSave }) {
  const [df, setDf] = useState(() => Object.fromEntries(Object.entries(fonts || {}).map(([k, v]) => [k, String(v)])))
  const [db, setDb] = useState(() =>
    Object.fromEntries(Object.entries(boxes || {}).map(([k, v]) => [k, { w: v?.w != null ? String(v.w) : '', h: v?.h != null ? String(v.h) : '' }])),
  )
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)

  const setF = (key, v) => {
    setSaved(false)
    setDf((d) => ({ ...d, [key]: v }))
  }
  const setB = (key, part, v) => {
    setSaved(false)
    setDb((d) => ({ ...d, [key]: { ...(d[key] || {}), [part]: v } }))
  }

  const num = (raw) => Number(String(raw).trim().replace(',', '.'))

  function save() {
    const f = {}
    for (const [k, raw] of Object.entries(df)) {
      if (!String(raw).trim()) continue
      const n = Math.round(num(raw) * 2) / 2
      if (!Number.isFinite(n) || n < FONT_MIN || n > FONT_MAX) {
        setErr(`Ukuran font harus antara ${FONT_MIN} dan ${FONT_MAX} pt.`)
        return
      }
      f[k] = n
    }
    const b = {}
    for (const [k, v] of Object.entries(db)) {
      const one = {}
      for (const part of ['w', 'h']) {
        if (!String(v?.[part] ?? '').trim()) continue
        const n = Math.round(num(v[part]))
        if (!Number.isFinite(n) || n < BOX_MIN || n > BOX_MAX) {
          setErr(`Ukuran kotak harus antara ${BOX_MIN} dan ${BOX_MAX} persen.`)
          return
        }
        if (n !== 100) one[part] = n
      }
      if (Object.keys(one).length) b[k] = one
    }
    setErr('')
    onSave({ fonts: f, boxes: b })
    setSaved(true)
  }

  function reset() {
    setDf({})
    setDb({})
    setErr('')
    onSave({ fonts: {}, boxes: {} })
    setSaved(true)
  }

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Kiri: ukuran font dalam pt ({FONT_MIN} sampai {FONT_MAX}). Kanan: ukuran kotak dalam persen dari ukuran sekarang ({BOX_MIN} sampai{' '}
        {BOX_MAX}; 100 = tidak berubah). Lebar menambah ke kanan, tinggi menambah ke bawah, sudut kiri atas tetap. Kolom kosong memakai
        bawaan (angka abu-abu). Bagian yang sama di beberapa slide ikut satu angka. Isi bubble chat adalah ukuran terbesar dan mengecil
        otomatis bila tidak muat. Isi kotak lain tidak ikut menyesuaikan, jadi cek slidenya setelah menyimpan. Kartu chat Rencana dan
        Saran hanya bisa diperkecil (mentok 100%) karena dua kartu sudah memenuhi lebar slide.
      </p>
      {FONT_GROUPS.map((g) => {
        const boxes = BOX_ROLES.filter((r) => r.group === g.id)
        return (
          <section key={g.id} className="space-y-2">
            <h3 className="text-sm font-semibold">{g.title}</h3>
            <div className="grid gap-x-6 gap-y-2 sm:grid-cols-2">
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">Font</p>
                {g.roles.map((r) => (
                  <label key={r.key} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 flex-1">{r.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      <Input
                        type="number"
                        inputMode="decimal"
                        min={FONT_MIN}
                        max={FONT_MAX}
                        step="0.5"
                        placeholder={String(r.def)}
                        value={df[r.key] ?? ''}
                        onChange={(e) => setF(r.key, e.target.value)}
                        className="h-9 w-20 px-2 text-right"
                      />
                      <span className="w-5 text-xs text-muted">pt</span>
                    </span>
                  </label>
                ))}
              </div>
              <div className="space-y-2">
                <p className="text-xs font-medium text-muted">Kotak (lebar / tinggi, %)</p>
                {boxes.length === 0 && <p className="text-xs text-muted">Tidak ada kotak yang bisa diatur.</p>}
                {boxes.map((r) => (
                  <div key={r.key} className="flex items-center justify-between gap-2 text-sm">
                    <span className="min-w-0 flex-1">{r.label}</span>
                    <span className="flex shrink-0 items-center gap-1">
                      {['w', 'h'].map((part) => (
                        <Input
                          key={part}
                          type="number"
                          inputMode="numeric"
                          min={BOX_MIN}
                          max={BOX_MAX}
                          step="1"
                          placeholder="100"
                          aria-label={`${r.label} ${part === 'w' ? 'lebar' : 'tinggi'} persen`}
                          value={db[r.key]?.[part] ?? ''}
                          onChange={(e) => setB(r.key, part, e.target.value)}
                          className="h-9 w-16 px-2 text-right"
                        />
                      ))}
                      <span className="w-4 text-xs text-muted">%</span>
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )
      })}
      {err && <p className="text-sm text-red-600">{err}</p>}
      <div className="sticky bottom-0 flex items-center justify-between gap-2 bg-white/90 py-2 backdrop-blur">
        <Button variant="outline" onClick={reset}>Kembalikan ke bawaan</Button>
        <span className="flex items-center gap-3">
          {saved && <span className="text-xs text-muted">Tersimpan</span>}
          <Button onClick={save}>Simpan</Button>
        </span>
      </div>
    </div>
  )
}
