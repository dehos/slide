import { useSyncExternalStore } from 'react'

// Status mode "Atur tampilan" yang dipakai bersama oleh tombol di header, lapisan edit di atas slide, dan panel pengaturan
// di samping slide: on = mode edit menyala, selId = id elemen yang sedang dipilih (null bila tidak ada).
let state = { on: false, selId: null }
const subs = new Set()

export const setEdit = (patch) => {
  state = { ...state, ...patch }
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
