import { useSyncExternalStore } from 'react'

// Status mode "Atur tampilan" yang dipakai bersama oleh tombol di header, lapisan edit di atas slide, dan panel pengaturan
// di samping slide: on = mode edit menyala, selId = id elemen utama yang dipilih (null bila tidak ada), more = id elemen
// tambahan (pilih beberapa dengan Shift), grid = kisi 0,1 inci menyala, goto = kunci slide yang harus dibuka App
// (mis. setelah Duplikat slide).
let state = { on: false, selId: null, more: [], grid: false, goto: null }
const subs = new Set()

export const setEdit = (patch) => {
  // Mengganti pilihan utama tanpa menyebut `more` berarti pilihan tambahan dilepas.
  const next = 'selId' in patch && !('more' in patch) ? { ...patch, more: [] } : patch
  state = { ...state, ...next }
  subs.forEach((f) => f())
}

export const useLayoutEdit = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f)
      return () => subs.delete(f)
    },
    () => state,
    () => state,
  )
