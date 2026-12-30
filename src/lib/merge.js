// Gabung tiga arah untuk simpan admin: hanya yang diubah admin yang menimpa database,
// isian orang lain sejak deck dimuat tetap dipertahankan. Bentrok pada sel yang sama: milik admin.
const base = new Map()
export const rememberBase = (deck) => {
  base.clear()
  for (const s of deck?.sales || []) base.set(s.id, s)
}

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
const byId = (v) => Array.isArray(v) && v.every((x) => x?.id)
// Urutan kunci diabaikan (database mengurutkan ulang kunci jsonb).
const eq = (a, b) => {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const k = Object.keys(a)
  return k.length === Object.keys(b).length && k.every((x) => x in b && eq(a[x], b[x]))
}

export function merge3(o, mine, theirs) {
  if (eq(mine, o)) return theirs
  if (eq(theirs, o) || eq(mine, theirs)) return mine
  if (byId(mine) && byId(theirs)) {
    const find = (list, id) => (list || []).find((x) => x.id === id)
    const kept = mine
      .map((m) => (find(theirs, m.id) ? merge3(find(o, m.id), m, find(theirs, m.id)) : find(o, m.id) && eq(m, find(o, m.id)) ? null : m))
      .filter(Boolean)
    return [...kept, ...theirs.filter((t) => !find(mine, t.id) && !find(o, t.id))]
  }
  if (isObj(mine) && isObj(theirs)) {
    const out = {}
    for (const k of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      const v = merge3(o?.[k], mine[k], theirs[k])
      if (v !== undefined) out[k] = v
    }
    return out
  }
  return mine
}

export const mergeSales = (mine, theirs) => merge3(base.get(mine.id), mine, theirs)
export const markSaved = (list) => list.forEach((s) => base.set(s.id, s))
