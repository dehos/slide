// Model data bersama: dipakai editor, renderer, dan export PPTX.
// Bentuk deck mengikuti baris lp_deck.data yang sudah ada:
// { cover, closing, range:{from,to}, sales:[{id,name,note,brands:[{id,name}],data:{'YYYY-MM':{brandId:{total,target,skip}}}}] }

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

export function monthsInRange(from, to) {
  if (!from || !to) return []
  let [y, m] = from.split('-').map(Number)
  const [ey, em] = to.split('-').map(Number)
  const out = []
  while ((y < ey || (y === ey && m <= em)) && out.length < 6) {
    out.push(`${y}-${String(m).padStart(2, '0')}`)
    m += 1
    if (m > 12) {
      m = 1
      y += 1
    }
  }
  return out
}

export function monthLabel(key) {
  const [y, m] = key.split('-')
  return `${BULAN[Number(m) - 1]} ${y}`
}

export function toNum(v) {
  if (v === '' || v == null) return null
  const n = Number(String(v).replace(/\D/g, ''))
  return Number.isFinite(n) ? n : null
}

export function dots(v) {
  const s = String(v ?? '').replace(/\D/g, '')
  return s.replace(/\B(?=(\d{3})+(?!\d))/g, '.')
}

export function rupiah(n) {
  return n == null ? '—' : `Rp ${dots(n)}`
}

export function cell(sales, monthKey, brandId) {
  return sales?.data?.[monthKey]?.[brandId] || {}
}

// Target hanya dihitung bila omzet bulan itu sudah diisi (aturan aplikasi lama).
export function pctOf(c) {
  if (c.skip) return null
  const t = toNum(c.total)
  const g = toNum(c.target)
  if (t == null || !g) return null
  return t / g
}

function chunkEven(list, max) {
  if (list.length === 0) return [[]]
  const pages = Math.ceil(list.length / max)
  const size = Math.ceil(list.length / pages)
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

export function buildSlides(deck) {
  const out = [{ key: 'cover', kind: 'cover' }]
  for (const s of deck.sales || []) {
    const pages = chunkEven(s.brands || [], 5)
    pages.forEach((brands, i) =>
      out.push({ key: `s:${s.id}:${i}`, kind: 'sales', salesId: s.id, brands, page: i, pages: pages.length }),
    )
  }
  out.push({ key: 'closing', kind: 'closing' })
  return out
}
