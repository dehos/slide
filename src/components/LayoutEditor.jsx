import { useEffect, useMemo, useRef, useState } from 'react'
import { H, W } from '../lib/layout'
import { layoutSlide, mvId } from '../lib/layoutPlan'
import { FONT_MAX, FONT_MIN, fontSize, roleOf } from '../lib/fonts'
import { bubbleRects } from '../lib/chat'
import { GRID, gapHelp, alignPatches, distributePatches, sameFontPatches, sameSizePatches, snapBox, union } from '../lib/arrange'
import {
  MIN_BOX,
  SIZE_MAX,
  SIZE_MIN,
  isSelectable,
  isTextEditable,
  kidsOf,
  mergePatches,
  movePatches,
  parentOf,
  r2,
  resetIds,
  resetSlideOv,
  resizePatches,
} from '../lib/layoutOv'
import { setEdit, useLayoutEdit } from '../state/layoutEdit'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { Section, SubTitle } from './SectionTitle'

// Mode "Atur tampilan" (admin): geser, ubah ukuran, dan atur ukuran huruf langsung di slide.
// LayoutOverlay = lapisan transparan di atas slide (pilih, seret, tarik sudut). LayoutToolbar = panel di samping slide
// (angka X, Y, lebar, tinggi, ukuran huruf, geser halus, reset). Hasilnya disimpan di deck.layoutOv lewat updateTop
// (lihat lib/layoutOv.js), jadi berlaku juga di mode presentasi dan export PPTX.

// Kunci pengaturan font (deck.fonts) untuk isi bubble tiap kartu chat; angkanya ukuran terbesar, bubble mengecil bila tidak muat.
const CHAT_FONT_KEY = { chat: 'rc-bubble', 'chat-saran': 'sa-bubble', 'chat-pantun': 'pt-bubble' }

// Gelembung chat bisa dipilih satu per satu: id pilihan = bub|<id elemen chat>|<id pesan>. Satu paket = avatar, nama, dan teks.
const bubKey = (chatId, itemId) => `bub|${chatId}|${itemId}`
const allBubbles = (els) =>
  els.filter((e) => e.type === 'chat').flatMap((c) => bubbleRects(c).map((b) => ({ ...b, chatId: c.id, key: bubKey(c.id, b.id) })))

const pct = (v, t) => `${(v / t) * 100}%`
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v))
const GREEN = '#18B56E'
const CORNERS = [
  ['tl', 0, 0],
  ['tr', 1, 0],
  ['bl', 0, 1],
  ['br', 1, 1],
]

function useElements(slide, deck) {
  return useMemo(() => layoutSlide(slide, deck).elements, [slide, deck])
}

export function LayoutOverlay({ slide, deck, updateTop }) {
  const edit = useLayoutEdit()
  const els = useElements(slide, deck)
  const list = useMemo(() => els.filter(isSelectable), [els])
  const sel = list.find((e) => e.id === edit.selId) || null
  const ids = edit.selId ? [edit.selId, ...(edit.more || [])] : []
  const selected = list.filter((e) => ids.includes(e.id))
  const [guides, setGuides] = useState({ vx: [], hy: [] })
  const [lock, setLock] = useState(false)
  const lockT = useRef(0)
  const [txt, setTxt] = useState(null) // { id, value }: sedang mengetik langsung di slide
  const bubbles = useMemo(() => allBubbles(els), [els])
  const rootRef = useRef(null)
  const drag = useRef(null)
  const raf = useRef(0)
  const pending = useRef(null)
  const ovRef = useRef(deck.layoutOv)
  ovRef.current = deck.layoutOv

  // Pindah slide: pilihan dilepas.
  useEffect(() => {
    setTxt(null)
    setEdit({ selId: null })
  }, [slide.key])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

  // Papan ketik: panah menggeser semua item terpilih 0,05 inci (Shift: 0,25 inci); Esc melepas pilihan.
  const kb = useRef(null)
  kb.current = { selected, els, bubbles, selId: edit.selId }
  useEffect(() => {
    const onKey = (ev) => {
      const t = ev.target
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return
      if (ev.key === 'Escape') {
        setEdit({ selId: null })
        return
      }
      // Delete / Backspace seperti di PowerPoint: item terpilih dihapus dari slide. Datanya tidak hilang; item hanya
      // disembunyikan dan bisa dikembalikan lewat daftar "Item tersembunyi".
      if (ev.key === 'Delete' || ev.key === 'Backspace') {
        const { selected: ds, bubbles: bl, selId } = kb.current
        const bub = bl.find((b) => b.key === selId)
        const patches = {}
        if (bub) patches[`b:${bub.id}`] = { hidden: true }
        else for (const e of ds) patches[e.id] = { hidden: true }
        if (!Object.keys(patches).length) return
        ev.preventDefault()
        updateTop('layoutOv', mergePatches(ovRef.current, slide.key, patches))
        setEdit({ selId: null })
        return
      }
      const step = ev.shiftKey ? 0.25 : 0.05
      const v = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[ev.key]
      const { selected: sl, els: all } = kb.current
      if (!v || !sl.length) return
      ev.preventDefault()
      const patches = {}
      for (const e of sl) Object.assign(patches, movePatches(all, e, e.x + v[0], e.y + v[1]))
      updateTop('layoutOv', mergePatches(ovRef.current, slide.key, patches))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [slide.key])

  // Perubahan saat menyeret dikumpulkan per frame supaya halus, lalu disimpan lewat updateTop.
  const flush = () => {
    cancelAnimationFrame(raf.current)
    raf.current = 0
    const p = pending.current
    pending.current = null
    if (p) updateTop('layoutOv', mergePatches(ovRef.current, slide.key, p))
  }
  const commit = (patches) => {
    pending.current = patches
    if (!raf.current) raf.current = requestAnimationFrame(flush)
  }

  const toUnits = (ev) => {
    const r = rootRef.current.getBoundingClientRect()
    return { px: ((ev.clientX - r.left) / r.width) * W, py: ((ev.clientY - r.top) / r.height) * H }
  }

  const down = (ev, el, mode, corner) => {
    ev.preventDefault()
    ev.stopPropagation()
    ev.currentTarget.setPointerCapture?.(ev.pointerId)
    let group = [el]
    if (mode === 'move') {
      if (ev.shiftKey) {
        // Shift + klik: tambah atau lepas dari pilihan, tanpa menyeret.
        const rest = ids.filter((i) => i !== el.id)
        if (ids.includes(el.id)) setEdit({ selId: rest[0] || null, more: rest.slice(1) })
        else if (ids[0] && list.some((e) => e.id === ids[0])) setEdit({ selId: ids[0], more: [...ids.slice(1), el.id] })
        else setEdit({ selId: el.id })
        return
      }
      if (ids.includes(el.id) && selected.length > 1) group = selected
      else setEdit({ selId: el.id })
    } else setEdit({ selId: el.id })
    drag.current = { mode, corner, el, group, snap: els, start: toUnits(ev), moved: false }
  }

  // Gelembung chat: seret menggeser seluruh paketnya (avatar, nama, teks) tanpa mengubah susunan kolom.
  const downBub = (ev, b) => {
    ev.preventDefault()
    ev.stopPropagation()
    ev.currentTarget.setPointerCapture?.(ev.pointerId)
    setEdit({ selId: b.key })
    drag.current = { mode: 'bub', b, start: toUnits(ev), moved: false }
  }

  const move = (ev) => {
    const d = drag.current
    if (!d) return
    const p = toUnits(ev)
    const dx = p.px - d.start.px
    const dy = p.py - d.start.py
    if (!d.moved && Math.hypot(dx, dy) < 0.05) return
    d.moved = true
    if (d.mode === 'bub') {
      // Bantuan posisi: menempel ke tepi/tengah bubble lain dan kartu chatnya, menyamakan jarak antar bubble, dan
      // menampilkan jarak ke tetangga (Alt: tanpa bantuan).
      let fx = dx
      let fy = dy
      if (ev.altKey) setGuides({ vx: [], hy: [], gaps: [] })
      else {
        const others = bubbles.filter((o) => o.key !== d.b.key && o.chatId === d.b.chatId)
        const card = els.find((e) => e.id === d.b.chatId)
        const base = { x: d.b.x + dx, y: d.b.y + dy, w: d.b.w, h: d.b.h }
        const sn = snapBox(base, [...others, ...(card ? [card] : [])], edit.grid)
        const moved = { ...base, x: base.x + sn.dx, y: base.y + sn.dy }
        const gp = gapHelp(moved, others)
        const useGx = sn.vx.length === 0
        const useGy = sn.hy.length === 0
        fx = dx + sn.dx + (useGx ? gp.dx : 0)
        fy = dy + sn.dy + (useGy ? gp.dy : 0)
        const fin = { ...base, x: d.b.x + fx, y: d.b.y + fy }
        setGuides({ vx: sn.vx, hy: sn.hy, gaps: gapHelp(fin, others).lines })
      }
      commit({ [`b:${d.b.id}`]: { dx: r2(d.b.dx + fx), dy: r2(d.b.dy + fy) } })
      return
    }
    const o = d.el
    if (d.mode === 'move') {
      // Seluruh kelompok digeser bersama; kotak gabungannya menempel ke garis bantu (Alt: tanpa menempel).
      const box = union(d.group)
      const movedIds = new Set(d.group.flatMap((g) => [g.id, ...kidsOf(d.snap, g).map((k) => k.id)]))
      const others = list.filter((e) => !movedIds.has(e.id))
      const sn = ev.altKey
        ? { dx: 0, dy: 0, vx: [], hy: [] }
        : snapBox({ x: box.x + dx, y: box.y + dy, w: box.w, h: box.h }, others, edit.grid)
      const fdx = clamp(dx + sn.dx, 0.3 - box.w - box.x, W - 0.3 - box.x)
      const fdy = clamp(dy + sn.dy, 0.3 - box.h - box.y, H - 0.3 - box.y)
      setGuides({ vx: sn.vx, hy: sn.hy })
      const patches = {}
      for (const g of d.group) Object.assign(patches, movePatches(d.snap, g, g.x + fdx, g.y + fdy))
      commit(patches)
      return
    }
    const left = d.corner.includes('l')
    const top = d.corner.includes('t')
    let nw = Math.max(MIN_BOX, o.w + (left ? -dx : dx))
    let nh = Math.max(MIN_BOX, o.h + (top ? -dy : dy))
    let nx = left ? o.x + o.w - nw : o.x
    let ny = top ? o.y + o.h - nh : o.y
    if (o.type === 'photo') {
      const k = Math.max(MIN_BOX / o.w, nw / o.w)
      nw = o.w * k
      nh = o.h * k
      nx = left ? o.x + o.w - nw : o.x
      ny = top ? o.y + o.h - nh : o.y
    } else if (!ev.altKey) {
      // Tepi yang ditarik menempel ke garis bantu.
      const others = list.filter((e) => e.id !== o.id && !kidsOf(d.snap, o).some((k) => k.id === e.id))
      const sn = snapBox({ x: nx, y: ny, w: nw, h: nh }, others, edit.grid, { x: [left ? 0 : 2], y: [top ? 0 : 2] })
      if (left) {
        nx += sn.dx
        nw = Math.max(MIN_BOX, nw - sn.dx)
      } else nw = Math.max(MIN_BOX, nw + sn.dx)
      if (top) {
        ny += sn.dy
        nh = Math.max(MIN_BOX, nh - sn.dy)
      } else nh = Math.max(MIN_BOX, nh + sn.dy)
      setGuides({ vx: sn.vx, hy: sn.hy })
    }
    commit(resizePatches(d.snap, o, { x: nx, y: ny, w: nw, h: nh }))
  }

  const up = () => {
    flush()
    drag.current = null
    setGuides({ vx: [], hy: [] })
  }

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-40 select-none"
      style={{ touchAction: 'none' }}
      onPointerDown={() => setEdit({ selId: null })}
    >
      <style>{'.sv-edit .sv-m{transition:none!important}'}</style>
      {edit.grid && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            backgroundImage:
              'linear-gradient(to right, rgba(24,181,110,0.18) 1px, transparent 1px), linear-gradient(to bottom, rgba(24,181,110,0.18) 1px, transparent 1px)',
            backgroundSize: `${pct(GRID * 5, W)} ${pct(GRID * 5, H)}`,
          }}
        />
      )}
      {list.map((e) => {
        const on = ids.includes(e.id)
        return (
          <div
            key={e.id}
            onPointerDown={(ev) => down(ev, e, 'move')}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            onDoubleClick={() => {
              if (e.type !== 'text') return
              if (!isTextEditable(e, slide)) {
                setLock(true)
                clearTimeout(lockT.current)
                lockT.current = setTimeout(() => setLock(false), 4500)
                return
              }
              setEdit({ selId: e.id, more: [] })
              setTxt({ id: e.id, value: e.runs ? e.runs.map((r) => r.text).join('') : String(e.text || '') })
            }}
            style={{
              position: 'absolute',
              left: pct(e.x, W),
              top: pct(e.y, H),
              width: pct(e.w, W),
              height: pct(e.h, H),
              boxSizing: 'border-box',
              border: on ? `2px solid ${GREEN}` : '1px dashed rgba(24,181,110,0.4)',
              background: on ? 'rgba(24,181,110,0.10)' : 'transparent',
              cursor: 'move',
              touchAction: 'none',
            }}
          />
        )
      })}
      {lock && (
        <div
          style={{ position: 'absolute', left: '50%', top: 8, transform: 'translateX(-50%)', zIndex: 6, maxWidth: '90%', pointerEvents: 'none' }}
          className="rounded-lg bg-black/80 px-3 py-2 text-center text-xs text-white"
        >
          Teks ini berasal dari data (isian sales/admin atau hitungan otomatis), jadi tidak bisa diubah di slide. Ubah lewat datanya.
        </div>
      )}
      {txt &&
        (() => {
          const e = list.find((x) => x.id === txt.id)
          if (!e) return null
          const rootW = rootRef.current?.getBoundingClientRect().width || 960
          const done = (save) => {
            const v = txt.value
            setTxt(null)
            const orig = e.runs ? e.runs.map((r) => r.text).join('') : String(e.text || '')
            if (save && v.trim() !== '' && v !== orig) updateTop('layoutOv', mergePatches(ovRef.current, slide.key, { [e.id]: { text: v } }))
          }
          return (
            <textarea
              autoFocus
              value={txt.value}
              onChange={(ev) => setTxt({ ...txt, value: ev.target.value })}
              onPointerDown={(ev) => ev.stopPropagation()}
              onDoubleClick={(ev) => ev.stopPropagation()}
              onBlur={() => done(true)}
              onFocus={(ev) => ev.target.select()}
              onKeyDown={(ev) => {
                ev.stopPropagation()
                if (ev.key === 'Escape') done(false)
                else if (ev.key === 'Enter' && (ev.ctrlKey || ev.metaKey || e.h < 0.9)) {
                  ev.preventDefault()
                  done(true)
                }
              }}
              style={{
                position: 'absolute',
                left: pct(e.x, W),
                top: pct(e.y, H),
                width: pct(Math.max(e.w, 1.2), W),
                minHeight: pct(e.h, H),
                boxSizing: 'border-box',
                fontSize: Math.max(10, ((e.size || 12) / 960) * rootW),
                lineHeight: 1.2,
                fontFamily: 'inherit',
                textAlign: e.align || 'left',
                background: 'rgba(255,255,255,0.97)',
                color: '#111',
                border: `2px solid ${GREEN}`,
                borderRadius: 4,
                padding: 2,
                resize: 'none',
                zIndex: 5,
              }}
            />
          )
        })()}
      {bubbles.map((b) => {
        const on = edit.selId === b.key
        return (
          <div
            key={b.key}
            onPointerDown={(ev) => downBub(ev, b)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            style={{
              position: 'absolute',
              left: pct(b.x, W),
              top: pct(b.y, H),
              width: pct(b.w, W),
              height: pct(b.h, H),
              boxSizing: 'border-box',
              border: on ? `2px solid ${GREEN}` : '1px dashed rgba(24,181,110,0.4)',
              background: on ? 'rgba(24,181,110,0.12)' : 'transparent',
              cursor: 'move',
              touchAction: 'none',
            }}
          />
        )
      })}
      {guides.vx.map((x) => (
        <div key={`v${x}`} style={{ position: 'absolute', left: pct(x, W), top: 0, bottom: 0, width: 0, borderLeft: `1px solid ${GREEN}`, pointerEvents: 'none' }} />
      ))}
      {(guides.gaps || []).map((g, i) => (
        <div
          key={`g${i}`}
          style={{
            position: 'absolute',
            left: pct(Math.min(g.x1, g.x2), W),
            top: pct(Math.min(g.y1, g.y2), H),
            width: g.x1 === g.x2 ? 0 : pct(Math.abs(g.x2 - g.x1), W),
            height: g.y1 === g.y2 ? 0 : pct(Math.abs(g.y2 - g.y1), H),
            borderLeft: g.x1 === g.x2 ? '1px solid #f59e0b' : 'none',
            borderTop: g.y1 === g.y2 ? '1px solid #f59e0b' : 'none',
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              position: 'absolute',
              left: '50%',
              top: '50%',
              transform: 'translate(-50%,-50%)',
              background: '#f59e0b',
              color: '#fff',
              fontSize: 10,
              lineHeight: '14px',
              padding: '0 4px',
              borderRadius: 4,
              whiteSpace: 'nowrap',
            }}
          >
            {g.t}
          </span>
        </div>
      ))}
      {guides.hy.map((y) => (
        <div key={`h${y}`} style={{ position: 'absolute', top: pct(y, H), left: 0, right: 0, height: 0, borderTop: `1px solid ${GREEN}`, pointerEvents: 'none' }} />
      ))}
      {sel &&
        selected.length === 1 &&
        sel.type !== 'chat' &&
        CORNERS.map(([c, fx, fy]) => (
          <div
            key={c}
            onPointerDown={(ev) => down(ev, sel, 'resize', c)}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
            style={{
              position: 'absolute',
              left: pct(sel.x + fx * sel.w, W),
              top: pct(sel.y + fy * sel.h, H),
              width: 26,
              height: 26,
              marginLeft: -13,
              marginTop: -13,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              touchAction: 'none',
              cursor: c === 'tl' || c === 'br' ? 'nwse-resize' : 'nesw-resize',
            }}
          >
            <span style={{ width: 12, height: 12, background: '#fff', border: `2px solid ${GREEN}`, borderRadius: 3 }} />
          </div>
        ))}
    </div>
  )
}

function labelOf(e) {
  if (e.type === 'text') return `Teks: ${String(e.text || '').replace(/\s+/g, ' ').trim().slice(0, 28) || e.id}`
  if (e.type === 'photo') return 'Foto'
  if (e.type === 'chat') return 'Kartu chat (bisa digeser; ukuran huruf bubble diatur di bawah)'
  return 'Kartu atau kotak'
}

const num = (v) => {
  const n = Number(String(v).trim().replace(',', '.'))
  return Number.isFinite(n) ? n : null
}

// Kolom angka: nilai diterapkan saat kolom ditinggalkan atau Enter ditekan. key memuat nilainya, jadi kolom ikut
// diperbarui bila angkanya berubah karena digeser atau ditarik di slide.
function Num({ label, value, onCommit, disabled }) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-muted">{label}</span>
      <Input
        key={`${label}-${value}`}
        type="text"
        inputMode="decimal"
        defaultValue={String(value)}
        disabled={disabled}
        className="h-10 text-right text-base tabular-nums sm:h-9 sm:text-sm"
        onBlur={(e) => onCommit(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      />
    </label>
  )
}

const KIND_NAME = { cover: 'Sampul', overview: 'Capaian semua sales', summary: 'Ringkasan', canvas: 'Canvasing', plan: 'Rencana', saran: 'Masukan', closing: 'Penutup' }
function slideName(sl, deck) {
  let n = KIND_NAME[sl.kind]
  if (sl.kind === 'sales') n = `Sales ${(deck.sales || []).find((x) => x.id === sl.salesId)?.name || ''}`.trim()
  if (sl.kind === 'summary') n = `Kesimpulan ${(deck.sales || []).find((x) => x.id === sl.salesId)?.name || ''}`.trim()
  if (sl.kind === 'canvas' && sl.pages > 1) n = `Canvasing ${sl.page + 1}`
  return `${sl.no ? `${sl.no}. ` : ''}${n || sl.key}${sl.copyOf ? ' (salinan)' : ''}`
}

export function LayoutToolbar({ slide, slides = [], deck, updateTop }) {
  const edit = useLayoutEdit()
  const els = useElements(slide, deck)
  const sel = els.filter(isSelectable).find((e) => e.id === edit.selId) || null
  const bsel = allBubbles(els).find((b) => b.key === edit.selId) || null
  const ids = edit.selId ? [edit.selId, ...(edit.more || [])] : []
  const selected = els.filter(isSelectable).filter((e) => ids.includes(e.id))
  const multi = !bsel && selected.length >= 2
  const ref = selected.find((e) => e.id === edit.selId) || selected[0]
  const changed = Object.keys(deck.layoutOv?.[slide.key] || {}).length
  const put = (next) => updateTop('layoutOv', next)
  const apply = (patches) => put(mergePatches(deck.layoutOv, slide.key, patches))
  const parent = sel ? parentOf(els, sel) : null

  const setPos = (field, v) => {
    const n = num(v)
    if (n == null || !sel) return
    apply(movePatches(els, sel, field === 'x' ? n : sel.x, field === 'y' ? n : sel.y))
  }
  const setBox = (field, v) => {
    const n = num(v)
    if (n == null || !sel || sel.type === 'chat') return
    const val = Math.max(MIN_BOX, n)
    const box = { x: sel.x, y: sel.y, w: sel.w, h: sel.h }
    if (sel.type === 'photo') {
      const k = val / (field === 'w' ? sel.w : sel.h)
      box.w = sel.w * k
      box.h = sel.h * k
    } else {
      box[field] = val
    }
    apply(resizePatches(els, sel, box))
  }
  const nudge = (dx, dy) => sel && apply(movePatches(els, sel, sel.x + dx, sel.y + dy))
  const setSize = (v) => {
    const n = num(v)
    if (n == null || !sel) return
    apply({ [sel.id]: { size: clamp(Math.round(n * 2) / 2, SIZE_MIN, SIZE_MAX) } })
  }
  // Satu angka untuk semua teks sejenis (mis. target di bawah grafik) di semua slide dan semua sales, lewat deck.fonts.
  const role = sel && sel.type === 'text' ? roleOf(slide, sel.id) : null
  const roleOn = role ? fontSize(deck, role.key) : null
  const applyRole = () => {
    const n = clamp(Math.round(sel.size * 2) / 2, FONT_MIN, FONT_MAX)
    updateTop('fonts', { ...(deck.fonts || {}), [role.key]: n })
    const mine = deck.layoutOv?.[slide.key]?.[sel.id]
    if (mine && 'size' in mine) {
      const { size: _s, ...rest } = mine
      updateTop('layoutOv', { ...deck.layoutOv, [slide.key]: { ...deck.layoutOv[slide.key], [sel.id]: rest } })
    }
  }
  const resetRole = () => {
    const { [role.key]: _r, ...rest } = deck.fonts || {}
    updateTop('fonts', rest)
  }
  // Kartu dipilih: ukuran huruf semua teks di dalamnya naik atau turun bersama.
  const kidTexts = sel && sel.type === 'rect' ? kidsOf(els, sel).filter((k) => k.type === 'text' && typeof k.size === 'number') : []
  const bumpKids = (d) => {
    const patches = {}
    for (const k of kidTexts) patches[k.id] = { size: clamp(Math.round((k.size + d) * 2) / 2, SIZE_MIN, SIZE_MAX) }
    apply(patches)
  }
  // Kartu chat dipilih: ukuran huruf bubble memakai deck.fonts supaya tata letak bubble dihitung ulang.
  const chatKey = sel && sel.type === 'chat' ? CHAT_FONT_KEY[sel.id] : null
  const chatPt = chatKey ? fontSize(deck, chatKey) ?? Math.round(16 * (sel.grid?.s || 1)) : null
  const setChatPt = (v) => {
    const n = num(v)
    if (n == null || !chatKey) return
    updateTop('fonts', { ...(deck.fonts || {}), [chatKey]: clamp(Math.round(n * 2) / 2, FONT_MIN, FONT_MAX) })
  }
  const resetChatPt = () => {
    const f = { ...(deck.fonts || {}) }
    delete f[chatKey]
    updateTop('fonts', f)
  }
  const bubOv = bsel ? deck.layoutOv?.[slide.key]?.[`b:${bsel.id}`]?.size : undefined
  const setBubPt = (v) => {
    const n = num(v)
    if (n == null || !bsel) return
    apply({ [`b:${bsel.id}`]: { size: clamp(Math.round(n * 2) / 2, SIZE_MIN, SIZE_MAX) } })
  }
  const nudgeBub = (dx, dy) => bsel && apply({ [`b:${bsel.id}`]: { dx: r2(bsel.dx + dx), dy: r2(bsel.dy + dy) } })
  const resetBub = () => put(resetIds(deck.layoutOv, slide.key, [`b:${bsel.id}`]))
  // Sembunyikan dan tampilkan lagi item. Daftar item tersembunyi dibaca dari layout tanpa penyembunyian supaya bisa diberi nama.
  const slideOv = deck.layoutOv?.[slide.key] || {}
  const movedOut = (deck.moved || []).filter((m) => m.from === slide.key)
  const hiddenIds = Object.keys(slideOv).filter((id) => slideOv[id]?.hidden === true && !movedOut.some((m) => m.id === id))
  const fullEls = useMemo(() => {
    if (!Object.values(slideOv).some((v) => v?.hidden === true)) return els
    const shown = Object.fromEntries(Object.entries(slideOv).map(([k, v]) => [k, { ...v, hidden: false }]))
    return layoutSlide(slide, { ...deck, layoutOv: { ...deck.layoutOv, [slide.key]: shown } }).elements
  }, [els, hiddenIds.length, movedOut.length, slide, deck])
  const hiddenLabel = (id) => {
    if (id.startsWith('b:')) {
      const b = allBubbles(fullEls).find((x) => x.id === id.slice(2))
      return b ? `Bubble ${b.sales}` : 'Bubble chat'
    }
    const e = fullEls.find((x) => x.id === id)
    return e ? labelOf(e) : id
  }
  const hide = (idList) => {
    const patches = {}
    for (const id of idList) patches[id] = { hidden: true }
    apply(patches)
    setEdit({ selId: null })
  }
  const showIds = (idList) => {
    const patches = {}
    for (const id of idList) patches[id] = { hidden: false }
    apply(patches)
  }
  // Duplikat slide: salinan memakai data yang sama dan mewarisi tata letak slide ini; hanya tata letaknya yang terpisah.
  const dupSlide = () => {
    const key = `dup-${Date.now().toString(36)}`
    updateTop('extraSlides', [...(deck.extraSlides || []), { key, from: slide.copyOf || slide.key }])
    if (deck.layoutOv?.[slide.key]) updateTop('layoutOv', { ...deck.layoutOv, [key]: deck.layoutOv[slide.key] })
    setEdit({ goto: key, selId: null })
  }
  const delCopy = () => {
    if (!slide.copyOf || !window.confirm('Hapus salinan slide ini beserta tata letaknya? Slide asli tidak terpengaruh.')) return
    updateTop('extraSlides', (deck.extraSlides || []).filter((x) => x.key !== slide.key))
    updateTop('moved', (deck.moved || []).filter((m) => m.from !== slide.key && m.to !== slide.key))
    updateTop('layoutOv', resetSlideOv(deck.layoutOv, slide.key))
    setEdit({ goto: slide.copyOf, selId: null })
  }
  // Pindah item ke slide lain: di slide asal disembunyikan, di slide tujuan muncul pada posisi yang sama (data tetap tersambung).
  const movable = multi ? selected : sel ? [sel] : []
  const pickMovable = () => {
    const tops = movable.filter((e) => e.type !== 'chat')
    return tops.filter((e) => !tops.some((o) => o !== e && o.type === 'rect' && kidsOf(els, o).some((k) => k.id === e.id)))
  }
  const moveTo = (toKey) => {
    if (!toKey) return
    const items = pickMovable()
    if (!items.length) return
    let moved = [...(deck.moved || [])]
    const hideP = {}
    for (const e of items) {
      if (e.id.startsWith('mv|')) {
        const m = moved.find((x) => x.to === slide.key && mvId(x.from, x.id) === e.id)
        if (m) moved = moved.filter((x) => x !== m).concat(m.from === toKey ? [] : [{ ...m, to: toKey }])
        if (m && m.from === toKey) updateTop('layoutOv', mergePatches(deck.layoutOv, m.from, { [m.id]: { hidden: false } }))
      } else {
        moved.push({ from: slide.key, to: toKey, id: e.id })
        hideP[e.id] = { hidden: true }
      }
    }
    updateTop('moved', moved)
    if (Object.keys(hideP).length) apply(hideP)
    setEdit({ goto: toKey, selId: null })
  }
  const moveBack = () => {
    const items = movable.filter((e) => e.id.startsWith('mv|'))
    let moved = [...(deck.moved || [])]
    let ov = deck.layoutOv
    let back = null
    for (const e of items) {
      const m = moved.find((x) => x.to === slide.key && mvId(x.from, x.id) === e.id)
      if (!m) continue
      moved = moved.filter((x) => x !== m)
      ov = mergePatches(ov, m.from, { [m.id]: { hidden: false } })
      back = m.from
    }
    if (!back) return
    updateTop('moved', moved)
    updateTop('layoutOv', ov)
    setEdit({ goto: back, selId: null })
  }
  const doAlign = (how) => apply(alignPatches(els, selected, how))
  const doDistribute = (axis) => apply(distributePatches(els, selected, axis))
  const doSame = (what) => apply(what === 'f' ? sameFontPatches(selected, ref) : sameSizePatches(els, selected, ref, what))
  const nudgeAll = (dx, dy) => {
    const patches = {}
    for (const e of selected) Object.assign(patches, movePatches(els, e, e.x + dx, e.y + dy))
    apply(patches)
  }
  const resetOne = () => put(resetIds(deck.layoutOv, slide.key, [sel.id, ...kidsOf(els, sel).map((k) => k.id)]))
  const resetAll = () => {
    if (window.confirm('Kembalikan semua elemen di slide ini ke tampilan otomatis?')) put(resetSlideOv(deck.layoutOv, slide.key))
  }

  return (
    <Section title="Atur tampilan" hint={changed ? `${changed} elemen diubah di slide ini` : 'Belum ada perubahan di slide ini'}>
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Ketuk elemen di slide untuk memilih, seret untuk menggeser, tarik kotak di sudut untuk mengubah ukuran. Kartu ikut membawa
        isinya. Perubahan tersimpan otomatis dan berlaku juga di mode presentasi dan export PPTX.
      </p>
      <p className="rounded-xl bg-black/5 p-3 text-xs text-muted">
        Penataan presisi: saat menyeret, item menempel ke tepi dan tengah slide serta item lain (garis hijau; tahan Alt untuk
        mematikan). Shift + klik memilih beberapa item. Tombol panah di papan ketik menggeser 0,05 inci (Shift: 0,25 inci), Esc
        melepas pilihan.
      </p>
      <Button variant={edit.grid ? 'default' : 'outline'} size="sm" aria-pressed={edit.grid} onClick={() => setEdit({ grid: !edit.grid })}>
        Kisi {edit.grid ? 'menyala' : 'mati'} (menempel tiap 0,1 inci)
      </Button>
      {bsel ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          <div>
            <SubTitle>Terpilih</SubTitle>
            <div className="mt-0.5 break-words text-sm font-semibold">Bubble {bsel.sales} (avatar, nama, dan teks satu paket)</div>
          </div>
          <div>
            <SubTitle>Ukuran huruf bubble ini (pt)</SubTitle>
            <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setBubPt((bubOv ?? bsel.pt) - 1)} aria-label="Kecilkan huruf bubble">
                A−
              </Button>
              <Num label="Ukuran huruf" value={r2(bubOv ?? bsel.pt)} onCommit={setBubPt} />
              <Button variant="outline" size="sm" onClick={() => setBubPt((bubOv ?? bsel.pt) + 1)} aria-label="Besarkan huruf bubble">
                A+
              </Button>
            </div>
            <p className="mt-1 text-[11px] text-muted">
              Avatar, nama, dan bubble ikut membesar atau mengecil bersama hurufnya; bubble lain di kolomnya bergeser menyesuaikan. Geseran hanya mengubah posisi tampilan bubble ini, bubble lain tidak ikut.
            </p>
          </div>
          <div>
            <SubTitle>Geser bubble</SubTitle>
            <p className="mt-0.5 text-[11px] text-muted">Seret bubble di slide, atau pakai tombol untuk geser halus.</p>
            <div className="mt-1 grid grid-cols-4 gap-2">
              <Button variant="outline" size="sm" onClick={() => nudgeBub(-0.05, 0)} aria-label="Geser bubble ke kiri">
                ←
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeBub(0, -0.05)} aria-label="Geser bubble ke atas">
                ↑
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeBub(0, 0.05)} aria-label="Geser bubble ke bawah">
                ↓
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeBub(0.05, 0)} aria-label="Geser bubble ke kanan">
                →
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => hide([`b:${bsel.id}`])}>
              Sembunyikan bubble
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEdit({ selId: bsel.chatId })}>
              Pilih kartu chat
            </Button>
            <Button variant="outline" size="sm" onClick={resetBub} disabled={!deck.layoutOv?.[slide.key]?.[`b:${bsel.id}`]}>
              Reset ukuran dan posisi
            </Button>
          </div>
        </div>
      ) : multi ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          <div>
            <SubTitle>Terpilih</SubTitle>
            <div className="mt-0.5 text-sm font-semibold">{selected.length} item (acuan: yang pertama dipilih)</div>
          </div>
          <div>
            <SubTitle>Rata</SubTitle>
            <div className="mt-1 grid grid-cols-3 gap-2">
              {[
                ['l', 'Kiri'],
                ['c', 'Tengah'],
                ['r', 'Kanan'],
                ['t', 'Atas'],
                ['m', 'Tengah tegak'],
                ['b', 'Bawah'],
              ].map(([k, t]) => (
                <Button key={k} variant="outline" size="sm" onClick={() => doAlign(k)}>
                  {t}
                </Button>
              ))}
            </div>
          </div>
          <div>
            <SubTitle>Sebar jarak sama (minimal 3 item)</SubTitle>
            <div className="mt-1 grid grid-cols-2 gap-2">
              <Button variant="outline" size="sm" onClick={() => doDistribute('x')} disabled={selected.length < 3}>
                Mendatar
              </Button>
              <Button variant="outline" size="sm" onClick={() => doDistribute('y')} disabled={selected.length < 3}>
                Menurun
              </Button>
            </div>
          </div>
          <div>
            <SubTitle>Samakan dengan item acuan</SubTitle>
            <div className="mt-1 grid grid-cols-3 gap-2">
              <Button variant="outline" size="sm" onClick={() => doSame('w')}>
                Lebar
              </Button>
              <Button variant="outline" size="sm" onClick={() => doSame('h')}>
                Tinggi
              </Button>
              <Button variant="outline" size="sm" onClick={() => doSame('f')}>
                Huruf
              </Button>
            </div>
          </div>
          <div>
            <SubTitle>Geser halus semua</SubTitle>
            <div className="mt-1 grid grid-cols-4 gap-2">
              <Button variant="outline" size="sm" onClick={() => nudgeAll(-0.05, 0)} aria-label="Geser ke kiri">
                ←
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeAll(0, -0.05)} aria-label="Geser ke atas">
                ↑
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeAll(0, 0.05)} aria-label="Geser ke bawah">
                ↓
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudgeAll(0.05, 0)} aria-label="Geser ke kanan">
                →
              </Button>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => hide(selected.map((e) => e.id))}>
              Sembunyikan semua
            </Button>
            <Button variant="outline" size="sm" onClick={() => setEdit({ selId: ref.id })}>
              Pilih satu saja
            </Button>
          </div>
        </div>
      ) : sel ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          <div>
            <SubTitle>Terpilih</SubTitle>
            <div className="mt-0.5 break-words text-sm font-semibold">{labelOf(sel)}</div>
            {sel.type === 'text' && (
              <p className="mt-0.5 text-[11px] text-muted">
                {isTextEditable(sel, slide) ? 'Klik dua kali teks di slide untuk mengubah isinya.' : 'Teks dari data sales/admin atau hitungan otomatis: tidak bisa diedit di sini.'}
              </p>
            )}
          </div>
          {parent && (
            <Button variant="outline" size="sm" onClick={() => setEdit({ selId: parent.id })}>
              Pilih kartunya
            </Button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Num label="X (inci)" value={r2(sel.x)} onCommit={(v) => setPos('x', v)} />
            <Num label="Y (inci)" value={r2(sel.y)} onCommit={(v) => setPos('y', v)} />
            <Num label="Lebar (inci)" value={r2(sel.w)} onCommit={(v) => setBox('w', v)} disabled={sel.type === 'chat'} />
            <Num label="Tinggi (inci)" value={r2(sel.h)} onCommit={(v) => setBox('h', v)} disabled={sel.type === 'chat' || sel.type === 'photo'} />
          </div>
          <div>
            <SubTitle>Geser halus</SubTitle>
            <div className="mt-1 grid grid-cols-4 gap-2">
              <Button variant="outline" size="sm" onClick={() => nudge(-0.05, 0)} aria-label="Geser ke kiri">
                ←
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudge(0, -0.05)} aria-label="Geser ke atas">
                ↑
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudge(0, 0.05)} aria-label="Geser ke bawah">
                ↓
              </Button>
              <Button variant="outline" size="sm" onClick={() => nudge(0.05, 0)} aria-label="Geser ke kanan">
                →
              </Button>
            </div>
          </div>
          {sel.type === 'text' && (
            <div>
              <SubTitle>Ukuran huruf (pt)</SubTitle>
              <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setSize(sel.size - 1)} aria-label="Kecilkan huruf">
                  A−
                </Button>
                <Num label="Ukuran" value={r2(sel.size)} onCommit={setSize} />
                <Button variant="outline" size="sm" onClick={() => setSize(sel.size + 1)} aria-label="Besarkan huruf">
                  A+
                </Button>
              </div>
            </div>
          )}
          {role && (
            <div className="space-y-1.5 rounded-lg bg-black/5 p-2">
              <div className="text-[11px] text-muted">
                Jenis teks: <b>{role.label}</b>
                {roleOn ? ` (semua ${roleOn} pt)` : ` (bawaan ${role.def} pt)`}
              </div>
              <div className="flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={applyRole}>
                  Terapkan {r2(sel.size)} pt ke semua teks sejenis
                </Button>
                {roleOn != null && (
                  <Button variant="ghost" size="sm" onClick={resetRole}>
                    Kembali ke bawaan
                  </Button>
                )}
              </div>
              <p className="text-[11px] text-muted">Berlaku di semua slide dan semua sales. Teks yang ukurannya diatur sendiri tetap memakai angkanya.</p>
            </div>
          )}
          {kidTexts.length > 0 && (
            <div>
              <SubTitle>Ukuran huruf isi kartu</SubTitle>
              <div className="mt-1 grid grid-cols-2 gap-2">
                <Button variant="outline" size="sm" onClick={() => bumpKids(-1)} aria-label="Kecilkan huruf isi kartu">
                  A−
                </Button>
                <Button variant="outline" size="sm" onClick={() => bumpKids(1)} aria-label="Besarkan huruf isi kartu">
                  A+
                </Button>
              </div>
              <p className="mt-1 text-[11px] text-muted">Mengubah {kidTexts.length} teks di dalam kartu sekaligus, 1 pt tiap ketukan.</p>
            </div>
          )}
          {chatKey && (
            <div>
              <SubTitle>Ukuran huruf bubble (pt)</SubTitle>
              <div className="mt-1 grid grid-cols-[auto_1fr_auto] items-end gap-2">
                <Button variant="outline" size="sm" onClick={() => setChatPt(chatPt - 1)} aria-label="Kecilkan huruf bubble">
                  A−
                </Button>
                <Num label="Ukuran huruf" value={r2(chatPt)} onCommit={setChatPt} />
                <Button variant="outline" size="sm" onClick={() => setChatPt(chatPt + 1)} aria-label="Besarkan huruf bubble">
                  A+
                </Button>
              </div>
              <p className="mt-1 text-[11px] text-muted">Bubble ikut membesar atau mengecil bersama hurufnya. Bila terlalu besar, bubble bisa keluar dari kartu; pakai "Kembalikan huruf otomatis" agar muat sendiri.</p>
              {fontSize(deck, chatKey) != null && (
                <Button variant="outline" size="sm" className="mt-2" onClick={resetChatPt}>
                  Kembalikan huruf otomatis
                </Button>
              )}
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={resetOne}>
              Reset elemen ini
            </Button>
            <Button variant="outline" size="sm" onClick={() => hide([sel.id])}>
              Sembunyikan
            </Button>
          </div>
        </div>
      ) : (
        <p className="text-xs text-muted">Belum ada elemen yang dipilih.</p>
      )}
      {!bsel && movable.length > 0 && (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3">
          <SubTitle>Pindah ke slide lain</SubTitle>
          <select
            className="h-9 w-full rounded-md border border-line bg-white px-2 text-sm"
            value=""
            onChange={(ev) => moveTo(ev.target.value)}
          >
            <option value="">Pilih slide tujuan…</option>
            {slides.filter((x) => x.key !== slide.key).map((x) => (
              <option key={x.key} value={x.key}>
                {slideName(x, deck)}
              </option>
            ))}
          </select>
          {movable.some((e) => e.id.startsWith('mv|')) && (
            <Button variant="outline" size="sm" onClick={moveBack}>
              Kembalikan ke slide asal
            </Button>
          )}
          <p className="text-[11px] text-muted">Item disembunyikan di slide asal dan muncul di slide tujuan pada posisi yang sama. Kartu chat tidak bisa dipindah.</p>
        </div>
      )}
      {movedOut.length > 0 && (
        <div className="space-y-1 rounded-xl border border-line bg-white p-3">
          <SubTitle>Dipindah dari slide ini ({movedOut.length})</SubTitle>
          {movedOut.map((m) => (
            <div key={m.id + m.to} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">
                {hiddenLabel(m.id)} → {slideName(slides.find((x) => x.key === m.to) || { key: m.to }, deck)}
              </span>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  updateTop('moved', (deck.moved || []).filter((x) => x !== m))
                  apply({ [m.id]: { hidden: false } })
                }}
              >
                Kembalikan
              </Button>
            </div>
          ))}
        </div>
      )}
      {hiddenIds.length > 0 && (
        <div className="space-y-2 rounded-xl border border-line bg-white p-3">
          <SubTitle>Item tersembunyi ({hiddenIds.length})</SubTitle>
          {hiddenIds.map((id) => (
            <div key={id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 flex-1 truncate">{hiddenLabel(id)}</span>
              <Button variant="outline" size="sm" onClick={() => showIds([id])}>
                Tampilkan
              </Button>
            </div>
          ))}
          {hiddenIds.length > 1 && (
            <Button variant="outline" size="sm" onClick={() => showIds(hiddenIds)}>
              Tampilkan semua
            </Button>
          )}
        </div>
      )}
      <div className="space-y-2 rounded-xl border border-line bg-white p-3">
        <SubTitle>Slide ini</SubTitle>
        <p className="text-[11px] text-muted">
          {slide.copyOf
            ? 'Ini salinan slide. Datanya sama dengan slide asal, tata letaknya terpisah.'
            : 'Duplikat membuat salinan tepat setelah slide ini. Datanya sama dan tetap tersambung, tata letaknya bisa diubah sendiri.'}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={dupSlide}>
            Duplikat slide
          </Button>
          {slide.copyOf && (
            <Button variant="outline" size="sm" onClick={delCopy}>
              Hapus salinan ini
            </Button>
          )}
        </div>
      </div>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" onClick={resetAll} disabled={!changed}>
          Reset slide
        </Button>
        <Button size="sm" onClick={() => setEdit({ on: false, selId: null })}>
          Selesai
        </Button>
      </div>
    </Section>
  )
}
