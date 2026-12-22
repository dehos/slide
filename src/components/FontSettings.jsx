import { useState } from 'react'
import { FONT_GROUPS, FONT_MAX, FONT_MIN } from '../lib/fonts'
import { Button } from './ui/button'
import { Input } from './ui/input'

// Tab Font di menu admin: satu kolom angka (pt) untuk tiap jenis teks slide. Kolom kosong = ukuran bawaan.
// Disimpan di deck.fonts (lewat onSave), berlaku untuk tampilan web dan export PPTX.
export function FontSettings({ fonts, onSave }) {
  const [draft, setDraft] = useState(() => Object.fromEntries(Object.entries(fonts || {}).map(([k, v]) => [k, String(v)])))
  const [err, setErr] = useState('')
  const [saved, setSaved] = useState(false)

  const set = (key, v) => {
    setSaved(false)
    setDraft((d) => ({ ...d, [key]: v }))
  }

  function save() {
    const out = {}
    for (const [k, raw] of Object.entries(draft)) {
      const t = String(raw).trim().replace(',', '.')
      if (!t) continue
      const n = Math.round(Number(t) * 2) / 2
      if (!Number.isFinite(n) || n < FONT_MIN || n > FONT_MAX) {
        setErr(`Ukuran harus antara ${FONT_MIN} dan ${FONT_MAX} pt.`)
        return
      }
      out[k] = n
    }
    setErr('')
    onSave(out)
    setSaved(true)
  }

  function reset() {
    setDraft({})
    setErr('')
    onSave({})
    setSaved(true)
  }

  return (
    <div className="space-y-4">
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Ukuran font dalam pt ({FONT_MIN} sampai {FONT_MAX}). Kolom kosong memakai ukuran bawaan (angka abu-abu). Jenis teks yang sama
        di beberapa slide ikut satu angka. Untuk isi bubble chat, angka adalah ukuran terbesar: huruf mengecil otomatis bila tidak
        muat. Font yang terlalu besar bisa membuat teks terpotong atau saling tumpuk, jadi cek slidenya setelah menyimpan.
      </p>
      {FONT_GROUPS.map((g) => (
        <section key={g.id} className="space-y-2">
          <h3 className="text-sm font-semibold">{g.title}</h3>
          <div className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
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
                    value={draft[r.key] ?? ''}
                    onChange={(e) => set(r.key, e.target.value)}
                    className="h-9 w-20 px-2 text-right"
                  />
                  <span className="text-xs text-muted">pt</span>
                </span>
              </label>
            ))}
          </div>
        </section>
      ))}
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
