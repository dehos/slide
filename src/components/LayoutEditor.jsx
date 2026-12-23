import { useEffect, useMemo, useRef } from 'react'
import { H, W } from '../lib/layout'
import { layoutSlide } from '../lib/layoutPlan'
import { FONT_MAX, FONT_MIN, fontSize } from '../lib/fonts'
import { bubbleRects } from '../lib/chat'
import {
  MIN_BOX,
  SIZE_MAX,
  SIZE_MIN,
  isSelectable,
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
  const bubbles = useMemo(() => allBubbles(els), [els])
  const rootRef = useRef(null)
  const drag = useRef(null)
  const raf = useRef(0)
  const pending = useRef(null)
  const ovRef = useRef(deck.layoutOv)
  ovRef.current = deck.layoutOv

  // Pindah slide: pilihan dilepas.
  useEffect(() => {
    setEdit({ selId: null })
  }, [slide.key])
  useEffect(() => () => cancelAnimationFrame(raf.current), [])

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
    setEdit({ selId: el.id })
    drag.current = { mode, corner, el, snap: els, start: toUnits(ev), moved: false }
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
      commit({ [`b:${d.b.id}`]: { dx: r2(d.b.dx + dx), dy: r2(d.b.dy + dy) } })
      return
    }
    const o = d.el
    if (d.mode === 'move') {
      commit(movePatches(d.snap, o, clamp(o.x + dx, 0.3 - o.w, W - 0.3), clamp(o.y + dy, 0.3 - o.h, H - 0.3)))
      return
    }
    const left = d.corner.includes('l')
    const top = d.corner.includes('t')
    let nw = Math.max(MIN_BOX, o.w + (left ? -dx : dx))
    let nh = Math.max(MIN_BOX, o.h + (top ? -dy : dy))
    if (o.type === 'photo') {
      const k = Math.max(MIN_BOX / o.w, nw / o.w)
      nw = o.w * k
      nh = o.h * k
    }
    commit(resizePatches(d.snap, o, { x: left ? o.x + o.w - nw : o.x, y: top ? o.y + o.h - nh : o.y, w: nw, h: nh }))
  }

  const up = () => {
    flush()
    drag.current = null
  }

  return (
    <div
      ref={rootRef}
      className="absolute inset-0 z-40 select-none"
      style={{ touchAction: 'none' }}
      onPointerDown={() => setEdit({ selId: null })}
    >
      <style>{'.sv-edit .sv-m{transition:none!important}'}</style>
      {list.map((e) => {
        const on = sel?.id === e.id
        return (
          <div
            key={e.id}
            onPointerDown={(ev) => down(ev, e, 'move')}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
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
      {sel &&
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

export function LayoutToolbar({ slide, deck, updateTop }) {
  const edit = useLayoutEdit()
  const els = useElements(slide, deck)
  const sel = els.filter(isSelectable).find((e) => e.id === edit.selId) || null
  const bsel = allBubbles(els).find((b) => b.key === edit.selId) || null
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
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setEdit({ selId: bsel.chatId })}>
              Pilih kartu chat
            </Button>
            <Button variant="outline" size="sm" onClick={resetBub} disabled={!deck.layoutOv?.[slide.key]?.[`b:${bsel.id}`]}>
              Reset ukuran dan posisi
            </Button>
          </div>
        </div>
      ) : sel ? (
        <div className="space-y-3 rounded-xl border border-line bg-white p-3">
          <div>
            <SubTitle>Terpilih</SubTitle>
            <div className="mt-0.5 break-words text-sm font-semibold">{labelOf(sel)}</div>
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
          <Button variant="outline" size="sm" onClick={resetOne}>
            Reset elemen ini
          </Button>
        </div>
      ) : (
        <p className="text-xs text-muted">Belum ada elemen yang dipilih.</p>
      )}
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
