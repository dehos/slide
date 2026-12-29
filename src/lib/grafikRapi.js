// Perapian grafik slide brand, diterapkan di atas hasil layout.js (dipanggil layoutPlan.js):
// 1. Pil persen bulanan tanpa tanda ▲ (tetap ada di persen total), dan pil yang berdempetan digeser ke atas.
// 2. Nama brand panjang dikecilkan supaya muat (minimal 10 pt).
// 3. Batang brand tanpa target dibatasi setengah tinggi jalur target dan dibuat pucat, supaya omzet kecil tidak tampak besar.
// 4. Batas potong batang diturunkan dari 150% menjadi 125%, jadi jalur target dan batang lebih tinggi.
const CAP_MAKS = 1.25
const PUNCAK = 3.35 // y puncak area grafik (sama dengan layout.js)
const BAWAH_HEADER = 2.72 // pil tidak boleh naik melewati header kartu
const PUCAT = 'A9C4EC'
const ID = /^(bar|tr|pl|lb|tg|cp)-(\d+)-(\d+)$/

const persen = (c) => {
  const m = /^(\d+)%/.exec(c.lb?.text || '')
  return m ? Number(m[1]) / 100 : null
}

export function rapikanGrafik(base) {
  const patch = new Map()
  const marks = new Map()
  const buang = new Set()
  const cells = new Map()
  for (const e of base.elements) {
    const nama = /^bn-\d+$/.exec(e.id)
    if (nama) {
      const perlu = (String(e.text).length * 0.68 * e.size) / 72
      if (perlu > e.w) patch.set(e.id, { size: Math.max(10, Math.floor(((e.w * 72) / (String(e.text).length * 0.68)) * 2) / 2) })
    }
    const m = ID.exec(e.id)
    if (!m) continue
    const k = `${m[2]}-${m[3]}`
    const c = cells.get(k) || { i: Number(m[2]), j: Number(m[3]) }
    c[m[1]] = e
    cells.set(k, c)
  }

  const batang = [...cells.values()].filter((c) => c.bar).sort((a, b) => a.i - b.i || a.j - b.j)
  if (batang.length) {
    const y0 = Math.max(...batang.map((c) => c.bar.y + c.bar.h))
    const plotH = y0 - PUNCAK
    const maks = Math.max(0, ...batang.map((c) => (c.tr ? persen(c) || 0 : 0)))
    const cap = Math.min(CAP_MAKS, Math.max(1, maks))
    const targetH = plotH / cap
    const bertarget = new Set(batang.filter((c) => c.tr).map((c) => c.i))
    const targetLama = Math.max(0, ...batang.map((c) => c.tr?.h || 0))
    const tertinggi = {}
    for (const c of batang) tertinggi[c.i] = Math.max(tertinggi[c.i] || 0, c.bar.h)
    const pil = {}

    for (const c of batang) {
      let h = c.bar.h
      let atas
      const tanda = []
      if (c.tr) {
        const p = persen(c) ?? c.bar.h / c.tr.h
        h = Math.max(Math.min(p, cap) * targetH, 0.03)
        patch.set(c.tr.id, { y: y0 - targetH, h: targetH })
        atas = Math.min(y0 - h, y0 - targetH)
        if (p > cap) tanda.push({ type: 'rect', id: `cp-${c.i}-${c.j}`, x: c.bar.x, y: y0 - h + 0.12, w: c.bar.w, h: 0.035, fill: 'FFFFFF', alpha: 0.9 })
        else if (p > 1) tanda.push({ type: 'rect', id: `tg-${c.i}-${c.j}`, x: c.bar.x + 0.03, y: y0 - targetH - 0.01, w: c.bar.w - 0.06, h: 0.02, fill: 'FFFFFF', alpha: 0.85 })
        patch.set(c.bar.id, { y: y0 - h, h })
      } else {
        if (bertarget.has(c.i)) h = Math.min(c.bar.h * (targetLama ? targetH / targetLama : 1), targetH)
        else if (bertarget.size) h = Math.max((c.bar.h / tertinggi[c.i]) * targetH * 0.5, 0.03)
        patch.set(c.bar.id, { y: y0 - h, h, ...(bertarget.has(c.i) ? {} : { color: PUCAT }) })
        atas = y0 - h
      }
      if (c.tg) buang.add(c.tg.id)
      if (c.cp) buang.add(c.cp.id)
      if (tanda.length) marks.set(c.bar.id, tanda)

      if (c.pl && c.lb) {
        const teks = String(c.lb.text).replace(/ ▲$/, '')
        const w = Math.max(0.42, teks.length * (c.lb.size || 12) * 0.0078 + 0.2)
        const x = c.pl.x + c.pl.w / 2 - w / 2
        const t = c.pl.h
        const sudah = (pil[c.i] ||= [])
        let y = atas - 0.31
        while (sudah.some((q) => x < q.x + q.w + 0.01 && q.x < x + w + 0.01 && Math.abs(q.y - y) < t)) {
          y -= t + 0.02
          if (y < BAWAH_HEADER) {
            y = atas + 0.04
            break
          }
        }
        sudah.push({ x, y, w })
        patch.set(c.pl.id, { x, y, w })
        patch.set(c.lb.id, { x, y, w, text: teks })
      }
    }
  }

  const elements = []
  for (const e of base.elements) {
    if (buang.has(e.id)) continue
    elements.push(patch.has(e.id) ? { ...e, ...patch.get(e.id) } : e)
    if (marks.has(e.id)) elements.push(...marks.get(e.id))
  }
  return { ...base, elements }
}
