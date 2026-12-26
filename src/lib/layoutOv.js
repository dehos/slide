// Tata letak yang diatur langsung di slide oleh admin (tombol "Atur tampilan"): posisi, ukuran, dan ukuran huruf per elemen.
// Disimpan di deck.layoutOv = { [kunci slide]: { [id elemen]: { x, y, w, h, size } } } dengan satuan yang sama dengan layout.js
// (inci pada kanvas 13,333 x 7,5; ukuran huruf dalam pt). Hanya elemen yang diubah yang tersimpan; tanpa data, layout otomatis
// dipakai apa adanya. applyLayoutOv dipasang paling akhir di layoutPlan.js, jadi web, mode presentasi, dan export PPTX memakai
// angka yang sama.

export const SIZE_MIN = 6
export const SIZE_MAX = 90
export const MIN_BOX = 0.2

const fin = (v) => typeof v === 'number' && Number.isFinite(v)
export const r2 = (v) => Math.round(v * 100) / 100

// Elemen bingkai slide (bola latar, nomor halaman, logo kecil) tidak ikut diatur.
const CHROME = /^(orb-|!!no|!!logo)/
const inside = (k, e, t = 0.03) => k.x >= e.x - t && k.y >= e.y - t && k.x + k.w <= e.x + e.w + t && k.y + k.h <= e.y + e.h + t

// Teks yang boleh diganti admin langsung di slide: hanya label tetap (judul bagian, kepala tabel, keterangan statis).
// Teks yang berasal dari isian sales/admin (nama, angka, catatan, canvasing, pesan chat, judul dan pantun penutup, sampul)
// atau dihitung otomatis (persen, omzet, target, kesimpulan, bulan) TIDAK boleh diganti supaya tidak berbeda dari datanya.
const STATIC_TEXT = /^(stat-l|stat-pl|note-chip-t|kc-t|h-[mvgpc]|(rc|sa|pt)-h-t|(rc|sa|pt)-w-in-t)$/
export function isTextEditable(e, slide) {
  if (!e || e.type !== 'text') return false
  const id = String(e.id)
  if (id.startsWith('mv|')) return STATIC_TEXT.test(id.slice(id.lastIndexOf('|') + 1))
  if (id === '!!title') return slide?.kind === 'overview' || slide?.kind === 'canvas'
  return STATIC_TEXT.test(id)
}

// Menimpa hasil layout dengan angka dari admin. Dua tahap:
// 1) elemen yang punya catatan sendiri memakai angkanya (chat hanya bergeser, ukurannya dihitung layout);
// 2) elemen di dalam kartu yang digeser tetapi tidak punya catatan sendiri (mis. gelembung chat di PPTX atau pesan baru)
//    ikut bergeser bersama kartu terkecil yang memuatnya.
export function applyLayoutOv(layout, slide, deck) {
  const ov = deck?.layoutOv?.[slide?.key]
  if (!ov || typeof ov !== 'object' || !Object.keys(ov).length) return layout
  const src = layout.elements
  // Item yang disembunyikan admin (hidden: true) tidak digambar; bila kartu, seluruh isinya ikut tersembunyi.
  const drop = new Set()
  for (const e of src) {
    if (ov[e.id]?.hidden === true) {
      drop.add(e.id)
      for (const k of kidsOf(src, e)) drop.add(k.id)
    }
  }
  const out = src.map((e) => {
    const o = ov[e.id]
    if (!o) return e
    const n = { ...e }
    if (fin(o.x)) n.x = o.x
    if (fin(o.y)) n.y = o.y
    if (e.type !== 'chat') {
      if (fin(o.w) && o.w > 0) n.w = o.w
      if (fin(o.h) && o.h > 0) n.h = o.h
    }
    if (e.type === 'text' && fin(o.size) && o.size >= SIZE_MIN && o.size <= SIZE_MAX) n.size = o.size
    // Teks yang diganti admin (klik dua kali di slide); gaya baris pertama dipertahankan bila teks aslinya berwarna-warni.
    if (isTextEditable(e, slide) && typeof o.text === 'string' && o.text.trim() !== '') {
      n.text = o.text
      if (e.runs?.length) n.runs = [{ ...e.runs[0], text: o.text, br: false }]
    }
    return n
  })

  const conts = []
  src.forEach((e, i) => {
    const o = ov[e.id]
    if (!o || e.type !== 'rect') return
    const dx = fin(o.x) ? o.x - e.x : 0
    const dy = fin(o.y) ? o.y - e.y : 0
    if (dx || dy) conts.push({ e, i, dx, dy, area: e.w * e.h })
  })
  if (conts.length) {
    src.forEach((k, j) => {
      if (ov[k.id] || CHROME.test(k.id)) return
      let best = null
      for (const c of conts) if (c.i < j && inside(k, c.e) && (!best || c.area < best.area)) best = c
      if (best) out[j] = { ...out[j], x: out[j].x + best.dx, y: out[j].y + best.dy }
    })
  }

  // Area "mengetik" milik chat ikut bergeser bersama chatnya.
  const elements = out.map((n, i) =>
    n.typing && (n.x !== src[i].x || n.y !== src[i].y)
      ? { ...n, typing: { ...n.typing, x: src[i].typing.x + (n.x - src[i].x), y: src[i].typing.y + (n.y - src[i].y) } }
      : n,
  )
  return { ...layout, elements: drop.size ? elements.filter((e) => !drop.has(e.id)) : elements }
}

// ===== Pembantu untuk lapisan edit =====

// Yang bisa dipilih di slide: kartu, teks, foto, dan chat berukuran cukup besar.
export const isSelectable = (e) =>
  ['rect', 'text', 'photo', 'chat'].includes(e.type) &&
  !CHROME.test(e.id) &&
  e.w >= 0.12 &&
  e.h >= 0.1 &&
  (e.type !== 'text' || String(e.text || '').trim() !== '')

// Isi sebuah kartu: elemen yang digambar sesudahnya dan seluruhnya berada di dalam kotaknya (batang, teks, foto, chat).
export function kidsOf(elements, el) {
  if (el.type !== 'rect') return []
  const i = elements.findIndex((x) => x.id === el.id)
  if (i < 0) return []
  return elements.slice(i + 1).filter((k) => !CHROME.test(k.id) && inside(k, el))
}

// Kartu terkecil yang memuat elemen ini (untuk tombol "Pilih kartunya").
export function parentOf(elements, el) {
  const i = elements.findIndex((x) => x.id === el.id)
  let best = null
  for (let j = 0; j < i; j++) {
    const c = elements[j]
    if (c.type !== 'rect' || !isSelectable(c) || !inside(el, c)) continue
    if (!best || c.w * c.h < best.w * best.h) best = c
  }
  return best
}

// Menggeser elemen ke (nx, ny); bila kartu, seluruh isinya ikut bergeser sejauh yang sama.
export function movePatches(elements, el, nx, ny) {
  const dx = nx - el.x
  const dy = ny - el.y
  const out = { [el.id]: { x: r2(nx), y: r2(ny) } }
  for (const k of kidsOf(elements, el)) out[k.id] = { x: r2(k.x + dx), y: r2(k.y + dy) }
  return out
}

// Mengubah kotak elemen; bila kartu, posisi dan ukuran isinya ikut diskalakan (ukuran huruf tidak). Chat hanya bergeser.
export function resizePatches(elements, el, box) {
  if (el.type === 'chat') return movePatches(elements, el, box.x, box.y)
  const out = { [el.id]: { x: r2(box.x), y: r2(box.y), w: r2(box.w), h: r2(box.h) } }
  const kx = box.w / el.w
  const ky = box.h / el.h
  for (const k of kidsOf(elements, el)) {
    const nx = box.x + (k.x - el.x) * kx
    const ny = box.y + (k.y - el.y) * ky
    if (k.type === 'chat') {
      out[k.id] = { x: r2(nx), y: r2(ny) }
    } else if (k.type === 'photo') {
      const s = Math.min(kx, ky)
      out[k.id] = { x: r2(nx), y: r2(ny), w: r2(k.w * s), h: r2(k.h * s) }
    } else {
      out[k.id] = { x: r2(nx), y: r2(ny), w: r2(k.w * kx), h: r2(k.h * ky) }
    }
  }
  return out
}

export function mergePatches(layoutOv, key, patches) {
  const base = layoutOv && typeof layoutOv === 'object' ? layoutOv : {}
  const slideOv = { ...(base[key] || {}) }
  for (const [id, p] of Object.entries(patches)) slideOv[id] = { ...(slideOv[id] || {}), ...p }
  return { ...base, [key]: slideOv }
}

export function resetIds(layoutOv, key, ids) {
  const base = layoutOv && typeof layoutOv === 'object' ? layoutOv : {}
  const slideOv = { ...(base[key] || {}) }
  for (const id of ids) delete slideOv[id]
  const next = { ...base }
  if (Object.keys(slideOv).length) next[key] = slideOv
  else delete next[key]
  return next
}

export function resetSlideOv(layoutOv, key) {
  const next = { ...(layoutOv && typeof layoutOv === 'object' ? layoutOv : {}) }
  delete next[key]
  return next
}
