// Model data bersama: dipakai editor, renderer, dan export PPTX.
// Bentuk deck mengikuti baris lp_deck.data yang sudah ada:
// { cover, closing, range:{from,to}, sales:[{id,name,note,brands:[{id,name}],data:{'YYYY-MM':{brandId:{total,target,skip}}}}], photos:{idSales:dataURL} }

const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des']

// Maksimal brand dalam satu slide sales.
export const MAX_BRANDS_PER_SLIDE = 4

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

export function monthLabel(key, withYear = true) {
  const [y, m] = key.split('-')
  return withYear ? `${BULAN[Number(m) - 1]} ${y}` : BULAN[Number(m) - 1]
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

// Brand dinonaktifkan admin: brand.off = { from: 'YYYY-MM' (nonaktif mulai bulan itu), only: ['YYYY-MM', ...] (hanya bulan itu) }.
// Di bulan nonaktif brand dianggap tidak ada: kolom grafiknya hilang, tidak ikut total dan persen, tidak memicu peringatan.
// Angka yang sudah diisi tetap tersimpan di data.
export const brandOff = (b, mk) => !!b?.off && ((!!b.off.from && mk >= b.off.from) || (b.off.only || []).includes(mk))
export function cell(sales, monthKey, brandId) {
  if (sales?.brands?.some((b) => b.id === brandId && brandOff(b, monthKey))) return { skip: true }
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
// Aturan sama dengan slide brand: bulan "skip" diabaikan.
// Omzet yang tidak ber-target (brand tanpa target, atau bulan tanpa target) TIDAK dihitung sama sekali:
// bukan di omzet, bukan di persen. Jadi total = totalT, dan omzet dibagi target = persen yang ditampilkan.
// Akumulasi seluruh bulan (total, target, pct, brand tertinggi/terendah) hanya dipakai di Kesimpulan;
// slide brand menampilkan angka per bulan.
export function summarize(s, months) {
  const brands = s.brands || []
  const perMonth = months.map((mk) => {
    let total = 0
    let target = 0
    let n = 0
    for (const b of brands) {
      const c = cell(s, mk, b.id)
      if (c.skip) continue
      const t = toNum(c.total)
      const g = toNum(c.target)
      if (t == null || !g) continue
      n += 1
      total += t
      target += g
    }
    return { mk, total: n ? total : null, totalT: total, target, pct: target > 0 ? total / target : null, change: null }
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
      const g = toNum(c.target)
      if (t == null || !g) continue
      n += 1
      total += t
      target += g
    }
    return { id: b.id, name: b.name, total, target, pct: n && target > 0 ? total / target : null }
  })
  const ranked = perBrand.filter((b) => b.pct != null).sort((a, b) => b.pct - a.pct)

  const withData = perMonth.filter((m) => m.total != null)
  const total = withData.length ? withData.reduce((a, m) => a + m.total, 0) : null
  const target = withData.reduce((a, m) => a + m.target, 0)
  return {
    perMonth,
    perBrand,
    top: ranked[0] || null,
    low: ranked.length > 1 ? ranked[ranked.length - 1] : null,
    total,
    totalT: total || 0,
    target,
    pct: target > 0 ? total / target : null,
  }
}

// Total seluruh sales (untuk kartu statistik di sampul). Hanya omzet yang punya target.
export function overall(deck, months) {
  let total = 0
  let target = 0
  let has = false
  for (const s of deck.sales || []) {
    const st = summarize(s, months)
    if (st.total != null) {
      has = true
      total += st.total
      target += st.target
    }
  }
  return { total: has ? total : null, target, pct: has && target > 0 ? total / target : null }
}

function chunkEven(list, max) {
  if (list.length === 0) return [[]]
  const pages = Math.ceil(list.length / max)
  const size = Math.ceil(list.length / pages)
  const out = []
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size))
  return out
}

// Susunan slide:
// - Slide Ringkasan (overview) tepat setelah sampul: foto dan persen capaian semua sales dalam satu strip yang bergerak
// - sales dengan 1 atau 2 brand: satu slide saja (kesimpulan digabung di slide itu, merged: true)
// - sales dengan 3 brand atau lebih: slide brand (maks. MAX_BRANDS_PER_SLIDE brand per slide, dibagi rata)
//   lalu satu slide Kesimpulan; sales dengan lebih dari 2 brand selalu punya slide Kesimpulan tersendiri (tidak lagi digabung dengan halaman brand terakhir)
// - Canvasing semua sales digabung sebelum Penutup, 4 kartu per halaman (seperti aplikasi lama)
// - Slide Rencana (plan) dan Masukan dan saran (saran) tepat sebelum Penutup: masing-masing satu kartu chat WhatsApp penuh
export function buildSlides(deck) {
  const out = [{ key: 'cover', kind: 'cover' }]
  if ((deck.sales || []).length) out.push({ key: 'overview', kind: 'overview' })
  for (const s of deck.sales || []) {
    // Brand yang nonaktif di seluruh rentang bulan tidak punya kartu grafik.
    const rangeMonths = monthsInRange(deck.range?.from, deck.range?.to)
    const brands = (s.brands || []).filter((b) => !rangeMonths.length || rangeMonths.some((mk) => !brandOff(b, mk)))
    if (brands.length < 3) {
      out.push({ key: `s:${s.id}:0`, kind: 'sales', salesId: s.id, brands, page: 0, pages: 1, merged: true })
      continue
    }
    const pages = chunkEven(brands, MAX_BRANDS_PER_SLIDE)
    // Halaman brand terakhir yang hanya berisi 2 brand digabung dengan Kesimpulan (slide gabungan, merged: true),
    // seperti sales yang brand-nya 1 atau 2. Tidak ada slide Kesimpulan terpisah untuk sales itu.
    // Sales dengan lebih dari 2 brand: Kesimpulan selalu di slide tersendiri (tidak digabung dengan halaman brand terakhir).
    const mergeLast = false
    pages.forEach((pageBrands, i) =>
      out.push({
        key: `s:${s.id}:${i}`,
        kind: 'sales',
        salesId: s.id,
        brands: pageBrands,
        page: i,
        pages: pages.length,
        ...(mergeLast && i === pages.length - 1 ? { merged: true } : {}),
      }),
    )
    if (!mergeLast) out.push({ key: `sum:${s.id}`, kind: 'summary', salesId: s.id })
  }
  const list = deck.canvas || []
  for (let i = 0; i < list.length; i += 4) {
    out.push({ key: `cv:${i / 4}`, kind: 'canvas', items: list.slice(i, i + 4), page: i / 4, pages: Math.ceil(list.length / 4) })
  }
  out.push({ key: 'plan', kind: 'plan' })
  out.push({ key: 'saran', kind: 'saran' })
  out.push({ key: 'closing', kind: 'closing' })
  // Salinan slide buatan admin (Atur tampilan > Duplikat slide): deck.extraSlides = [{ key, from }]. Salinan memakai data yang
  // sama dengan slide asalnya dan diletakkan tepat setelahnya (setelah salinan lain dari slide yang sama).
  for (const x of deck.extraSlides || []) {
    const i = out.findIndex((s) => s.key === x.from)
    if (i < 0) continue
    let j = i
    while (out[j + 1] && out[j + 1].copyOf === x.from) j++
    out.splice(j + 1, 0, { ...out[i], key: x.key, copyOf: x.from })
  }
  out.forEach((s, i) => {
    s.no = i + 1 // nomor halaman; juga dipakai memilih variasi posisi bola hijau
  })
  return out
}
