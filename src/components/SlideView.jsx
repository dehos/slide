import { memo, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { cn } from '../lib/utils'
import { C, H, ORB, W, FONT, layoutSlide } from '../lib/layout'
import { barPalette, barRadii, rgbStr } from '../lib/bar3d'
import { MORPH_MS } from '../lib/morph'
import { chatColor, chatDelay } from '../lib/chat'
import { DOODLE } from '../lib/doodle'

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
@keyframes sv-bob{from{transform:translateY(0)}to{transform:translateY(-1.8cqw)}}
.sv-bob{animation:sv-bob 2.4s ease-in-out infinite alternate;will-change:transform}
@keyframes sv-typ{0%,60%,100%{opacity:.35;transform:translateY(0)}30%{opacity:1;transform:translateY(-0.3cqw)}}
.sv-typ i{display:inline-block;width:0.55cqw;height:0.55cqw;border-radius:50%;background:#8a8f87;margin-right:0.35cqw;animation:sv-typ 1.2s infinite ease-in-out}
.sv-typ i:nth-child(2){animation-delay:.16s}
.sv-typ i:nth-child(3){animation-delay:.32s;margin-right:0}
@keyframes sv-marq{from{transform:translateX(0)}to{transform:translateX(var(--mq))}}
@media (prefers-reduced-motion:reduce){.sv-bob{animation:none}.sv-typ i{animation:none;opacity:.6}.sv-m{transition:none}.sv-in,.sv-ru,.sv-rr{animation:none}.sv-out{display:none}.sv-marq{animation:none!important}}
`

// Strip sales di slide Ringkasan (elemen bertanda `marq`): bergerak dari kanan ke kiri terus-menerus.
// Wadah memotong strip di pita MQ (inci); strip digeser dari 0 ke -panjang putaran lalu mengulang, dan karena
// layout mengulang isi strip, putarannya mulus. Kecepatan MARQ_IPS inci per detik.
const MARQ_IPS = 1.4
const MQ = { top: 1.6, bottom: 6.75 }

// Menentukan elemen apa yang digambar saat pindah slide.
// Hasil: daftar {e, cls, z}. Urutan DOM dijaga stabil (berdasarkan urutan kemunculan id) dan tumpukan
// diatur lewat z-index, supaya elemen yang sama tidak dipindah di DOM (pemindahan membatalkan transisi CSS).
function useMorph(elements, slideKey, enabled, personKey) {
  const last = useRef(elements)
  const order = useRef([])
  const [st, setSt] = useState({ key: slideKey, person: personKey, enter: null, leaving: [] })

  let cur = st
  if (st.key !== slideKey) {
    if (enabled) {
      const now = new Set(elements.map((e) => e.id))
      const before = new Set(last.current.map((e) => e.id))
      // Pindah ke sales lain: foto, lingkaran persen, dan kartu target masuk dengan animasi lagi, walau slide
      // sebelumnya (sales lain) juga punya elemen berid sama; kalau tidak, foto hanya berganti tanpa animasi.
      const newPerson = personKey != null && st.person != null && personKey !== st.person
      const column = (id) => id === 'photo' || id === 'ring' || String(id).startsWith('target-')
      cur = {
        key: slideKey,
        person: personKey,
        enter: new Set([...now].filter((id) => !before.has(id) || (newPerson && column(id)))),
        leaving: last.current.filter((e) => !now.has(e.id)),
      }
    } else {
      cur = { key: slideKey, person: personKey, enter: null, leaving: [] }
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
  const sheen = 'linear-gradient(90deg, rgba(255, 255, 255, 0.30) 0%, rgba(255, 255, 255, 0.08) 28%, rgba(255, 255, 255, 0) 46%)'
  const body = `linear-gradient(180deg, ${rgbStr(p.top)} 0%, ${rgbStr(p.bottom)} 100%)`
  return {
    ...box,
    borderRadius: radius,
    background: `${sheen}, ${body}`,
    opacity: e.kind === 'flat' ? 0.8 : undefined,
    boxShadow: lite ? undefined : `0 0.4cqw 1cqw ${rgbStr(p.glow, 0.32)}`,
  }
}

// Slide Rencana: pesan sales tampil seperti chat grup. Pesan muncul satu per satu (jeda mengikuti panjang pesan yang
// baru tampil), bubble baru membuka tingginya perlahan sehingga pesan lama bergeser naik, dan yang terlama terpotong
// di atas. Selama pesan di atas ditahan untuk dibaca, di bagian bawah tampil gelembung "mengetik" milik sales berikutnya
// (tiga titik bergerak); gelembung ini tetap di bawah, berganti pengirim di tiap pesan, dan menciut setelah pesan terakhir.
// Pesan baru yang masuk saat slide terbuka ikut muncul dengan cara yang sama. Thumbnail dan pengguna yang
// mengurangi animasi langsung melihat semuanya. Pointer-events none: ketukan tetap sampai ke slide.

function ChatAvatar({ name, src, size, noMargin }) {
  const base = { flex: 'none', width: size, height: size, borderRadius: '50%', marginRight: noMargin ? 0 : `${(0.12 / W) * 100}cqw`, boxShadow: '0 1px 2px rgba(0,0,0,0.18)' }
  if (src) {
    return <div style={{ ...base, backgroundImage: `url(${src})`, backgroundSize: 'cover', backgroundPosition: 'center top', backgroundColor: '#fff' }} />
  }
  return (
    <div style={{ ...base, background: chatColor(name), color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: `calc(${size} * 0.46)` }}>
      {String(name || '?').trim().charAt(0).toUpperCase()}
    </div>
  )
}

function ChatBubble({ r, s, av, on: onProp, instant, calm, avatar }) {
  const on = onProp
  const cw = (v) => `${(v / W) * 100}cqw`
  const fs = (px) => `${(px / 960) * 100}cqw`
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'flex-start',
        flex: 'none',
        // Geseran per gelembung dari admin (Atur tampilan): memakai properti translate agar tidak bentrok dengan animasi.
        translate: r.dx || r.dy ? `${(((r.dx || 0) / W) * 100)}cqw ${(((r.dy || 0) / W) * 100)}cqw` : undefined,
        opacity: on ? 1 : 0,
        // Tempat gelembung sudah disediakan sejak awal (tidak melompat); calm = "kurangi animasi": hanya memudar.
        transform: on || calm || instant ? 'none' : `translateY(${cw(0.12)})`,
        transition: instant ? undefined : calm ? 'opacity 350ms ease' : 'opacity 450ms ease, transform 450ms ease',
      }}
    >
      {!r.noAvatar && <ChatAvatar name={r.sales} src={avatar} size={cw(av)} />}
      <div
        style={{
          flex: 1,
          minWidth: 0,
          background: '#fff',
          borderRadius: `${cw(0.04)} ${cw(0.16 * s)} ${cw(0.16 * s)} ${cw(0.16 * s)}`,
          padding: `${cw(0.1 * s)} ${cw(0.2 * s)} ${cw(0.07 * s)}`,
          boxShadow: '0 1px 2px rgba(0,0,0,0.13)',
        }}
      >
        {!r.noName && (
          <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: cw(0.1) }}>
            <span style={{ color: chatColor(r.sales), fontSize: fs(13 * s), fontWeight: 700, lineHeight: 1.25 }}>{r.sales}</span>
            <span style={{ color: `#${C.muted}`, fontSize: fs(9.5 * s), flex: 'none' }}>{r.time}</span>
          </div>
        )}
        <div style={{ color: `#${r.empty ? C.muted : C.ink}`, fontSize: fs(16 * s), lineHeight: 1.3, fontStyle: r.empty ? 'italic' : 'normal', whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.teks}</div>
        {r.noName && <div style={{ textAlign: 'right', color: `#${C.muted}`, fontSize: fs(9.5 * s), lineHeight: 1.2 }}>{r.time}</div>}
      </div>
    </div>
  )
}

// Gelembung mode gulir: dipasang saat gilirannya tiba (tempatnya baru ada saat itu, pesan lama bergeser naik),
// lalu memudar masuk pada frame berikutnya.
function ScrollBubble({ r, s, av, instant, calm, avatar }) {
  const [on, setOn] = useState(!!instant)
  useEffect(() => {
    if (instant) return undefined
    const a = requestAnimationFrame(() => setOn(true))
    return () => cancelAnimationFrame(a)
  }, [instant])
  return <ChatBubble r={r} s={s} av={av} on={on} instant={instant} calm={calm} avatar={avatar} />
}

// Slide Rencana: semua sales dalam satu halaman, tersusun dalam kolom; tempat tiap gelembung sudah ada sejak awal
// dan gelembungnya muncul satu per satu (urutan kolom dari atas ke bawah).
// Chat yang sudah selesai menampilkan semua gelembung (id elemen). Chat lain bisa menunggu lewat `e.after`.
const chatDone = new Set()
const chatSubs = new Set()
const chatMark = (id, on) => {
  if (on ? chatDone.has(id) : !chatDone.has(id)) return
  if (on) chatDone.add(id)
  else chatDone.delete(id)
  chatSubs.forEach((f) => f())
}
const chatSub = (f) => {
  chatSubs.add(f)
  return () => chatSubs.delete(f)
}

// Indikator "mengetik" ala WhatsApp: avatar sales yang antre (bertumpuk) + gelembung putih "Nama mengetik" dengan tiga titik melompat.
function ChatTypingRow({ e, queue, z }) {
  const t = e.typing
  const cw = (v) => `${(v / W) * 100}cqw`
  const av = 0.34
  const shownAv = queue.slice(0, 6)
  const names = queue.map((r) => r.sales)
  const label = names.length <= 2 ? names.join(' dan ') : `${names[0]} dan ${names.length - 1} lainnya`
  return (
    <div
      style={{
        position: 'absolute',
        left: pc(t.x, W),
        top: pc(t.y, H),
        width: pc(t.w, W),
        height: pc(t.h, H),
        ...(z != null ? { zIndex: z } : {}),
        display: 'flex',
        alignItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <style>{'@keyframes wa-dot{0%,60%,100%{transform:translateY(0);opacity:.45}30%{transform:translateY(-0.45cqw);opacity:1}}'}</style>
      <div style={{ display: 'flex', flex: 'none', marginRight: cw(0.1) }}>
        {shownAv.map((r, i) => (
          <div key={r.id} style={{ marginLeft: i ? cw(-0.12) : 0, border: '0.2cqw solid #fff', borderRadius: '50%', display: 'flex', zIndex: 10 - i }}>
            <ChatAvatar name={r.sales} src={e.avatars?.[String(r.sales || '').trim().toLowerCase()]} size={cw(av)} noMargin />
          </div>
        ))}
      </div>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.8cqw',
          minWidth: 0,
          boxSizing: 'border-box',
          background: '#FFFFFF',
          borderRadius: '0.5cqw 2cqw 2cqw 2cqw',
          padding: '0.5cqw 1.3cqw',
          boxShadow: '0 1px 2px rgba(0,0,0,.13)',
          fontSize: '1.3cqw',
          fontWeight: 600,
          color: '#008069',
        }}
      >
        <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{label} mengetik</span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35cqw', flex: 'none' }}>
          {[0, 1, 2].map((i) => (
            <span key={i} style={{ width: '0.65cqw', height: '0.65cqw', borderRadius: '50%', background: '#8696A0', animation: `wa-dot 1.1s ${i * 0.18}s infinite ease-in-out` }} />
          ))}
        </span>
      </div>
    </div>
  )
}

function ChatEl({ e, box, cls, lite }) {
  const items = e.items || []
  const g = e.grid
  const total = items.length
  const instant = lite
  const calm = !lite && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(instant ? total : 0)
  const waitFor = e.after
  const ready = useSyncExternalStore(chatSub, () => !waitFor || chatDone.has(waitFor), () => true)
  useEffect(() => {
    if (instant || ready) return
    setShown(0)
  }, [instant, ready])
  useEffect(() => {
    if (instant) return undefined
    chatMark(e.id, false)
    return () => chatMark(e.id, false)
  }, [instant, e.id])
  useEffect(() => {
    if (!instant && total > 0 && shown >= total) chatMark(e.id, true)
  }, [instant, shown, total, e.id])
  // Pesan bertanda `pause` (ms): setelah pesan sebelumnya, chat diam selama jeda itu (tanpa indikator mengetik), lalu pengirim
  // mengetik sebentar (menurut panjang pesan), baru pesannya tampil.
  const pauseMs = shown > 0 ? items[shown]?.pause || 0 : 0
  const typeMs = pauseMs ? Math.min(20000, Math.max(1500, 600 + 40 * String(items[shown]?.teks || '').length)) : 0
  const [typingOn, setTypingOn] = useState(false)
  useEffect(() => {
    setTypingOn(false)
    if (!pauseMs) return undefined
    const t = setTimeout(() => setTypingOn(true), pauseMs)
    return () => clearTimeout(t)
  }, [shown, pauseMs])
  useEffect(() => {
    if (instant || !ready || shown >= total) return undefined
    const wait = pauseMs ? pauseMs + typeMs : shown === 0 ? (waitFor ? 900 : 500) : e.delay || chatDelay(items[shown - 1])
    const t = setTimeout(() => setShown((n) => Math.min(n + 1, total)), wait)
    return () => clearTimeout(t)
  }, [instant, ready, shown, total, items, pauseMs, typeMs])
  const cw = (v) => `${(v / W) * 100}cqw`
  if (!g) return null
  const queue = e.typing && !instant && ready && shown < total && (!pauseMs || typingOn) ? items.slice(shown) : []
  // Mode gulir (lihat PLAN_SCROLL di canvasSlide.js): satu kolom berhuruf besar yang rata bawah. Hanya gelembung yang sudah
  // giliran yang dipasang; pesan baru muncul di bawah dan pesan lama bergeser naik lalu terpotong di tepi atas (memudar).
  // Thumbnail hanya memuat 6 pesan terakhir.
  if (g.scroll) {
    const list = instant ? items.slice(-6) : items.slice(0, shown)
    return (
      <>
      {queue.length > 0 && <ChatTypingRow e={e} queue={queue} z={box.zIndex} />}
      <div
        className={cls}
        style={{
          ...box,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'flex-end',
          gap: cw(g.rowGap),
          overflow: 'hidden',
          pointerEvents: 'none',
          WebkitMaskImage: 'linear-gradient(to bottom, transparent 0, #000 8%)',
          maskImage: 'linear-gradient(to bottom, transparent 0, #000 8%)',
        }}
      >
        {list.map((r) => (
          <ScrollBubble key={r.id} r={r} s={g.s} av={g.av} instant={instant} calm={calm} avatar={e.avatars?.[String(r.sales || '').trim().toLowerCase()]} />
        ))}
      </div>
      </>
    )
  }
  return (
    <>
    {queue.length > 0 && <ChatTypingRow e={e} queue={queue} z={box.zIndex} />}
    <div className={cls} style={{ ...box, display: 'flex', gap: cw(g.gap), overflow: 'visible', pointerEvents: 'none' }}>
      {g.cols.map((idx, c) => (
        <div key={c} style={{ width: cw(g.colW), flex: 'none', display: 'flex', flexDirection: 'column', gap: cw(g.rowGap) }}>
          {idx.map((i) => (
            <ChatBubble
              key={items[i].id}
              r={items[i]}
              s={g.ss?.[i] ?? g.s}
              av={g.avs?.[i] ?? g.av}
              on={instant || i < shown}
              instant={instant}
              calm={calm}
              avatar={e.avatars?.[String(items[i].sales || '').trim().toLowerCase()]}
            />
          ))}
        </div>
      ))}
    </div>
    </>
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
          ...(e.doodle ? { backgroundImage: `url("${DOODLE}")`, backgroundSize: '29cqw 29cqw' } : {}),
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
        alignItems: e.valign === 'middle' ? 'center' : e.valign === 'bottom' ? 'flex-end' : 'flex-start',
        justifyContent: JUSTIFY[e.align || 'left'],
        fontSize: `${(e.size / 960) * 100}cqw`,
        lineHeight: 1.2,
        color: `#${e.color}`,
        fontWeight: e.bold ? 700 : 400,
        overflow: 'hidden',
        // fade: satu baris yang memudar di ujung kanan (seperti daftar anggota di header grup WhatsApp)
        ...(e.fade ? { WebkitMaskImage: 'linear-gradient(to right, #000 80%, transparent)', maskImage: 'linear-gradient(to right, #000 80%, transparent)' } : {}),
      }}
    >
      <div style={{ width: '100%', textAlign: e.align || 'left', whiteSpace: e.fade ? 'nowrap' : 'pre-wrap' }}>{content}</div>
    </div>
  )
}

// Menggambar elemen dari layout.js dengan satuan relatif terhadap lebar slide (cqw),
// jadi tampilan sama di thumbnail, kanvas, dan layar penuh.
// lite = thumbnail: tanpa blur latar, bayangan, dan animasi Morph agar daftar slide tetap ringan.
// Selain thumbnail, pindah slide memakai transisi Morph (elemen dengan id sama bergeser halus).
function SlideViewBase({ slide, deck, className, lite = false }) {
  const { bg, elements } = layoutSlide(slide, deck)
  const items = useMorph(elements, slide.key, !lite, slide.salesId)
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
      style={{ background: `#${bg}`, containerType: 'inline-size', fontFamily: `"${FONT}", "Segoe UI", Inter, Arial, sans-serif` }}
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
    // sampul memuat total semua sales; Ringkasan dan slide Rencana memakai nama dan foto semua sales,
    // jadi ketiganya ikut berubah bila data sales mana pun berubah
    (!['cover', 'overview', 'plan'].includes(a.slide.kind) || a.deck.sales === b.deck.sales) &&
    (a.slide.kind !== 'plan' || a.deck.rencana === b.deck.rencana) &&
    // slide Canvasing ikut berubah saat sales menyimpan atau menghapus catatan canvasing
    (a.slide.kind !== 'canvas' || a.deck.canvas === b.deck.canvas) &&
    // tata letak yang diatur admin langsung di slide (Atur tampilan): hanya slide yang diubah yang digambar ulang
    a.deck.layoutOv?.[a.slide.key] === b.deck.layoutOv?.[b.slide.key] &&
    // item yang dipindah dari slide lain: tampilan tujuan bergantung pada tata letak slide asal
    a.deck.moved === b.deck.moved &&
    (!a.deck.moved?.some((m) => m.to === a.slide.key) || a.deck.layoutOv === b.deck.layoutOv) &&
    // ukuran huruf bubble chat yang diatur admin (Atur tampilan) langsung menggambar ulang slide
    a.deck.fonts === b.deck.fonts &&
    a.deck.cover === b.deck.cover &&
    a.deck.closing === b.deck.closing &&
    a.deck.range === b.deck.range &&
    a.deck.photos === b.deck.photos,
)
