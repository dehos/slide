import { useRef, useState } from 'react'
import { fotoKeDataUrl } from '../lib/resizeFoto'
import { CANVAS_MAX, removeCanvas, saveCanvas } from '../services/canvasService'
import { Button } from './ui/button'
import { Input, Textarea } from './ui/input'
import { Label } from './ui/label'

function Field({ label, htmlFor, children, hint }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-right text-[11px] text-muted">{hint}</p>}
    </div>
  )
}

// Input canvasing, di bawah input Rencana. Hanya untuk sales yang masuk dengan nama dan password (simpan dan hapus
// diperiksa di server dengan password itu). Satu sales boleh punya banyak catatan; yang bisa diubah atau dihapus
// hanya miliknya sendiri. Foto dari kamera atau galeri diperkecil dulu di browser. Setelah simpan atau hapus,
// onChanged() mengambil ulang daftar canvasing supaya slide Canvasing langsung ikut berubah.
export function CanvasPanel({ deck, session, onChanged }) {
  const fileRef = useRef(null)
  const [editId, setEditId] = useState(null)
  const [kontraktor, setKontraktor] = useState('')
  const [produk, setProduk] = useState('')
  const [catatan, setCatatan] = useState('')
  const [foto, setFoto] = useState('')
  const [busy, setBusy] = useState(false)
  const [fotoBusy, setFotoBusy] = useState(false)
  const [error, setError] = useState('')
  const [ok, setOk] = useState(false)

  const me = String(session?.name || '').trim().toLowerCase()
  const list = [...(deck.canvas || [])].reverse().filter((c) => String(c.sales || '').trim().toLowerCase() === me)

  function reset() {
    setEditId(null)
    setKontraktor('')
    setProduk('')
    setCatatan('')
    setFoto('')
  }

  async function pickFoto(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    setFotoBusy(true)
    setError('')
    setOk(false)
    try {
      setFoto(await fotoKeDataUrl(file))
    } catch (err) {
      setError(err.message)
    }
    setFotoBusy(false)
  }

  async function submit() {
    const k = kontraktor.trim()
    if (!k || busy || fotoBusy) return
    setBusy(true)
    setError('')
    setOk(false)
    try {
      await saveCanvas(session.name, session.pass, { id: editId, kontraktor: k, produk: produk.trim(), catatan: catatan.trim(), foto })
      reset()
      await onChanged()
      setOk(true)
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  function edit(c) {
    setEditId(c.id)
    setKontraktor(c.kontraktor || '')
    setProduk(c.produk || '')
    setCatatan(c.catatan || '')
    setFoto(typeof c.foto === 'string' ? c.foto : '')
    setError('')
    setOk(false)
  }

  async function remove(c) {
    if (busy || !window.confirm('Hapus catatan canvasing ini?')) return
    setBusy(true)
    setError('')
    setOk(false)
    try {
      await removeCanvas(session.name, session.pass, c.id)
      if (editId === c.id) reset()
      await onChanged()
    } catch (err) {
      setError(err.message)
    }
    setBusy(false)
  }

  return (
    <div className="space-y-3 border-t border-line pt-4">
      <div className="text-sm font-semibold">Canvasing</div>
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Catat kontraktor atau lokasi yang Anda datangi. Catatan tampil di slide Canvasing bersama foto.
      </p>
      <div className="space-y-3 rounded-xl border border-line bg-white p-3">
        <div className="text-xs font-semibold">{editId ? 'Ubah catatan' : 'Catatan baru'}</div>
        <Field label="Kontraktor atau lokasi" htmlFor="cv-kontraktor">
          <Input
            id="cv-kontraktor"
            className="text-base sm:text-sm"
            value={kontraktor}
            maxLength={CANVAS_MAX.kontraktor}
            onChange={(e) => setKontraktor(e.target.value)}
            placeholder="Contoh: Pak Edi"
          />
        </Field>
        <Field label="Produk" htmlFor="cv-produk">
          <Input
            id="cv-produk"
            className="text-base sm:text-sm"
            value={produk}
            maxLength={CANVAS_MAX.produk}
            onChange={(e) => setProduk(e.target.value)}
            placeholder="Contoh: All produk Nippon"
          />
        </Field>
        <Field label="Catatan" htmlFor="cv-catatan" hint={`${catatan.length}/${CANVAS_MAX.catatan}`}>
          <Textarea
            id="cv-catatan"
            className="text-base sm:text-sm"
            rows={3}
            value={catatan}
            maxLength={CANVAS_MAX.catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Hasil kunjungan, tindak lanjut…"
          />
        </Field>
        <div className="space-y-1.5">
          <Label>Foto</Label>
          <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={pickFoto} />
          {foto ? (
            <div className="space-y-2">
              <img src={foto} alt="Foto canvasing" className="h-40 w-full rounded-lg bg-black/5 object-contain" />
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={() => fileRef.current?.click()} disabled={fotoBusy || busy}>
                  Ganti foto
                </Button>
                <Button variant="outline" size="sm" onClick={() => setFoto('')} disabled={fotoBusy || busy}>
                  Hapus foto
                </Button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={fotoBusy || busy}
              className="flex h-24 w-full items-center justify-center rounded-lg border border-dashed border-line text-xs font-medium text-muted disabled:opacity-60"
            >
              {fotoBusy ? 'Memproses foto…' : 'Ambil atau pilih foto'}
            </button>
          )}
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-muted">{ok ? 'Tersimpan.' : ''}</span>
          <div className="flex gap-2">
            {editId && (
              <Button variant="outline" size="sm" onClick={reset} disabled={busy}>
                Batal
              </Button>
            )}
            <Button size="sm" onClick={submit} disabled={busy || fotoBusy || !kontraktor.trim()}>
              {busy ? 'Menyimpan…' : editId ? 'Simpan perubahan' : 'Simpan'}
            </Button>
          </div>
        </div>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 p-3 text-xs text-red-700">
            {error}
          </p>
        )}
      </div>
      <div className="space-y-2">
        <div className="text-xs font-medium text-muted">Canvasing saya</div>
        {list.length === 0 && <p className="text-xs text-muted">Belum ada catatan.</p>}
        {list.map((c) => (
          <div key={c.id} className="flex gap-3 rounded-xl border border-line bg-white p-2.5">
            {c.foto ? (
              <img src={c.foto} alt="" className="size-16 shrink-0 rounded-lg bg-black/5 object-cover" />
            ) : (
              <div className="size-16 shrink-0 rounded-lg bg-black/5" />
            )}
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{c.kontraktor || '—'}</div>
              {c.produk && <div className="truncate text-xs font-medium text-brand">{c.produk}</div>}
              {c.catatan && <p className="mt-0.5 line-clamp-2 break-words text-xs text-muted">{c.catatan}</p>}
              <div className="mt-2 flex gap-2">
                <Button variant="outline" size="sm" onClick={() => edit(c)} disabled={busy}>
                  Ubah
                </Button>
                <Button variant="outline" size="sm" onClick={() => remove(c)} disabled={busy}>
                  Hapus
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
