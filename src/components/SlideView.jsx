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
@keyframes sv-typ{0%,60%,100%{opacity:.35;transform:translateY(0)}30%{opacity:1;transform:translateY(-0.3cqw)}}
.sv-typ i{display:inline-block;width:0.55cqw;height:0.55cqw;border-radius:50%;background:#8a8f87;margin-right:0.35cqw;animation:sv-typ 1.2s infinite ease-in-out}
.sv-typ i:nth-child(2){animation-delay:.16s}
.sv-typ i:nth-child(3){animation-delay:.32s;margin-right:0}
@keyframes sv-marq{from{transform:translateX(0)}to{transform:translateX(var(--mq))}}
@media (prefers-reduced-motion:reduce){.sv-bob{animation:none}.sv-pt{animation:none}.sv-typ i{animation:none;opacity:.6}.sv-m{transition:none}.sv-in,.sv-ru,.sv-rr{animation:none}.sv-out{display:none}.sv-marq{animation:none!important}}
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
// di atas. Selama pesan di atas ditahan untuk dibaca, di bagian bawah tampil gelembung "mengetik" milik sales berikutnya
// (tiga titik bergerak); gelembung ini tetap di bawah, berganti pengirim di tiap pesan, dan menciut setelah pesan terakhir.
// Pesan baru yang masuk saat slide terbuka ikut muncul dengan cara yang sama. Thumbnail dan pengguna yang
// mengurangi animasi langsung melihat semuanya. Pointer-events none: ketukan tetap sampai ke slide.
const DOODLE = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='640' viewBox='0 0 640 640' fill='none' stroke='%238a7350' stroke-opacity='.26' stroke-width='1.9' stroke-linecap='round' stroke-linejoin='round'%3E%3Cg transform='translate%28355 572%29 rotate%2822%29 scale%281.08%29'%3E%3Ccircle r='9'/%3E%3Cpath d='M-4-2v1M4-2v1M-5 3c3 4 7 4 10 0'/%3E%3C/g%3E%3Cg transform='translate%2849 605%29 rotate%2811%29 scale%281.50%29'%3E%3Cpath d='M-7 5c2-2 2-5 2-8a5 5 0 0110 0c0 3 0 6 2 8zM-2 8a2 2 0 004 0'/%3E%3C/g%3E%3Cg transform='translate%28117 33%29 rotate%28-31%29 scale%281.30%29'%3E%3Cpath d='M-10-5h4l2-3h8l2 3h4v13h-20z'/%3E%3Ccircle cy='1' r='4'/%3E%3C/g%3E%3Cg transform='translate%28166 40%29 rotate%28-4%29 scale%281.13%29'%3E%3Ccircle r='2.2'/%3E%3Ccircle cy='-6' r='3.6'/%3E%3Ccircle cx='5.7' cy='-1.9' r='3.6'/%3E%3Ccircle cx='3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-5.7' cy='-1.9' r='3.6'/%3E%3C/g%3E%3Cg transform='translate%28331 403%29 rotate%2811%29 scale%281.37%29'%3E%3Cpath d='M0 8C-12-1-8-11-3-9 -1-8 0-6 0-5 0-6 1-8 3-9 8-11 12-1 0 8z'/%3E%3C/g%3E%3Cg transform='translate%28188 615%29 rotate%2824%29 scale%281.42%29'%3E%3Cpath d='M-8 8C-9-2-2-9 9-9 9 2 2 9-8 8zM-8 8L2-2'/%3E%3C/g%3E%3Cg transform='translate%28211 160%29 rotate%28-30%29 scale%281.24%29'%3E%3Crect x='-6' y='-10' width='12' height='20' rx='2.5'/%3E%3Cpath d='M-2 7h4'/%3E%3C/g%3E%3Cg transform='translate%28261 525%29 rotate%2832%29 scale%281.30%29'%3E%3Cpath d='M0 3C-9-1-7-11 0-11S9-1 0 3zM0 3l-2 3h4zM0 6c-2 3 2 5 0 8'/%3E%3C/g%3E%3Cg transform='translate%2826 149%29 rotate%28-2%29 scale%281.54%29'%3E%3Cpath d='M-10 0l20-8-7 16-4-6zM-1 2l11-10'/%3E%3C/g%3E%3Cg transform='translate%28260 69%29 rotate%2819%29 scale%281.48%29'%3E%3Cpath d='M0-9l2.6 5.6 6 .7-4.4 4.1 1.2 6L0 4.4-5.4 7.4l1.2-6-4.4-4.1 6-.7z'/%3E%3C/g%3E%3Cg transform='translate%2874 220%29 rotate%2818%29 scale%281.33%29'%3E%3Cpath d='M-9-7h18a3 3 0 013 3v7a3 3 0 01-3 3H-1l-6 5v-5h-2a3 3 0 01-3-3v-7a3 3 0 013-3z'/%3E%3Cpath d='M-5-2h10M-5 2h6'/%3E%3C/g%3E%3Cg transform='translate%28169 82%29 rotate%2821%29 scale%280.97%29'%3E%3Cpath d='M-8-4h14v8a5 5 0 01-5 5h-4a5 5 0 01-5-5zM6-2h3a3 3 0 010 6H6M-4-9c-1 2 1 3 0 5M1-9c-1 2 1 3 0 5'/%3E%3C/g%3E%3Cg transform='translate%28355 289%29 rotate%2816%29 scale%281.03%29'%3E%3Crect x='-9' y='-3' width='18' height='12'/%3E%3Cpath d='M-10-3h20v-4h-20zM0-7v16M0-7c-3-5-8-4-6 0M0-7c3-5 8-4 6 0'/%3E%3C/g%3E%3Cg transform='translate%28406 91%29 rotate%28-20%29 scale%281.09%29'%3E%3Cpath d='M-5-8c0 5 1 8 5 9 4-1 5-4 5-9l-3 3-2-4-2 4zM0 1v10M0 8c-3 0-5-2-5-4M0 8c3 0 5-2 5-4'/%3E%3C/g%3E%3Cg transform='translate%28600 501%29 rotate%2827%29 scale%281.10%29'%3E%3Cpath d='M-3 8V-7l10-2V5'/%3E%3Ccircle cx='-6' cy='8' r='3'/%3E%3Ccircle cx='4' cy='6' r='3'/%3E%3C/g%3E%3Cg transform='translate%28176 482%29 rotate%28-26%29 scale%281.19%29'%3E%3Cpath d='M-3 8V-7l10-2V5'/%3E%3Ccircle cx='-6' cy='8' r='3'/%3E%3Ccircle cx='4' cy='6' r='3'/%3E%3C/g%3E%3Cg transform='translate%28517 104%29 rotate%289%29 scale%281.24%29'%3E%3Cpath d='M-7 5c2-2 2-5 2-8a5 5 0 0110 0c0 3 0 6 2 8zM-2 8a2 2 0 004 0'/%3E%3C/g%3E%3Cg transform='translate%28158 386%29 rotate%28-24%29 scale%281.26%29'%3E%3Cpath d='M0-9l2.6 5.6 6 .7-4.4 4.1 1.2 6L0 4.4-5.4 7.4l1.2-6-4.4-4.1 6-.7z'/%3E%3C/g%3E%3Cg transform='translate%28310 70%29 rotate%28-27%29 scale%281.05%29'%3E%3Ccircle r='2.2'/%3E%3Ccircle cy='-6' r='3.6'/%3E%3Ccircle cx='5.7' cy='-1.9' r='3.6'/%3E%3Ccircle cx='3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-5.7' cy='-1.9' r='3.6'/%3E%3C/g%3E%3Cg transform='translate%28100 308%29 rotate%288%29 scale%281.49%29'%3E%3Crect x='-9' y='-3' width='18' height='12'/%3E%3Cpath d='M-10-3h20v-4h-20zM0-7v16M0-7c-3-5-8-4-6 0M0-7c3-5 8-4 6 0'/%3E%3C/g%3E%3Cg transform='translate%28148 568%29 rotate%28-30%29 scale%281.18%29'%3E%3Cpath d='M-5-8c0 5 1 8 5 9 4-1 5-4 5-9l-3 3-2-4-2 4zM0 1v10M0 8c-3 0-5-2-5-4M0 8c3 0 5-2 5-4'/%3E%3C/g%3E%3Cg transform='translate%28459 333%29 rotate%286%29 scale%281.35%29'%3E%3Cpath d='M-10 0l20-8-7 16-4-6zM-1 2l11-10'/%3E%3C/g%3E%3Cg transform='translate%28305 236%29 rotate%28-33%29 scale%281.32%29'%3E%3Cpath d='M-9-7h18a3 3 0 013 3v7a3 3 0 01-3 3H-1l-6 5v-5h-2a3 3 0 01-3-3v-7a3 3 0 013-3z'/%3E%3Cpath d='M-5-2h10M-5 2h6'/%3E%3C/g%3E%3Cg transform='translate%2868 64%29 rotate%28-25%29 scale%281.21%29'%3E%3Cpath d='M-8-4h14v8a5 5 0 01-5 5h-4a5 5 0 01-5-5zM6-2h3a3 3 0 010 6H6M-4-9c-1 2 1 3 0 5M1-9c-1 2 1 3 0 5'/%3E%3C/g%3E%3Cg transform='translate%28581 462%29 rotate%2832%29 scale%280.97%29'%3E%3Ccircle r='9'/%3E%3Cpath d='M-4-2v1M4-2v1M-5 3c3 4 7 4 10 0'/%3E%3C/g%3E%3Cg transform='translate%28533 585%29 rotate%28-0%29 scale%280.94%29'%3E%3Cpath d='M0 8C-12-1-8-11-3-9 -1-8 0-6 0-5 0-6 1-8 3-9 8-11 12-1 0 8z'/%3E%3C/g%3E%3Cg transform='translate%28417 248%29 rotate%28-30%29 scale%280.92%29'%3E%3Cpath d='M-10-5h4l2-3h8l2 3h4v13h-20z'/%3E%3Ccircle cy='1' r='4'/%3E%3C/g%3E%3Cg transform='translate%2890 175%29 rotate%28-12%29 scale%281.08%29'%3E%3Cpath d='M-8 8C-9-2-2-9 9-9 9 2 2 9-8 8zM-8 8L2-2'/%3E%3C/g%3E%3Cg transform='translate%28344 331%29 rotate%28-13%29 scale%281.24%29'%3E%3Cpath d='M0 3C-9-1-7-11 0-11S9-1 0 3zM0 3l-2 3h4zM0 6c-2 3 2 5 0 8'/%3E%3C/g%3E%3Cg transform='translate%28487 416%29 rotate%2828%29 scale%281.11%29'%3E%3Crect x='-6' y='-10' width='12' height='20' rx='2.5'/%3E%3Cpath d='M-2 7h4'/%3E%3C/g%3E%3Cg transform='translate%28108 386%29 rotate%28-8%29 scale%281.34%29'%3E%3Ccircle r='2.2'/%3E%3Ccircle cy='-6' r='3.6'/%3E%3Ccircle cx='5.7' cy='-1.9' r='3.6'/%3E%3Ccircle cx='3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-3.5' cy='4.9' r='3.6'/%3E%3Ccircle cx='-5.7' cy='-1.9' r='3.6'/%3E%3C/g%3E%3Cg transform='translate%28211 105%29 rotate%2824%29 scale%281.28%29'%3E%3Cpath d='M-7 5c2-2 2-5 2-8a5 5 0 0110 0c0 3 0 6 2 8zM-2 8a2 2 0 004 0'/%3E%3C/g%3E%3Cg transform='translate%28445 585%29 rotate%28-23%29 scale%281.28%29'%3E%3Cpath d='M-8 8C-9-2-2-9 9-9 9 2 2 9-8 8zM-8 8L2-2'/%3E%3C/g%3E%3Cg transform='translate%28395 316%29 rotate%2824%29 scale%281.15%29'%3E%3Cpath d='M0 8C-12-1-8-11-3-9 -1-8 0-6 0-5 0-6 1-8 3-9 8-11 12-1 0 8z'/%3E%3C/g%3E%3Cg transform='translate%28543 46%29 rotate%285%29 scale%281.15%29'%3E%3Cpath d='M-10-5h4l2-3h8l2 3h4v13h-20z'/%3E%3Ccircle cy='1' r='4'/%3E%3C/g%3E%3Cg transform='translate%28493 34%29 rotate%28-3%29 scale%281.05%29'%3E%3Cpath d='M-5-8c0 5 1 8 5 9 4-1 5-4 5-9l-3 3-2-4-2 4zM0 1v10M0 8c-3 0-5-2-5-4M0 8c3 0 5-2 5-4'/%3E%3C/g%3E%3Cg transform='translate%28517 163%29 rotate%28-32%29 scale%280.96%29'%3E%3Cpath d='M0 3C-9-1-7-11 0-11S9-1 0 3zM0 3l-2 3h4zM0 6c-2 3 2 5 0 8'/%3E%3C/g%3E%3Cg transform='translate%2828 303%29 rotate%28-22%29 scale%281.21%29'%3E%3Cpath d='M-9-7h18a3 3 0 013 3v7a3 3 0 01-3 3H-1l-6 5v-5h-2a3 3 0 01-3-3v-7a3 3 0 013-3z'/%3E%3Cpath d='M-5-2h10M-5 2h6'/%3E%3C/g%3E%3Cg transform='translate%28228 437%29 rotate%288%29 scale%281.18%29'%3E%3Cpath d='M-8-4h14v8a5 5 0 01-5 5h-4a5 5 0 01-5-5zM6-2h3a3 3 0 010 6H6M-4-9c-1 2 1 3 0 5M1-9c-1 2 1 3 0 5'/%3E%3C/g%3E%3Cg transform='translate%28563 247%29 rotate%2827%29 scale%281.32%29'%3E%3Cpath d='M-3 8V-7l10-2V5'/%3E%3Ccircle cx='-6' cy='8' r='3'/%3E%3Ccircle cx='4' cy='6' r='3'/%3E%3C/g%3E%3Cg transform='translate%28582 299%29 rotate%28-21%29 scale%281.42%29'%3E%3Ccircle r='9'/%3E%3Cpath d='M-4-2v1M4-2v1M-5 3c3 4 7 4 10 0'/%3E%3C/g%3E%3Cg transform='translate%28214 562%29 rotate%28-11%29 scale%281.50%29'%3E%3Crect x='-6' y='-10' width='12' height='20' rx='2.5'/%3E%3Cpath d='M-2 7h4'/%3E%3C/g%3E%3Cg transform='translate%28285 350%29 rotate%28-1%29 scale%281.19%29'%3E%3Cpath d='M-10 0l20-8-7 16-4-6zM-1 2l11-10'/%3E%3C/g%3E%3Cg transform='translate%28127 223%29 rotate%28-25%29 scale%281.47%29'%3E%3Cpath d='M0-9l2.6 5.6 6 .7-4.4 4.1 1.2 6L0 4.4-5.4 7.4l1.2-6-4.4-4.1 6-.7z'/%3E%3C/g%3E%3Cg transform='translate%28330 453%29 rotate%2813%29 scale%281.24%29'%3E%3Crect x='-9' y='-3' width='18' height='12'/%3E%3Cpath d='M-10-3h20v-4h-20zM0-7v16M0-7c-3-5-8-4-6 0M0-7c3-5 8-4 6 0'/%3E%3C/g%3E%3Cg transform='translate%28154 336%29 rotate%28-21%29 scale%281.13%29'%3E%3Cpath d='M-10-5h4l2-3h8l2 3h4v13h-20z'/%3E%3Ccircle cy='1' r='4'/%3E%3C/g%3E%3Cg transform='translate%28386 25%29 rotate%2833%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28580 347%29 rotate%2831%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%2866 112%29 rotate%2826%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28260 162%29 rotate%288%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28592 582%29 rotate%286%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28585 89%29 rotate%282%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28129 150%29 rotate%2820%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28460 161%29 rotate%286%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28540 397%29 rotate%2844%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28242 266%29 rotate%2834%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28470 514%29 rotate%2820%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28129 494%29 rotate%286%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%2869 527%29 rotate%2834%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28612 80%29 rotate%2832%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28631 528%29 rotate%2830%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%2874 31%29 rotate%289%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28126 80%29 rotate%2810%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28626 586%29 rotate%2837%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28296 485%29 rotate%2825%29 scale%28.7%29'%3E%3Ccircle r='1.6'/%3E%3C/g%3E%3Cg transform='translate%28276 383%29 rotate%2840%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28445 535%29 rotate%2826%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28261 130%29 rotate%286%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28328 18%29 rotate%2845%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3Cg transform='translate%28594 363%29 rotate%2832%29 scale%28.7%29'%3E%3Cpath d='M0-5v10M-5 0h10'/%3E%3C/g%3E%3C/svg%3E"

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

function ChatBubble({ r, instant, calm, avatar }) {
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
        // calm = pengaturan "kurangi animasi": tetap muncul satu per satu, hanya memudar tanpa gerak membesar.
        gridTemplateRows: calm || open ? '1fr' : '0fr',
        opacity: open ? 1 : 0,
        transition: instant ? undefined : calm ? 'opacity 350ms ease' : 'grid-template-rows 520ms cubic-bezier(.4,0,.2,1), opacity 520ms ease',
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

// Gelembung "sedang mengetik" milik sales berikutnya. Wadah tetap terpasang di bawah chat: terbuka saat ada pesan
// yang sedang ditunggu (active) dan menciut setelah pesan terakhir. Isinya (nama dan foto) berganti mengikuti
// pengirim berikutnya, dan tetap memakai pengirim terakhir selama menciut supaya tidak berkedip kosong.
function ChatTyping({ row, active, calm, avatar }) {
  const last = useRef(row)
  if (row) last.current = row
  const r = last.current
  if (!r) return null
  const cw = (v) => `${(v / W) * 100}cqw`
  const fs = (px) => `${(px / 960) * 100}cqw`
  return (
    <div
      style={{
        display: 'grid',
        gridTemplateRows: active ? '1fr' : '0fr',
        opacity: active ? 1 : 0,
        transition: calm ? 'opacity 350ms ease' : 'grid-template-rows 520ms cubic-bezier(.4,0,.2,1), opacity 520ms ease',
        flex: 'none',
      }}
    >
      <div style={{ overflow: 'hidden', minHeight: 0 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', paddingBottom: cw(0.14) }}>
          <ChatAvatar name={r.sales} src={avatar} size={cw(0.46)} />
          <div
            style={{
              minWidth: cw(1.7),
              background: '#fff',
              borderRadius: `${cw(0.04)} ${cw(0.16)} ${cw(0.16)} ${cw(0.16)}`,
              padding: `${cw(0.1)} ${cw(0.2)} ${cw(0.1)}`,
              boxShadow: '0 1px 2px rgba(0,0,0,0.13)',
            }}
          >
            <div style={{ color: chatColor(r.sales), fontSize: fs(13.5), fontWeight: 700, lineHeight: 1.25 }}>{r.sales}</div>
            <div className="sv-typ" style={{ display: 'flex', alignItems: 'center', height: fs(16.5), marginTop: cw(0.04) }}>
              <i />
              <i />
              <i />
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

function ChatEl({ e, box, cls, lite }) {
  const all = useMemo(() => chatRows(e.messages), [e.messages])
  const rows = lite ? all.slice(-8) : all
  const instant = lite
  const calm = !lite && typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [shown, setShown] = useState(instant ? rows.length : 0)
  const total = rows.length
  useEffect(() => {
    if (instant || shown >= total) return undefined
    const t = setTimeout(() => setShown((n) => Math.min(n + 1, total)), shown === 0 ? 500 : chatDelay(rows[shown - 1]))
    return () => clearTimeout(t)
  }, [instant, shown, total, rows])
  const visible = instant ? rows : rows.slice(0, Math.min(shown, total))
  // Sales berikutnya mengetik selama pesan di atasnya masih ditahan untuk dibaca (setelah pesan pertama tampil).
  const typingRow = !instant && shown > 0 && shown < total ? rows[shown] : null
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
        <ChatBubble key={r.id} r={r} instant={instant} calm={calm} avatar={e.avatars?.[String(r.sales || '').trim().toLowerCase()]} />
      ))}
      {!instant && (
        <ChatTyping row={typingRow} active={!!typingRow} calm={calm} avatar={typingRow ? e.avatars?.[String(typingRow.sales || '').trim().toLowerCase()] : undefined} />
      )}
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
