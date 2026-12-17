// Model data bersama: dipakai editor, renderer, dan export PPTX.
// Bentuk deck mengikuti baris lp_deck.data yang sudah ada:
// { cover, closing, range:{from,to}, sales:[{id,name,note,brands:[{id,name}],data:{'YYYY-MM':{brandId:{total,target,skip}}}}], photos:{idSales:dataURL} }

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

// Maksimal brand dalam satu slide sales.
export const MAX_BRANDS_PER_SLIDE = 3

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

// Brand "tanpa target": ada omzet di rentang bulan, tetapi target kosong di semua bulan itu.
// Brand ini ditampilkan BIRU di grafik dan tidak ikut hitungan persen.
export function noTargetBrands(s, months) {
  return (s.brands || []).filter((b) => {
    let any = false
    for (const mk of months) {
      const c = cell(s, mk, b.id)
      if (c.skip || toNum(c.total) == null) continue
      any = true
      if (toNum(c.target)) return false
    }
    return any
  })
}

// Ringkasan satu sales untuk slide Kesimpulan. Hanya membandingkan brand di dalam sales yang sama.
// Aturan sama dengan slide brand: bulan "skip" diabaikan, dan target hanya dihitung bila omzet bulan itu terisi.
// Akumulasi seluruh bulan (total, target, pct, brand tertinggi/terendah) hanya dipakai di Kesimpulan;
// slide brand menampilkan angka per bulan.
// Persen hanya memakai brand yang punya target: omzet brand tanpa target ikut `total` (omzet), tetapi tidak ikut
// pembilang persen, supaya tidak menggelembungkan capaian (pembilang `totalT`, penyebut `target`).
export function summarize(s, months) {
  const brands = s.brands || []
  const perMonth = months.map((mk) => {
    let total = 0
    let totalT = 0
    let target = 0
    let n = 0
    for (const b of brands) {
      const c = cell(s, mk, b.id)
      if (c.skip) continue
      const t = toNum(c.total)
      if (t == null) continue
      n += 1
      total += t
      const g = toNum(c.target)
      if (g) {
        totalT += t
        target += g
      }
    }
    return { mk, total: n ? total : null, totalT, target, pct: target > 0 ? totalT / target : null, change: null }
  })
  perMonth.forEach((m, i) => {
    const prev = perMonth
      .slice(0, i)
      .reverse()
      .find((p) => p.total != null)
    if (m.total != null && prev && prev.total > 0) m.change = m.total / prev.total - 1
  })

  const perBrand = brands.map((b) => {
    let total = 0
    let target = 0
    let n = 0
    for (const mk of months) {
      const c = cell(s, mk, b.id)
      if (c.skip) continue
      const t = toNum(c.total)
      if (t == null) continue
      n += 1
      total += t
      target += toNum(c.target) || 0
    }
    return { id: b.id, name: b.name, total, target, pct: n && target > 0 ? total / target : null }
  })
  const ranked = perBrand.filter((b) => b.pct != null).sort((a, b) => b.pct - a.pct)

  const withData = perMonth.filter((m) => m.total != null)
  const total = withData.length ? withData.reduce((a, m) => a + m.total, 0) : null
  const totalT = withData.reduce((a, m) => a + m.totalT, 0)
  const target = withData.reduce((a, m) => a + m.target, 0)
  return {
    perMonth,
    top: ranked[0] || null,
    low: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    total,
    totalT,
    target,
    pct: target > 0 ? totalT / target : null,
  }
}

// Total seluruh sales (untuk kartu statistik di sampul). Persen hanya dari omzet yang punya target.
export function overall(deck, months) {
  let total = 0
  let totalT = 0
  let target = 0
  let has = false
  for (const s of deck.sales || []) {
    const st = summarize(s, months)
    if (st.total != null) {
      has = true
      total += st.total
      totalT += st.totalT
      target += st.target
    }
  }
  return { total: has ? total : null, target, pct: has && target > 0 ? totalT / target : null }
}

function chunkEven(list, max) {
  if (list.length === 0) return [[]]
  const pages = Math.ceil(list.length / max)
  const size = Math.ceil(list.length / pages)
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

// Slide Canvasing per sales (maks. 3 catatan per slide), hanya untuk sales yang punya data.
// Dicocokkan lewat nama sales; semua tanggal ditampilkan, tidak mengikuti rentang bulan deck.
function addCanvas(out, deck, s) {
  const key = (v) => String(v || '').trim().toLowerCase()
  const list = (deck.canvas || []).filter((c) => key(c.sales) === key(s.name))
  for (let i = 0; i < list.length; i += 3) {
    out.push({
      key: `cv:${s.id}:${i / 3}`,
      kind: 'canvas',
      salesId: s.id,
      items: list.slice(i, i + 3),
      page: i / 3,
      pages: Math.ceil(list.length / 3),
    })
  }
}

// Susunan slide:
// - sales dengan kurang dari 2 brand: satu slide saja (kesimpulan digabung di slide itu, merged: true)
// - sales dengan 2 brand atau lebih: slide brand (maks. MAX_BRANDS_PER_SLIDE brand per slide, dibagi rata)
//   lalu satu slide Kesimpulan
// - setelah itu slide Canvasing sales tersebut, bila ada
export function buildSlides(deck) {
  const out = [{ key: 'cover', kind: 'cover' }]
  for (const s of deck.sales || []) {
    const brands = s.brands || []
    if (brands.length < 2) {
      out.push({ key: `s:${s.id}:0`, kind: 'sales', salesId: s.id, brands, page: 0, pages: 1, merged: true })
      addCanvas(out, deck, s)
      continue
    }
    const pages = chunkEven(brands, MAX_BRANDS_PER_SLIDE)
    pages.forEach((pageBrands, i) =>
      out.push({ key: `s:${s.id}:${i}`, kind: 'sales', salesId: s.id, brands: pageBrands, page: i, pages: pages.length }),
    )
    out.push({ key: `sum:${s.id}`, kind: 'summary', salesId: s.id })
    addCanvas(out, deck, s)
  }
  out.push({ key: 'closing', kind: 'closing' })
  out.forEach((s, i) => {
    s.no = i + 1 // nomor halaman; juga dipakai memilih variasi posisi bola hijau
  })
  return out
}
