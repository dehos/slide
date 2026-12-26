import { cell, monthLabel, monthsInRange, rupiah, toNum } from './deckModel'

// Perhitungan untuk menu Admin. Hanya membaca data deck, tidak mengubah apa pun.

function currentMonthKey() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

// Bulan yang sudah "jatuh tempo" untuk diisi: bulan sebelum bulan berjalan.
// Bila tidak ada (seluruh rentang adalah bulan berjalan atau masa depan), pakai semua bulan.
function dueMonths(months) {
  const now = currentMonthKey()
  const due = months.filter((m) => m < now)
  return due.length ? due : months
}

// Kelengkapan pengisian omzet per sales (brand yang "dilewati" tidak dihitung).
export function progress(deck) {
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const due = dueMonths(months)
  return (deck.sales || []).map((s) => {
    const brands = s.brands || []
    const perMonth = months.map((mk) => {
      let expected = 0
      let omzet = 0
      let target = 0
      for (const b of brands) {
        const c = cell(s, mk, b.id)
        if (c.skip) continue
        expected += 1
        if (toNum(c.total) != null) omzet += 1
        if (toNum(c.target)) target += 1
      }
      return { mk, expected, omzet, target, due: due.includes(mk) }
    })
    const d = perMonth.filter((m) => m.due)
    const exp = d.reduce((a, m) => a + m.expected, 0)
    const got = d.reduce((a, m) => a + m.omzet, 0)
    return { id: s.id, name: s.name, perMonth, pct: exp ? got / exp : null, missing: exp - got }
  })
}

// Temuan yang perlu dicek admin: omzet belum diisi, target kosong, target berubah antar bulan.
export function warnings(deck) {
  const months = monthsInRange(deck.range?.from, deck.range?.to)
  const due = dueMonths(months)
  const out = []
  for (const s of deck.sales || []) {
    const brands = s.brands || []
    const base = { salesId: s.id, sales: s.name }
    if (!brands.length) {
      out.push({ ...base, level: 'info', text: 'Belum punya brand.' })
      continue
    }
    for (const mk of months) {
      const kosong = []
      const tanpaTarget = []
      for (const b of brands) {
        const c = cell(s, mk, b.id)
        if (c.skip) continue
        const t = toNum(c.total)
        const g = toNum(c.target)
        if (t == null && due.includes(mk)) kosong.push(b.name)
        if (t != null && !g && !b.noTarget) tanpaTarget.push(b.name)
      }
      if (kosong.length) out.push({ ...base, level: 'warn', text: `Omzet ${monthLabel(mk)} belum diisi: ${kosong.join(', ')}.` })
      if (tanpaTarget.length) {
        out.push({ ...base, level: 'warn', text: `Target ${monthLabel(mk)} kosong, persen tidak bisa dihitung: ${tanpaTarget.join(', ')}.` })
      }
    }
    for (const b of brands) {
      let prev = null
      let prevMk = null
      for (const mk of months) {
        const c = cell(s, mk, b.id)
        if (c.skip) continue
        const g = toNum(c.target)
        if (!g) continue
        if (prev != null && g !== prev) {
          out.push({
            ...base,
            level: 'info',
            text: `Target ${b.name} berubah ${rupiah(prev)} → ${rupiah(g)} (${monthLabel(prevMk)} ke ${monthLabel(mk)}).`,
          })
        }
        prev = g
        prevMk = mk
      }
    }
  }
  const rank = { warn: 0, info: 1 }
  return out.sort((a, b) => rank[a.level] - rank[b.level]).slice(0, 150)
}

// Ubah satu baris lp_activity menjadi teks yang mudah dibaca.
export function describeActivity(a) {
  if (a.action === 'masuk') return { title: 'Masuk ke aplikasi', lines: [] }
  const ch = a.detail?.changes || {}
  const keys = Object.keys(ch)
  if (a.action === 'edit') {
    const num = (x) => (x === '' || x == null || toNum(x) == null ? 'kosong' : rupiah(toNum(x)))
    const lines = Object.entries(ch)
      .slice(0, 4)
      .map(([k, v]) => {
        const [oldV, newV, label] = Array.isArray(v) ? v : []
        if (k === 'catatan') return 'Catatan diubah'
        const p = k.split('|')
        if (p[0] === 'nilai') {
          const field = p[3] === 'total' ? 'Omzet' : p[3] === 'target' ? 'Target' : p[3]
          return `${String(label || '').trim()} · ${p[1] ? monthLabel(p[1]) : ''} · ${field}: ${num(oldV)} → ${num(newV)}`
        }
        return k
      })
    if (keys.length > 4) lines.push(`dan ${keys.length - 4} perubahan lain`)
    return { title: `Mengubah ${keys.length || ''} isian`.trim(), lines }
  }
  return { title: a.action, lines: [] }
}
