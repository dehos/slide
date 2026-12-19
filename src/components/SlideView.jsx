import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { cn } from '../lib/utils'
import { C, H, ORB, W, FONT, layoutSlide } from '../lib/layout'
import { BAR_SHADOW, GLOSS, barPalette, barRadii, rgbStr } from '../lib/bar3d'
import { MORPH_MS } from '../lib/morph'
import { APP_VERSION } from '../lib/version'
import { chatColor, chatDelay, chatRows } from '../lib/chat'

const pc = (v, total) => `${(v / total) * 100}%`

function salesOf(deck, slide) {
  return slide.salesId ? deck.sales.find((s) => s.id === slide.salesId) : null
}

function rgba(hex, a = 1) {
  const n = parseInt(hex, 16)
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${a})`
}

const ORB_BG = `radial-gradient(circle farthest-side at ${ORB.cx * 100}% ${ORB.cy * 100}%, ${ORB.stops
  .map(([o, c]) => `#${c} ${o * 100}%`)
  .join(', ')})`

// Elemen kolom orang (foto, kartu kaca, lingkaran persen) yang baru muncul masuk dengan gerak: foto naik dari bawah,
// kartu dan lingkaran bergeser dari kanan. Elemen lain tetap memudar masuk.
const riseClass = (id) => (id === 'photo' ? 'sv-ru' : id === 'ring' || String(id).startsWith('target-') ? 'sv-rr' : 'sv-in')

const JUSTIFY = { left: 'flex-start', center: 'center', right: 'flex-end' }

// CSS transisi Morph. Elemen dengan id yang sama di slide lama dan baru bergeser/berubah ukuran
// (transition), elemen baru muncul perlahan (sv-in), elemen yang hilang memudar (sv-out).
const EASE = 'cubic-bezier(.4,0,.2,1)'
const MORPH_CSS = `
.sv-m{transition:left ${MORPH_MS}ms ${EASE},top ${MORPH_MS}ms ${EASE},width ${MORPH_MS}ms ${EASE},height ${MORPH_MS}ms ${EASE},font-size ${MORPH_MS}ms ${EASE},background-color ${MORPH_MS}ms ease,color ${MORPH_MS}ms ease,border-radius ${MORPH_MS}ms ease}
.sv-in{animation:sv-in ${MORPH_MS}ms ease both}
.sv-ru{animation:sv-ru ${MORPH_MS}ms ${EASE} both}
.sv-rr{animation:sv-rr ${MORPH_MS}ms ${EASE} both}
@keyframes sv-ru{from{opacity:0;transform:translateY(4cqw)}to{opacity:1;transform:none}}
@keyframes sv-rr{from{opacity:0;transform:translateX(4cqw)}to{opacity:1;transform:none}}
.sv-out{animation:sv-out ${MORPH_MS}ms ease both;pointer-events:none}
@keyframes sv-in{from{opacity:0}to{opacity:1}}
@keyframes sv-out{from{opacity:1}to{opacity:0}}
@keyframes sv-pt{from{opacity:0;transform:translateX(2.5cqw)}to{opacity:1;transform:none}}
.sv-pt{animation:sv-pt 650ms ${EASE} both}
@keyframes sv-bob{from{transform:translateY(0)}to{transform:translateY(-1.8cqw)}}
.sv-bob{animation:sv-bob 2.4s ease-in-out infinite alternate;will-change:transform}
@keyframes sv-marq{from{transform:translateX(0)}to{transform:translateX(var(--mq))}}
@media (prefers-reduced-motion:reduce){.sv-bob{animation:none}.sv-pt{animation:none}.sv-m{transition:none}.sv-in,.sv-ru,.sv-rr{animation:none}.sv-out{display:none}.sv-marq{animation:none!important}}
`

// Strip sales di slide Ringkasan (elemen bertanda `marq`): bergerak dari kanan ke kiri terus-menerus.
// Wadah memotong strip di pita MQ (inci); strip digeser dari 0 ke -panjang putaran lalu mengulang, dan karena
// layout mengulang isi strip, putarannya mulus. Kecepatan MARQ_IPS inci per detik.
const MARQ_IPS = 1.4
const MQ = { top: 1.6, bottom: 6.75 }

// Menentukan elemen apa yang digambar saat pindah slide.
// Hasil: daftar {e, cls, z}. Urutan DOM dijaga stabil (berdasarkan urutan kemunculan id) dan tumpukan
// diatur lewat z-index, supaya elemen yang sama tidak dipindah di DOM (pemindahan membatalkan transisi CSS).
function useMorph(elements, slideKey, enabled) {
  const last = useRef(elements)
  const order = useRef([])
  const [st, setSt] = useState({ key: slideKey, enter: null, leaving: [] })

  let cur = st
  if (st.key !== slideKey) {
    if (enabled) {
      const now = new Set(elements.map((e) => e.id))
      const before = new Set(last.current.map((e) => e.id))
      cur = {
        key: slideKey,
        enter: new Set([...now].filter((id) => !before.has(id))),
        leaving: last.current.filter((e) => !now.has(e.id)),
      }
    } else {
      cur = { key: slideKey, enter: null, leaving: [] }
    }
    setSt(cur)
  }

  useEffect(() => {
    last.current = elements
  })

  useEffect(() => {
    if (!st.enter && !st.leaving.length) return undefined
    const t = setTimeout(() => setSt((s) => (s === st ? { ...s, enter: null, leaving: [] } : s)), MORPH_MS + 80)
    return () => clearTimeout(t)
  }, [st])

  if (!enabled) return elements.map((e) => ({ e }))

  const byId = new Map()
  cur.leaving.forEach((e) => byId.set(e.id, { e, cls: 'sv-out', z: 0 }))
  elements.forEach((e, i) => byId.set(e.id, { e, cls: cur.enter?.has(e.id) ? `sv-m ${riseClass(e.id)}` : 'sv-m', z: i + 1 }))
  byId.forEach((_, id) => {
    if (!order.current.includes(id)) order.current.push(id)
  })
  return order.current.filter((id) => byId.has(id)).map((id) => byId.get(id))
}

// Batang halus (tipis, tidak lebay). Resep warna dan bentuk dari bar3d.js, sama dengan gambar batang di export PPTX.
function barStyle(e, box, lite) {
  const r = barRadii(e.w, e.h)
  const radius = `${(r.top / W) * 100}cqw ${(r.top / W) * 100}cqw ${(r.bottom / W) * 100}cqw ${(r.bottom / W) * 100}cqw`
  if (e.kind === 'track') {
    return {
      ...box,
      boxSizing: 'border-box',
      borderRadius: radius,
      background: 'rgba(20, 60, 45, 0.06)',
      border: '1px solid rgba(255, 255, 255, 0.6)',
      boxShadow: lite ? undefined : 'inset 0 0.1cqw 0.25cqw rgba(0, 0, 0, 0.08)',
    }
  }
  const p = barPalette(e.color)
  const body = `linear-gradient(90deg, ${p.stops.map(([o, k]) => `${rgbStr(p[k])} ${o * 100}%`).join(', ')})`
  const gloss = `linear-gradient(90deg, ${GLOSS.map(([o, a]) => `rgba(255, 255, 255, ${a}) ${o * 100}%`).join(', ')})`
  return {
    ...box,
    borderRadius: radius,
    background: `${gloss}, ${body}`,
    opacity: e.kind === 'flat' ? 0.8 : undefined,
    boxShadow: lite ? undefined : BAR_SHADOW.webCss,
  }
}

// Halaman luar yang ditanam di slide (slide Masukan Sales): berkas HTML di folder public, dimuat di iframe tersandbox
// (hanya boleh menjalankan skrip, tanpa akses ke data atau sesi aplikasi). Halaman digambar pada ukuran tetap
// e.vw x e.vh px lalu diperkecil dengan transform sesuai lebar kotaknya, jadi tampilannya sama di semua ukuran layar.
// pointer-events none: ketukan tetap sampai ke slide (maju/mundur di mode presentasi), dan animasi halaman mulai
// lagi setiap slide dibuka. Foto sales (e.photos) dikirim ke halaman lewat postMessage. Thumbnail (lite) hanya
// menggambar tiruan sederhana, tanpa memuat halaman.
const FRAME_BUBBLES = [
  [8, 20, 55, 8, '#fff'],
  [8, 31, 68, 11, '#fff'],
  [38, 47, 54, 8, '#1faa59'],
  [8, 58, 60, 8, '#fff'],
  [38, 69, 40, 8, '#1faa59'],
]

function FrameEl({ e, box, cls, lite }) {
  const host = useRef(null)
  const frame = useRef(null)
  const ready = useRef(false)
  const sent = useRef(null)
  const [scale, setScale] = useState(0)

  useLayoutEffect(() => {
    const el = host.current
    if (lite || !el) return undefined
    const fit = () => setScale(el.getBoundingClientRect().width / e.vw)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    return () => ro.disconnect()
  }, [lite, e.vw])

  // Kirim foto ke halaman di dalam iframe, hanya bila isinya berubah dan halaman sudah selesai dimuat.
  const send = () => {
    const win = frame.current?.contentWindow
    if (!win || !ready.current) return
    const p = e.photos || {}
    const keys = Object.keys(p)
    const was = sent.current
    if (was && keys.length === Object.keys(was).length && keys.every((k) => was[k] === p[k])) return
    sent.current = p
    win.postMessage({ foto: p }, '*')
  }
  useEffect(send)

  const cw = (v) => `${(v / W) * 100}cqw`
  // Poin pembahasan (e.points) langsung tampil bersama slide, tidak menunggu animasi chat selesai.
  const pts = e.points || null
  return (
    <>
    <div
      ref={host}
      className={cls}
      style={{ ...box, overflow: 'hidden', borderRadius: `${(e.radius / W) * 100}cqw`, background: '#f3efe9', pointerEvents: 'none' }}
    >
      {lite ? (
        <>
          <div style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: '9%', background: '#f6f2ee' }} />
          {FRAME_BUBBLES.map(([x, y, w, h, c], i) => (
            <div key={i} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: `${w}%`, height: `${h}%`, background: c, borderRadius: '0.6cqw' }} />
          ))}
        </>
      ) : (
        scale > 0 && (
          <iframe
            ref={frame}
            title="Animasi chat grup sales"
            src={`${import.meta.env.BASE_URL}${e.page}?v=${APP_VERSION}`}
            sandbox="allow-scripts"
            referrerPolicy="no-referrer"
            tabIndex={-1}
            onLoad={() => {
              ready.current = true
              sent.current = null
              send()
            }}
            style={{ position: 'absolute', left: 0, top: 0, width: e.vw, height: e.vh, border: 0, transformOrigin: '0 0', transform: `scale(${scale})` }}
          />
        )
      )}
    </div>
    {pts && (
      <div className={cls} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: box.zIndex }}>
        {pts.map((p, i) => (
          <div
            key={i}
            className={lite ? undefined : 'sv-pt'}
            style={{
              position: 'absolute',
              left: pc(p.x, W),
              top: pc(p.y, H),
              width: pc(p.w, W),
              height: pc(p.h, H),
              boxSizing: 'border-box',
              display: 'flex',
              alignItems: 'center',
              gap: cw(0.3),
              padding: `0 ${cw(0.3)}`,
              background: 'rgba(255, 255, 255, 0.55)',
              border: '1px solid rgba(255, 255, 255, 0.9)',
              borderRadius: cw(0.25),
              boxShadow: lite ? undefined : '0 0.8cqw 2.4cqw rgba(20, 70, 45, 0.10)',
              backdropFilter: lite ? undefined : 'blur(1.1cqw)',
              WebkitBackdropFilter: lite ? undefined : 'blur(1.1cqw)',
            }}
          >
            <div
              style={{
                flex: 'none',
                width: cw(0.62),
                height: cw(0.62),
                borderRadius: '50%',
                background: `#${C.green}`,
                color: '#fff',
                fontWeight: 700,
                fontSize: `${(18 / 960) * 100}cqw`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {i + 1}
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: `${(20 / 960) * 100}cqw`, fontWeight: 700, color: `#${C.ink}`, lineHeight: 1.2 }}>{p.t}</div>
              <div style={{ marginTop: cw(0.08), fontSize: `${(14 / 960) * 100}cqw`, color: `#${C.muted}`, lineHeight: 1.3 }}>{p.d}</div>
            </div>
          </div>
        ))}
      </div>
    )}
    </>
  )
}

// Slide Rencana: pesan sales tampil seperti chat grup. Pesan muncul satu per satu (jeda mengikuti panjang pesan yang
// baru tampil), bubble baru membuka tingginya perlahan sehingga pesan lama bergeser naik, dan yang terlama terpotong
// di atas. Pesan baru yang masuk saat slide terbuka ikut muncul dengan cara yang sama. Thumbnail dan pengguna yang
// mengurangi animasi langsung melihat semuanya. Pointer-events none: ketukan tetap sampai ke slide.
const DOODLE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='120' height='120' viewBox='0 0 120 120' fill='none' stroke='%238a7350' stroke-opacity='.22' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'%3E%3Cg transform='translate%2818 20%29'%3E%3Ccircle cx='0' cy='0' r='3'/%3E%3Ccircle cx='0' cy='-8' r='5'/%3E%3Ccircle cx='7.6' cy='-2.5' r='5'/%3E%3Ccircle cx='4.7' cy='6.5' r='5'/%3E%3Ccircle cx='-4.7' cy='6.5' r='5'/%3E%3Ccircle cx='-7.6' cy='-2.5' r='5'/%3E%3Cpath d='M0 14v12'/%3E%3C/g%3E%3Cpath transform='translate%2878 18%29' d='M0 6c-8-6-8-13-3-14 3-1 3 2 3 4 0-2 0-5 3-4 5 1 5 8-3 14z'/%3E%3Cpath transform='translate%28100 70%29' d='M0-9l2.6 6 6.4.6-4.9 4.2 1.5 6.3L0 4.8-5.6 8l1.5-6.3-4.9-4.2 6.4-.6z'/%3E%3Cg transform='translate%2824 78%29'%3E%3Cpath d='M-10-8h20a4 4 0 014 4v10a4 4 0 01-4 4h-9l-7 6v-6h-4a4 4 0 01-4-4v-10a4 4 0 014-4z'/%3E%3Cpath d='M-6-1h12M-6 3h7'/%3E%3C/g%3E%3Cpath transform='translate%2862 62%29' d='M0 12C-2 2 4-6 14-10 12 0 8 10 0 12zM0 12L6 0'/%3E%3Cpath transform='translate%2860 104%29' d='M0-6v12M-6 0h12'/%3E%3Cpath transform='translate%28100 24%29' d='M0-4v8M-4 0h8'/%3E%3Ccircle cx='46' cy='36' r='1.8'/%3E%3Ccircle cx='88' cy='100' r='1.8'/%3E%3Ccircle cx='8' cy='54' r='1.8'/%3E%3C/svg%3E"

function ChatAvatar({ name, src, size }) {
  const base = { flex: 'none', width: size, height: size, borderRadius: '50%', marginRight: `${(0.12 / W) * 100}cqw`, boxShadow: '0 1px 2px rgba(0,0,0,0.18)' }
  if (src) {
    return <div style={{ ...base, backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center top', backgroundColor: '#fff' }} />
  }
  return (
    <div style={{ ...base, background: chatColor(name), color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: `calc(${size} * 0.46)` }}>
      {String(name || '?').trim().charAt(0).toUpperCase()}
    </div>
  )
}

function ChatBubble({ r, instant, avatar }) {
  const [open, setOpen] = useState(instant)
  useEffect(() => {
    if (instant) return undefined
    let b
    const a = requestAnimationFrame(() => {
      b = requestAnimationFrame(() => setOpen(true))
    })
    return () => {
      cancelAnimationFrame(a)
      cancelAnimationFrame(b)
    }
  }, [instant])
  const cw = (v) => `${(v / W) * 100}cqw`
  const fs = (px) => `${(px / 960) * 100}cqw`
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateRows: open ? '1fr' : '0fr',
        opacity: open ? 1 : 0,
        transition: instant ? undefined : 'grid-template-rows 520ms cubic-bezier(.4,0,.2,1), opacity 520ms ease',
        flex: 'none',
      }}
    >
      <div style={{ overflow: 'hidden', minHeight: 0 }}>
        {r.day && (
          <div style={{ display: 'flex', justifyContent: 'center', padding: `${cw(0.05)} 0 ${cw(0.14)}` }}>
            <span style={{ background: 'rgba(255,255,255,0.85)', color: `#${C.muted}`, fontSize: fs(10.5), padding: `${cw(0.03)} ${cw(0.2)}`, borderRadius: cw(0.2), boxShadow: '0 1px 2px rgba(0,0,0,0.08)' }}>{r.day}</span>
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'flex-start', paddingBottom: cw(0.14) }}>
          <ChatAvatar name={r.sales} src={avatar} size={cw(0.46)} />
          <div
            style={{
              maxWidth: '72%',
              minWidth: cw(1.7),
              background: '#fff',
              borderRadius: `${cw(0.04)} ${cw(0.16)} ${cw(0.16)} ${cw(0.16)}`,
              padding: `${cw(0.1)} ${cw(0.2)} ${cw(0.07)}`,
              boxShadow: '0 1px 2px rgba(0,0,0,0.13)',
            }}
          >
            <div style={{ color: chatColor(r.sales), fontSize: fs(13.5), fontWeight: 700, lineHeight: 1.25 }}>{r.sales}</div>
            <div style={{ color: `#${C.ink}`, fontSize: fs(16.5), lineHeight: 1.3, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.teks}</div>
            <div style={{ color: `#${C.muted}`, fontSize: fs(9.5), textAlign: 'right', marginTop: cw(0.02) }}>{r.time}</div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ChatEl({ e, box, cls, lite }) {
  const all = useMemo(() => chatRows(e.messages), [e.messages])
  const rows = lite ? all.slice(-8) : all
  const instant = lite || (typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
  const [shown, setShown] = useState(instant ? rows.length : 0)
  const total = rows.length
  useEffect(() => {
    if (instant || shown >= total) return undefined
    const t = setTimeout(() => setShown((n) => Math.min(n + 1, total)), shown === 0 ? 500 : chatDelay(rows[shown - 1]))
    return () => clearTimeout(t)
  }, [instant, shown, total, rows])
  const visible = instant ? rows : rows.slice(0, Math.min(shown, total))
  return (
    <div
      className={cls}
      style={{
        ...box,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'flex-end',
        overflow: 'hidden',
        pointerEvents: 'none',
        WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 7%)',
        maskImage: 'linear-gradient(to bottom, transparent 0, #000 7%)',
      }}
    >
      {visible.map((r) => (
        <ChatBubble key={r.id} r={r} instant={instant} avatar={e.avatars?.[String(r.sales || '').trim().toLowerCase()]} />
      ))}
    </div>
  )
}

function renderEl(e, lite, cls, z) {
  const box = {
    position: 'absolute',
    left: pc(e.x, W),
    top: pc(e.y, H),
    width: pc(e.w, W),
    height: pc(e.h, H),
    ...(z != null ? { zIndex: z } : {}),
  }

  if (e.type === 'frame') {
    return <FrameEl key={e.id} e={e} box={box} cls={cls} lite={lite} />
  }

  if (e.type === 'chat') {
    return <ChatEl key={e.id} e={e} box={box} cls={cls} lite={lite} />
  }

  if (e.type === 'orb') {
    return <div key={e.id} className={cls} style={{ ...box, borderRadius: '50%', background: ORB_BG }} />
  }

  if (e.type === 'bar') {
    return <div key={e.id} className={cls} style={barStyle(e, box, lite)} />
  }

  if (e.type === 'photo') {
    return (
      <img
        key={e.id}
        className={cls}
        src={e.src}
        alt=""
        draggable={false}
        decoding="async"
        style={{ ...box, objectFit: 'contain', objectPosition: 'center bottom', pointerEvents: 'none', userSelect: 'none' }}
      />
    )
  }

  if (e.type === 'rect') {
    return (
      <div
        key={e.id}
        className={cls}
        style={{
          ...box,
          boxSizing: 'border-box',
          background: rgba(e.fill, e.alpha ?? 1),
          ...(e.doodle ? { backgroundImage: `url("${DOODLE}")`, backgroundSize: '9cqw 9cqw' } : {}),
          border: e.line ? `1px solid ${rgba(e.line, e.lineAlpha ?? 1)}` : undefined,
          borderRadius: e.radius ? `${(e.radius / W) * 100}cqw` : 0,
          boxShadow: e.shadow && !lite ? '0 0.8cqw 2.4cqw rgba(20, 70, 45, 0.10)' : undefined,
          backdropFilter: e.blur && !lite ? 'blur(1.1cqw)' : undefined,
          WebkitBackdropFilter: e.blur && !lite ? 'blur(1.1cqw)' : undefined,
        }}
      />
    )
  }

  const content = e.runs
    ? e.runs.map((r, k) => (
        <span key={k} style={{ color: `#${r.color}`, fontWeight: r.bold ? 700 : 400 }}>
          {r.text}
          {r.br && <br />}
        </span>
      ))
    : e.text
  return (
    <div
      key={e.id}
      className={cls}
      style={{
        ...box,
        display: 'flex',
        alignItems: e.valign === 'middle' ? 'center' : 'flex-start',
        justifyContent: JUSTIFY[e.align || 'left'],
        fontSize: `${(e.size / 960) * 100}cqw`,
        lineHeight: 1.2,
        color: `#${e.color}`,
        fontWeight: e.bold ? 700 : 400,
        overflow: 'hidden',
      }}
    >
      <div style={{ width: '100%', textAlign: e.align || 'left', whiteSpace: 'pre-wrap' }}>{content}</div>
    </div>
  )
}

// Menggambar elemen dari layout.js dengan satuan relatif terhadap lebar slide (cqw),
// jadi tampilan sama di thumbnail, kanvas, dan layar penuh.
// lite = thumbnail: tanpa blur latar, bayangan, dan animasi Morph agar daftar slide tetap ringan.
// Selain thumbnail, pindah slide memakai transisi Morph (elemen dengan id sama bergeser halus).
function SlideViewBase({ slide, deck, className, lite = false }) {
  const { bg, elements } = layoutSlide(slide, deck)
  const items = useMorph(elements, slide.key, !lite)
  // Thumbnail hanya menggambar bagian strip yang terlihat (salinan di luar slide dilewati).
  const marq = items.filter((it) => it.e.marq && (!lite || (it.e.x < W && it.e.x + it.e.w > 0)))
  const loop = marq[0]?.e.marq
  // Kartu bertanda `bob` (slide Ringkasan, jenis gelombang): satu wadah per kartu yang naik turun. Thumbnail diam.
  const bobs = new Map()
  if (!lite) for (const it of items) if (it.e.bob != null) bobs.set(it.e.bob, [...(bobs.get(it.e.bob) || []), it])
  const mqH = MQ.bottom - MQ.top
  const mqZ = marq.some((it) => it.z != null) ? Math.min(...marq.map((it) => it.z ?? 0)) : undefined
  return (
    <div
      className={cn('relative aspect-video w-full overflow-hidden', className)}
      style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: FONT }}
    >
      {!lite && <style>{MORPH_CSS}</style>}
      {items.map((it) => (it.e.marq || (!lite && it.e.bob != null) ? null : renderEl(it.e, lite, it.cls, it.z)))}
      {[...bobs].map(([g, list]) => (
        <div
          key={`bob-${g}`}
          className="sv-bob"
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            animationDelay: `-${list[0].e.bobD || 0}s`,
            zIndex: list.some((it) => it.z != null) ? Math.min(...list.map((it) => it.z ?? 0)) : undefined,
          }}
        >
          {list.map((it) => renderEl(it.e, lite, it.cls, it.z))}
        </div>
      ))}
      {marq.length > 0 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            width: '100%',
            top: pc(MQ.top, H),
            height: pc(mqH, H),
            overflow: 'hidden',
            pointerEvents: 'none',
            zIndex: mqZ,
          }}
        >
          <div style={{ position: 'absolute', left: 0, width: '100%', top: `${(-MQ.top / mqH) * 100}%`, height: `${(H / mqH) * 100}%` }}>
            <div
              className="sv-marq"
              style={{
                position: 'absolute',
                inset: 0,
                ...(lite ? {} : { '--mq': `${(-loop / W) * 100}%`, animation: `sv-marq ${loop / MARQ_IPS}s linear infinite`, willChange: 'transform' }),
              }}
            >
              {marq.map((it) => renderEl(it.e, lite, it.cls, it.z))}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export const SlideView = memo(
  SlideViewBase,
  (a, b) =>
    a.slide.key === b.slide.key &&
    a.slide.no === b.slide.no &&
    a.className === b.className &&
    a.lite === b.lite &&
    salesOf(a.deck, a.slide) === salesOf(b.deck, b.slide) &&
    // sampul memuat total semua sales; Ringkasan dan Masukan Sales memakai nama dan foto semua sales,
    // jadi ketiganya ikut berubah bila data sales mana pun berubah
    (!['cover', 'overview', 'feedback'].includes(a.slide.kind) || a.deck.sales === b.deck.sales) &&
    (a.slide.kind !== 'plan' || a.deck.rencana === b.deck.rencana) &&
    a.deck.cover === b.deck.cover &&
    a.deck.closing === b.deck.closing &&
    a.deck.range === b.deck.range &&
    a.deck.photos === b.deck.photos,
)
