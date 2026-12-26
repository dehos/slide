import { monthsInRange, toNum } from './deckModel'

// Admin memperluas rentang bulan: untuk tiap brand, target di bulan yang baru masuk rentang diisi otomatis dari target
// bulan terdekat sebelumnya yang sudah punya target (mis. Des dari Nov). Bulan yang targetnya sudah terisi tidak
// ditimpa, omzet tidak disentuh, dan bulan lama di rentang tidak diubah. Hasil: { sales, ids } (id sales yang berubah),
// atau null bila tidak ada yang perlu diisi.
export function fillNewMonths(deck, nextRange) {
  const oldM = monthsInRange(deck.range?.from, deck.range?.to)
  const newM = monthsInRange(nextRange?.from, nextRange?.to).filter((m) => !oldM.includes(m))
  if (!newM.length) return null
  const ids = []
  const sales = (deck.sales || []).map((s) => {
    let data = s.data || {}
    let changed = false
    for (const b of s.brands || []) {
      for (const mk of newM) {
        if (toNum(data[mk]?.[b.id]?.target)) continue
        const src = Object.keys(data)
          .filter((k) => k < mk && toNum(data[k]?.[b.id]?.target))
          .sort()
          .pop()
        if (!src) continue
        const v = String(toNum(data[src][b.id].target))
        data = { ...data, [mk]: { ...(data[mk] || {}), [b.id]: { ...(data[mk]?.[b.id] || {}), target: v } } }
        changed = true
      }
    }
    if (changed) ids.push(s.id)
    return changed ? { ...s, data } : s
  })
  return ids.length ? { sales, ids } : null
}
