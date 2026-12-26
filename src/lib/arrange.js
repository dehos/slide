// Pembantu penataan presisi untuk mode Atur tampilan: menempel ke garis bantu (tepi dan tengah slide serta item lain),
// kisi, rata, sebar, dan menyamakan ukuran. Satuan inci pada kanvas 13,333 x 7,5, sama dengan layoutOv.js.
import { MIN_BOX, movePatches, r2, resizePatches } from './layoutOv'

export const SNAP = 0.08
export const GRID = 0.1
const SLIDE = { w: 13.333, h: 7.5 }

const xs = (b) => [b.x, b.x + b.w / 2, b.x + b.w]
const ys = (b) => [b.y, b.y + b.h / 2, b.y + b.h]

// Selisih terkecil antara salah satu nilai `vals` dan salah satu `cands`; null bila di luar ambang.
function nearest(vals, cands, thr) {
  let best = null
  for (const v of vals) for (const c of cands) {
    const d = c - v
    if (Math.abs(d) <= thr && (best === null || Math.abs(d) < Math.abs(best))) best = d
  }
  return best
}

// Menempelkan kotak `box` ke tepi dan tengah slide, tepi dan tengah `others`, atau ke kisi. Mengembalikan geseran tambahan
// (dx, dy) dan garis bantu yang aktif setelah geseran (vx = garis tegak, hy = garis datar).
export function snapBox(box, others, grid, edges = { x: [0, 1, 2], y: [0, 1, 2] }) {
  const cx = [0, SLIDE.w / 2, SLIDE.w]
  const cy = [0, SLIDE.h / 2, SLIDE.h]
  for (const o of others) {
    cx.push(...xs(o))
    cy.push(...ys(o))
  }
  const bx = xs(box).filter((_, i) => edges.x.includes(i))
  const by = ys(box).filter((_, i) => edges.y.includes(i))
  let dx = nearest(bx, cx, SNAP)
  let dy = nearest(by, cy, SNAP)
  if (dx === null && grid) dx = Math.round(bx[0] / GRID) * GRID - bx[0]
  if (dy === null && grid) dy = Math.round(by[0] / GRID) * GRID - by[0]
  dx = dx || 0
  dy = dy || 0
  const vx = []
  const hy = []
  for (const v of bx) if (cx.some((c) => Math.abs(c - (v + dx)) < 0.005)) vx.push(r2(v + dx))
  for (const v of by) if (cy.some((c) => Math.abs(c - (v + dy)) < 0.005)) hy.push(r2(v + dy))
  return { dx, dy, vx, hy }
}

export const union = (list) => {
  const x0 = Math.min(...list.map((e) => e.x))
  const y0 = Math.min(...list.map((e) => e.y))
  const x1 = Math.max(...list.map((e) => e.x + e.w))
  const y1 = Math.max(...list.map((e) => e.y + e.h))
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }
}

const merge = (acc, p) => Object.assign(acc, p)

// how: 'l' | 'c' | 'r' (rata kiri, tengah, kanan) atau 't' | 'm' | 'b' (atas, tengah, bawah). Rata terhadap kotak gabungan.
export function alignPatches(els, targets, how) {
  const u = union(targets)
  const out = {}
  for (const t of targets) {
    let nx = t.x
    let ny = t.y
    if (how === 'l') nx = u.x
    if (how === 'c') nx = u.x + u.w / 2 - t.w / 2
    if (how === 'r') nx = u.x + u.w - t.w
    if (how === 't') ny = u.y
    if (how === 'm') ny = u.y + u.h / 2 - t.h / 2
    if (how === 'b') ny = u.y + u.h - t.h
    merge(out, movePatches(els, t, nx, ny))
  }
  return out
}

// Menyebar jarak sama antar item (minimal 3) pada sumbu 'x' atau 'y'; item paling tepi tetap di tempatnya.
export function distributePatches(els, targets, axis) {
  if (targets.length < 3) return {}
  const k = axis === 'x' ? 'x' : 'y'
  const sz = axis === 'x' ? 'w' : 'h'
  const sorted = [...targets].sort((a, b) => a[k] - b[k])
  const first = sorted[0]
  const last = sorted[sorted.length - 1]
  const total = last[k] + last[sz] - first[k]
  const gap = (total - sorted.reduce((a, t) => a + t[sz], 0)) / (sorted.length - 1)
  const out = {}
  let pos = first[k] + first[sz] + gap
  for (const t of sorted.slice(1, -1)) {
    merge(out, movePatches(els, t, axis === 'x' ? pos : t.x, axis === 'y' ? pos : t.y))
    pos += t[sz] + gap
  }
  return out
}

// Menyamakan lebar atau tinggi dengan item pertama. Foto menjaga rasio, chat dilewati.
export function sameSizePatches(els, targets, ref, what) {
  const out = {}
  for (const t of targets) {
    if (t.id === ref.id || t.type === 'chat') continue
    const box = { x: t.x, y: t.y, w: t.w, h: t.h }
    if (t.type === 'photo') {
      const k = Math.max(MIN_BOX, what === 'w' ? ref.w : ref.h) / (what === 'w' ? t.w : t.h)
      box.w = t.w * k
      box.h = t.h * k
    } else if (what === 'w') box.w = Math.max(MIN_BOX, ref.w)
    else box.h = Math.max(MIN_BOX, ref.h)
    merge(out, resizePatches(els, t, box))
  }
  return out
}

export function sameFontPatches(targets, ref) {
  const out = {}
  if (typeof ref.size !== 'number') return out
  for (const t of targets) if (t.id !== ref.id && t.type === 'text') out[t.id] = { size: ref.size }
  return out
}

// Bantuan jarak untuk bubble: mencari tetangga terdekat di atas, bawah, kiri, dan kanan (yang bertampalan sejajar), lalu
// menempelkan jarak ke jarak yang sudah dipakai bubble lain (mis. jarak standar antar bubble) atau menyamakan jarak kedua sisi.
// Mengembalikan geseran tambahan (dx, dy) dan daftar garis jarak { x1, y1, x2, y2, t } untuk digambar di slide.
const overlap = (a0, a1, b0, b1) => Math.min(a1, b1) - Math.max(a0, b0)
function neighbours(box, others) {
  const n = { up: null, down: null, left: null, right: null }
  for (const o of others) {
    if (overlap(box.x, box.x + box.w, o.x, o.x + o.w) > 0.02) {
      const gu = box.y - (o.y + o.h)
      const gd = o.y - (box.y + box.h)
      if (gu >= -0.001 && (!n.up || gu < n.up.g)) n.up = { g: gu, o }
      if (gd >= -0.001 && (!n.down || gd < n.down.g)) n.down = { g: gd, o }
    }
    if (overlap(box.y, box.y + box.h, o.y, o.y + o.h) > 0.02) {
      const gl = box.x - (o.x + o.w)
      const gr = o.x - (box.x + box.w)
      if (gl >= -0.001 && (!n.left || gl < n.left.g)) n.left = { g: gl, o }
      if (gr >= -0.001 && (!n.right || gr < n.right.g)) n.right = { g: gr, o }
    }
  }
  return n
}
const gapSet = (others, axis) => {
  const out = []
  for (const a of others) for (const b of others) {
    if (a === b) continue
    const g = axis === 'y' ? b.y - (a.y + a.h) : b.x - (a.x + a.w)
    const ov = axis === 'y' ? overlap(a.x, a.x + a.w, b.x, b.x + b.w) : overlap(a.y, a.y + a.h, b.y, b.y + b.h)
    if (g >= 0.02 && g < 1.5 && ov > 0.02) out.push(g)
  }
  return out
}
export function gapHelp(box, others) {
  if (!others.length) return { dx: 0, dy: 0, lines: [] }
  const pick = (n1, n2, set) => {
    if (n1 && n2) {
      const d = (n2.g - n1.g) / 2
      if (Math.abs(d) <= SNAP) return d
    }
    let best = null
    for (const n of [n1, n2]) {
      if (!n) continue
      const sign = n === n1 ? 1 : -1
      for (const g of set) {
        const d = (g - n.g) * sign
        if (Math.abs(d) <= SNAP && (best === null || Math.abs(d) < Math.abs(best))) best = d
      }
    }
    return best
  }
  let n = neighbours(box, others)
  const dy = pick(n.up, n.down, gapSet(others, 'y')) || 0
  const dx = pick(n.left, n.right, gapSet(others, 'x')) || 0
  const b = { x: box.x + dx, y: box.y + dy, w: box.w, h: box.h }
  n = neighbours(b, others)
  const lines = []
  const fmt = (g) => g.toFixed(2).replace('.', ',')
  if (n.up && n.up.g < 2) {
    const x = Math.max(b.x, n.up.o.x) + overlap(b.x, b.x + b.w, n.up.o.x, n.up.o.x + n.up.o.w) / 2
    lines.push({ x1: x, y1: n.up.o.y + n.up.o.h, x2: x, y2: b.y, t: fmt(n.up.g) })
  }
  if (n.down && n.down.g < 2) {
    const x = Math.max(b.x, n.down.o.x) + overlap(b.x, b.x + b.w, n.down.o.x, n.down.o.x + n.down.o.w) / 2
    lines.push({ x1: x, y1: b.y + b.h, x2: x, y2: n.down.o.y, t: fmt(n.down.g) })
  }
  if (n.left && n.left.g < 2) {
    const y = Math.max(b.y, n.left.o.y) + overlap(b.y, b.y + b.h, n.left.o.y, n.left.o.y + n.left.o.h) / 2
    lines.push({ x1: n.left.o.x + n.left.o.w, y1: y, x2: b.x, y2: y, t: fmt(n.left.g) })
  }
  if (n.right && n.right.g < 2) {
    const y = Math.max(b.y, n.right.o.y) + overlap(b.y, b.y + b.h, n.right.o.y, n.right.o.y + n.right.o.h) / 2
    lines.push({ x1: b.x + b.w, y1: y, x2: n.right.o.x, y2: y, t: fmt(n.right.g) })
  }
  return { dx, dy, lines }
}
