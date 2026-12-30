import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchRencana, renameSalesDb, saveAsAdmin, saveAsSales } from '../services/deckService'
import { fetchDeckLight, loadAssets } from '../services/lightDeck'
import { supabase } from '../lib/supabase'
import { fillNewMonths } from '../lib/fillMonths'
import { markSaved, mergeSales } from '../lib/merge'
import { offerUndo } from '../components/UndoBar'

// Data sales terbaru sebelum sales menyimpan, supaya perubahan admin tidak tertimpa. Gagal = simpan ditunda.
async function latestSales() {
  const { data, error } = await supabase.rpc('lp_deck_publik_ringan')
  if (error || !data?.sales) throw error || new Error('Data terbaru belum bisa diambil.')
  return data.sales
}

// Catatan canvasing (hanya baca). Gagal memuatnya tidak boleh menghalangi presentasi.
const fetchCanvas = () => supabase.rpc('lp_canvas_publik').then(({ data }) => data || [], () => [])

// Versi untuk penyegaran: null bila gagal diambil, supaya daftar yang sudah tampil tidak terhapus.
const fetchCanvasOrNull = () =>
  supabase.rpc('lp_canvas_publik').then(({ data, error }) => (error || !Array.isArray(data) ? null : data), () => null)

const withPhotos = (photos, edits) => {
  const out = { ...(photos || {}) }
  for (const [id, src] of edits) {
    if (src) out[id] = src
    else delete out[id]
  }
  return out
}

// Satu sumber data deck untuk editor, preview, mode presentasi, dan export.
// Pembaruan hanya menyalin bagian yang berubah (deck bisa beberapa MB karena logo/foto).
// Pemuatan dua tahap: deck ringan lebih dulu, foto dan logo menyusul (lihat services/lightDeck.js).
// Foto dan logo yang datang menyusul tidak ditandai "berubah", jadi tidak pernah ikut tersimpan ulang.
export function useDeck(session) {
  const [deck, setDeck] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [status, setStatus] = useState('idle') // idle | dirty | saving | saved | error
  const deckRef = useRef(null)
  const sessionRef = useRef(session)
  const dirty = useRef({ sales: new Set(), top: new Set(), photos: new Map() })
  const photoEdits = useRef(new Map()) // foto yang diubah di sesi ini (id -> dataURL atau null), menimpa foto yang datang menyusul
  const timer = useRef(null)
  const saving = useRef(false)
  const leaving = useRef(null) // sesi sales yang keluar saat simpan masih berjalan
  const flushRef = useRef(() => {})
  const loadId = useRef(0)

  useEffect(() => {
    sessionRef.current = session
  }, [session])

  const load = useCallback(() => {
    setLoadError(null)
    const id = ++loadId.current
    Promise.all([fetchDeckLight(), fetchCanvas(), fetchRencana()])
      .then(([data, canvas, rencana]) => {
        if (id !== loadId.current) return
        photoEdits.current = new Map(dirty.current.photos)
        const d = { ...data, canvas, rencana: rencana || [] }
        deckRef.current = d
        setDeck(d)
        // Deck lengkap (cadangan) sudah membawa foto sendiri; selain itu foto dimuat menyusul.
        if (data.assetsHash) {
          loadAssets(data.assetsHash, (a) => {
            if (id !== loadId.current) return
            setDeck((prev) => {
              if (!prev) return prev
              const next = { ...prev, photos: withPhotos(a.photos, photoEdits.current), logos: a.logos || {}, logosMono: a.logosMono || {} }
              deckRef.current = next
              return next
            })
          })
        }
      })
      .catch((e) => setLoadError(e.message || 'Gagal memuat data'))
  }, [])

  useEffect(() => {
    load()
  }, [load])

  // Pesan slide Rencana: diambil ulang setiap 30 detik (selama tab terlihat) dan setelah sales mengirim atau menghapus.
  // Dengan { canvas: true } daftar canvasing ikut diambil ulang (dipakai setelah sales menyimpan atau menghapus
  // canvasing; tidak ikut penyegaran 30 detik karena fotonya besar). Deck hanya diganti bila isinya berubah,
  // jadi slide tidak digambar ulang percuma.
  const refreshRencana = useCallback(async (opt) => {
    const [list, canvas] = await Promise.all([fetchRencana(), opt?.canvas === true ? fetchCanvasOrNull() : null])
    setDeck((prev) => {
      if (!prev) return prev
      let next = prev
      if (list && JSON.stringify(prev.rencana) !== JSON.stringify(list)) next = { ...next, rencana: list }
      if (canvas && JSON.stringify(prev.canvas) !== JSON.stringify(canvas)) next = { ...next, canvas }
      if (next === prev) return prev
      deckRef.current = next
      return next
    })
  }, [])

  useEffect(() => {
    const t = setInterval(() => {
      if (document.visibilityState === 'visible') refreshRencana()
    }, 30000)
    return () => clearInterval(t)
  }, [refreshRencana])

  const schedule = useCallback((delay = 1200) => {
    setStatus((s) => (s === 'error' ? s : 'dirty')) // peringatan gagal tetap tampil sampai berhasil
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flushRef.current(), delay)
  }, [])

  flushRef.current = async (now, as) => {
    const sess = as || sessionRef.current
    if (!sess) return
    // Keluar (now): admin langsung mengantre di belakang simpan yang berjalan; sales menyusul setelahnya.
    if (saving.current && !(now && sess.role === 'admin')) {
      if (now) leaving.current = sess
      schedule(500)
      return
    }
    const d = deckRef.current
    const salesIds = [...dirty.current.sales]
    const topKeys = [...dirty.current.top]
    const photos = [...dirty.current.photos]
    if (!d || (!salesIds.length && !topKeys.length && !photos.length)) return
    dirty.current = { sales: new Set(), top: new Set(), photos: new Map() }
    saving.current = true
    setStatus((s) => (s === 'error' ? s : 'saving'))
    try {
      if (sess.role === 'admin') {
        await saveAsAdmin({
          sales: salesIds.map((id) => d.sales.find((s) => s.id === id)).filter(Boolean),
          top: Object.fromEntries(topKeys.map((k) => [k, d[k]])),
          photos: Object.fromEntries(photos),
        })
      } else {
        const latest = salesIds.length ? await latestSales() : []
        for (const id of salesIds) {
          const item = d.sales.find((s) => s.id === id)
          if (!item) continue
          const theirs = latest.find((s) => s.id === id)
          await saveAsSales(sess.name, sess.pass, theirs ? mergeSales(item, theirs) : item)
          markSaved([item])
        }
      }
      setStatus(dirty.current.sales.size || dirty.current.top.size || dirty.current.photos.size ? 'dirty' : 'saved')
    } catch {
      salesIds.forEach((i) => dirty.current.sales.add(i))
      topKeys.forEach((k) => dirty.current.top.add(k))
      photos.forEach(([k, v]) => !dirty.current.photos.has(k) && dirty.current.photos.set(k, v))
      setStatus('error')
      schedule(6000)
    } finally {
      saving.current = false
      const next = leaving.current
      leaving.current = null
      if (next) flushRef.current(true, next)
    }
  }

  const apply = useCallback((updater) => {
    setDeck((prev) => {
      const next = updater(prev)
      deckRef.current = next
      return next
    })
  }, [])

  // Tawarkan "Urungkan" bila satu perubahan menghapus brand atau mengisi beberapa target sekaligus.
  // Hanya bagian itu yang dikembalikan, ketikan sesudahnya tetap ada.
  const watchUndo = useCallback(
    (id, fn) => {
      const before = deckRef.current?.sales.find((s) => s.id === id)
      if (!before) return
      const after = fn(before)
      const patch = (change) => {
        apply((d) => ({ ...d, sales: d.sales.map((s) => (s.id === id ? change(s) : s)) }))
        dirty.current.sales.add(id)
        schedule()
      }
      const gone = (before.brands || []).filter((b) => !(after.brands || []).some((x) => x.id === b.id))
      if (gone.length) {
        const at = before.brands.indexOf(gone[0])
        offerUndo(`Brand ${gone[0].name} dihapus`, () =>
          patch((s) => ({ ...s, brands: [...s.brands.slice(0, at), gone[0], ...s.brands.slice(at)] })),
        )
        return
      }
      const cells = []
      for (const [mk, row] of Object.entries(after.data || {}))
        for (const [bid, c] of Object.entries(row)) {
          const old = before.data?.[mk]?.[bid]?.target
          if (c.target !== old) cells.push({ mk, bid, old, now: c.target })
        }
      if (cells.length < 2) return
      offerUndo(`${cells.length} target terisi otomatis`, () =>
        patch((s) => {
          const data = { ...s.data }
          for (const { mk, bid, old, now } of cells)
            if (data[mk]?.[bid]?.target === now) data[mk] = { ...data[mk], [bid]: { ...data[mk][bid], target: old || '' } }
          return { ...s, data }
        }),
      )
    },
    [apply, schedule],
  )

  const updateSales = useCallback(
    (id, fn) => {
      watchUndo(id, fn)
      apply((d) => ({ ...d, sales: d.sales.map((s) => (s.id === id ? fn(s) : s)) }))
      dirty.current.sales.add(id)
      schedule()
    },
    [apply, schedule, watchUndo],
  )

  // Admin: tambah sales baru (disimpan ke deck bersama lewat saveAsAdmin).
  const addSales = useCallback(
    (item) => {
      apply((d) => ({ ...d, sales: [...(d.sales || []), item] }))
      dirty.current.sales.add(item.id)
      schedule(300)
    },
    [apply, schedule],
  )

  // Admin: ganti atau hapus (src = null) foto satu sales.
  const setSalesPhoto = useCallback(
    function setPhoto(id, src) {
      const old = deckRef.current?.photos?.[id]
      if (!src && old) offerUndo('Foto dihapus', () => setPhoto(id, old))
      photoEdits.current.set(id, src)
      dirty.current.photos.set(id, src)
      apply((d) => ({ ...d, photos: withPhotos(d.photos, [[id, src]]) }))
      schedule(300)
    },
    [apply, schedule],
  )

  // Admin: ganti nama sales. Ditolak selama masih ada perubahan yang belum tersimpan, supaya nama lama tidak tertulis lagi.
  const renameSales = useCallback(
    async (id, name) => {
      const q = dirty.current
      if (saving.current || q.sales.size || q.top.size || q.photos.size) throw new Error('Perubahan lain masih disimpan. Tunggu sebentar lalu coba lagi.')
      await renameSalesDb(id, name)
      apply((d) => ({ ...d, sales: d.sales.map((s) => (s.id === id ? { ...s, name } : s)) }))
      load()
    },
    [apply, load],
  )

  const updateTop = useCallback(
    (key, value) => {
      // Rentang bulan diperluas: target bulan baru disalin dari bulan sebelumnya untuk semua sales (lihat fillMonths.js).
      const patch = key === 'range' && deckRef.current ? fillNewMonths(deckRef.current, value) : null
      apply((d) => ({ ...d, [key]: value, ...(patch ? { sales: patch.sales } : {}) }))
      if (patch) patch.ids.forEach((id) => dirty.current.sales.add(id))
      dirty.current.top.add(key)
      schedule()
    },
    [apply, schedule],
  )

  const saveNow = useCallback(() => {
    clearTimeout(timer.current)
    flushRef.current(true)
  }, [])

  useEffect(() => {
    const warn = (e) => {
      if (status === 'dirty' || status === 'saving' || status === 'error') e.preventDefault()
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [status])

  return { deck, loadError, status, updateSales, addSales, setSalesPhoto, renameSales, updateTop, saveNow, reload: load, refreshRencana }
}
