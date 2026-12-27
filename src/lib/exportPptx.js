import { buildSlides } from './deckModel'
import { FONT, H, ORB, W, layoutSlide } from './layout'
import { BAR_PAD, barPalette, barRadii, rgbStr } from './bar3d'
import { MORPH_PPT_MS, morphName } from './morph'
import { PLAN_ANIM } from './chat'
import { DOODLE } from './doodle'

// Export memakai daftar elemen yang sama dengan renderer web (layout.js).
// Hasilnya objek asli PowerPoint (kotak dan teks), bukan screenshot:
// - kartu kaca = bentuk dengan isian transparan + bayangan (blur latar tidak ada di PowerPoint)
// - bola hijau = gambar PNG dengan gradasi yang sama dengan di web (PowerPoint library tidak punya gradasi bentuk)
// - batang halus = gambar PNG per batang (gradasi tipis, bayangan tipis) dengan resep yang sama dengan web (bar3d.js)
// - foto sales = gambar PNG asli dari database, digambar sebelum kartu target sehingga tertutup kartu transparan
// - judul dua warna = teks asli dengan beberapa warna, tetap bisa diedit
// - Morph: nama setiap objek diawali "!!" (PowerPoint mencocokkan objek bernama sama antar slide), dan
//   transisi Morph ditulis langsung ke XML tiap slide (slide ke-2 dan seterusnya) setelah file dibuat.

let orbCache = null
function orbData() {
  if (orbCache) return orbCache
  const s = 256
  const cv = document.createElement('canvas')
  cv.width = s
  cv.height = s
  const g = cv.getContext('2d')
  const grad = g.createRadialGradient(ORB.cx * s, ORB.cy * s, 0, ORB.cx * s, ORB.cy * s, ORB.r * s)
  ORB.stops.forEach(([o, c]) => grad.addColorStop(o, `#${c}`))
  g.beginPath()
  g.arc(s / 2, s / 2, s / 2, 0, Math.PI * 2)
  g.closePath()
  g.fillStyle = grad
  g.fill()
  // pptxgenjs menerima "image/png;base64,..." tanpa awalan "data:"
  orbCache = cv.toDataURL('image/png').replace(/^data:/, '')
  return orbCache
}

// Jalur persegi panjang dengan sudut atas dan bawah berbeda.
function roundedPath(g, x, y, w, h, rt, rb) {
  const k = Math.min(1, h / (rt + rb || 1))
  const a = rt * k
  const b = rb * k
  g.beginPath()
  g.moveTo(x + a, y)
  g.lineTo(x + w - a, y)
  g.arcTo(x + w, y, x + w, y + a, a)
  g.lineTo(x + w, y + h - b)
  g.arcTo(x + w, y + h, x + w - b, y + h, b)
  g.lineTo(x + b, y + h)
  g.arcTo(x, y + h, x, y + h - b, b)
  g.lineTo(x, y + a)
  g.arcTo(x, y, x + a, y, a)
  g.closePath()
}

// Gambar batang (PNG transparan, 144 piksel per inci = tajam di layar 1080p, ukuran file kecil). Bayangan ikut digambar, jadi gambar
// dibuat lebih besar dari batangnya sebesar BAR_PAD (dipakai lagi saat menempatkan gambar).
const barCache = new Map()
function barData(e) {
  const key = `${e.kind}|${e.color}|${Math.round(e.w * 1000)}|${Math.round(e.h * 1000)}`
  if (barCache.has(key)) return barCache.get(key)
  const S = 144
  const cv = document.createElement('canvas')
  cv.width = Math.ceil((e.w + 2 * BAR_PAD.x) * S)
  cv.height = Math.ceil((e.h + BAR_PAD.top + BAR_PAD.bottom) * S)
  const g = cv.getContext('2d')
  const x = BAR_PAD.x * S
  const y = BAR_PAD.top * S
  const w = e.w * S
  const h = e.h * S
  const r = barRadii(w, h)
  roundedPath(g, x, y, w, h, r.top, r.bottom)

  if (e.kind === 'track') {
    g.fillStyle = 'rgba(20, 60, 45, 0.06)'
    g.fill()
    g.save()
    g.clip()
    const gr = g.createLinearGradient(0, y, 0, y + Math.min(h, 0.05 * S))
    gr.addColorStop(0, 'rgba(0, 0, 0, 0.08)')
    gr.addColorStop(1, 'rgba(0, 0, 0, 0)')
    g.fillStyle = gr
    g.fillRect(x, y, w, h)
    g.restore()
    roundedPath(g, x, y, w, h, r.top, r.bottom)
    g.strokeStyle = 'rgba(255, 255, 255, 0.6)'
    g.lineWidth = (1.5 * S) / 240
    g.stroke()
  } else {
    // Batang modern: gradasi tegak, kilau tipis di kiri, cahaya berwarna di bawah (sama dengan web).
    const p = barPalette(e.color)
    g.globalAlpha = e.kind === 'flat' ? 0.8 : 1
    g.save()
    g.shadowColor = rgbStr(p.glow, 0.32)
    g.shadowBlur = 0.08 * S
    g.shadowOffsetY = 0.03 * S
    const body = g.createLinearGradient(0, y, 0, y + h)
    body.addColorStop(0, rgbStr(p.top))
    body.addColorStop(1, rgbStr(p.bottom))
    g.fillStyle = body
    g.fill()
    g.restore()
    const sheen = g.createLinearGradient(x, 0, x + w, 0)
    sheen.addColorStop(0, 'rgba(255, 255, 255, 0.30)')
    sheen.addColorStop(0.28, 'rgba(255, 255, 255, 0.08)')
    sheen.addColorStop(0.46, 'rgba(255, 255, 255, 0)')
    g.fillStyle = sheen
    g.fill()
    g.globalAlpha = 1
  }
  const data = cv.toDataURL('image/png').replace(/^data:/, '')
  barCache.set(key, data)
  return data
}

const transparency = (alpha) => Math.round((1 - (alpha ?? 1)) * 100)

// PptxGenJS tidak punya API transisi, jadi XML-nya disisipkan sendiri ke tiap slide.
// Format sama dengan yang ditulis PowerPoint: Morph untuk PowerPoint 2019/365, cadangan fade untuk versi lama.
const MORPH_XML =
  '<mc:AlternateContent xmlns:mc="http://schemas.openxmlformats.org/markup-compatibility/2006">' +
  '<mc:Choice xmlns:p159="http://schemas.microsoft.com/office/powerpoint/2015/09/main" Requires="p159">' +
  `<p:transition spd="slow" xmlns:p14="http://schemas.microsoft.com/office/powerpoint/2010/main" p14:dur="${MORPH_PPT_MS}">` +
  '<p159:morph option="byObject"/></p:transition></mc:Choice>' +
  '<mc:Fallback><p:transition spd="slow"><p:fade/></p:transition></mc:Fallback></mc:AlternateContent>'

// PptxGenJS menyimpan tiap pemakaian gambar sebagai berkas sendiri, jadi satu foto sales atau satu bola hijau yang
// dipakai di banyak slide tersimpan berkali-kali. Berkas yang isinya sama persis digabung: satu salinan disimpan dan
// semua slide menunjuk ke salinan itu. Tampilan tidak berubah, ukuran file turun banyak.
async function dedupeMedia(zip) {
  const media = Object.keys(zip.files).filter((n) => n.startsWith('ppt/media/') && !zip.files[n].dir)
  const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
  const keep = new Map()
  const alias = new Map()
  for (const name of media) {
    const bytes = await zip.file(name).async('uint8array')
    const key = `${name.split('.').pop()}:${bytes.length}:${hex(await crypto.subtle.digest('SHA-1', bytes))}`
    if (keep.has(key)) alias.set(name.slice('ppt/media/'.length), keep.get(key))
    else keep.set(key, name.slice('ppt/media/'.length))
  }
  if (!alias.size) return
  const rels = Object.keys(zip.files).filter((n) => /^ppt\/.*_rels\/.*\.rels$/.test(n))
  for (const r of rels) {
    const xml = await zip.file(r).async('string')
    const next = xml.replace(/(Target="[^"]*\/media\/)([^"/]+)"/g, (m, pre, file) => (alias.has(file) ? `${pre}${alias.get(file)}"` : m))
    if (next !== xml) zip.file(r, next)
  }
  for (const file of alias.keys()) zip.remove(`ppt/media/${file}`)
}


// ---- Gambar pendukung slide Rencana (digambar di canvas karena PowerPoint tak punya CSS) ----
const loadImg = (src) =>
  new Promise((ok, no) => {
    const im = new Image()
    im.onload = () => ok(im)
    im.onerror = no
    im.src = src
  })
const pngData = (cv) => cv.toDataURL('image/png').replace(/^data:/, '')
// Wallpaper doodle satu kartu (ukuran inci w x h, sudut membulat r), ubin selebar 29% lebar slide seperti di web. Latar transparan.
const doodleCache = new Map()
async function doodleCard(w, h, r) {
  const key = `${w}x${h}x${r}`
  if (doodleCache.has(key)) return doodleCache.get(key)
  const dpi = 80
  const cv = document.createElement('canvas')
  cv.width = Math.round(w * dpi)
  cv.height = Math.round(h * dpi)
  const g = cv.getContext('2d')
  const rr = r * dpi
  g.beginPath()
  g.roundRect(0, 0, cv.width, cv.height, rr)
  g.clip()
  const tile = (0.29 * W) * dpi
  const im = await loadImg(DOODLE)
  for (let y = 0; y < cv.height; y += tile) for (let x = 0; x < cv.width; x += tile) g.drawImage(im, x, y, tile, tile)
  const out = pngData(cv)
  doodleCache.set(key, out)
  return out
}
// Foto yang lebih besar dari 500 px diperkecil supaya file PPTX tidak membengkak (di slide hanya tampil sekitar 1,5-3 inci).
// Foto tanpa bagian transparan disimpan sebagai JPEG; yang ada bagian transparan tetap PNG.
const shrinkCache = new Map()
async function shrinkPhoto(src) {
  if (shrinkCache.has(src)) return shrinkCache.get(src)
  let out = src.replace(/^data:/, '')
  try {
    const im = await loadImg(src)
    const long = Math.max(im.naturalWidth, im.naturalHeight)
    if (long > 500) {
      const k = 500 / long
      const cv = document.createElement('canvas')
      cv.width = Math.max(1, Math.round(im.naturalWidth * k))
      cv.height = Math.max(1, Math.round(im.naturalHeight * k))
      const g = cv.getContext('2d', { willReadFrequently: true })
      g.drawImage(im, 0, 0, cv.width, cv.height)
      const px = g.getImageData(0, 0, cv.width, cv.height).data
      let alpha = false
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { alpha = true; break }
      out = (alpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.85)).replace(/^data:/, '')
    }
  } catch {
    // gagal diperkecil: pakai gambar asli
  }
  shrinkCache.set(src, out)
  return out
}
// Foto sales dipotong persegi (isi penuh, fokus ke atas) supaya bisa dibulatkan di PowerPoint.
const squareCache = new Map()
async function squarePhoto(src) {
  if (squareCache.has(src)) return squareCache.get(src)
  const im = await loadImg(src)
  const n = Math.min(im.naturalWidth, im.naturalHeight) || 1
  const cv = document.createElement('canvas')
  cv.width = cv.height = 200
  cv.getContext('2d').drawImage(im, (im.naturalWidth - n) / 2, 0, n, n, 0, 0, 200, 200)
  const out = pngData(cv)
  squareCache.set(src, out)
  return out
}

// Animasi slide Rencana di PowerPoint, sama urutannya dengan web: gelembung Rencana muncul satu per satu (1 detik),
// indikator "mengetik" tampil sampai gelembung terakhir, lalu panel Masukan dan saran mulai dan berjalan dengan cara yang sama.
// Objek dikenali dari nama: !!rc-{a,ai,b,n,t,h}{i} (gelembung ke-i), !!rc-ty-* (indikator); awalan sa- untuk panel saran.
function planTimingXml(xml) {
  const ids = {}
  const re = /<p:cNvPr id="(\d+)" name="!!(rc|sa|pt)-(?:(ty)-[a-z]\d*|[a-z]+(\d+))"/g
  let m
  while ((m = re.exec(xml))) {
    const g = (ids[m[2]] = ids[m[2]] || { steps: {}, typing: [] })
    if (m[3]) g.typing.push(m[1])
    else (g.steps[Number(m[4])] = g.steps[Number(m[4])] || []).push(m[1])
  }
  if (!ids.rc && !ids.sa && !ids.pt) return xml
  const A = PLAN_ANIM
  const effects = [] // { at, spid, kind }
  let t = 0
  const run = (key, ms, first, lastExtra = 0) => {
    const g = ids[key]
    if (!g) return
    const n = Object.keys(g.steps).length
    g.typing.forEach((spid) => effects.push({ at: t, spid, kind: 'in' }))
    for (let i = 0; i < n; i++) {
      t += (i === 0 ? first : ms) + (i === n - 1 && n > 1 ? lastExtra : 0)
      ;(g.steps[i] || []).forEach((spid) => effects.push({ at: t, spid, kind: 'in' }))
    }
    t += A.fade
    g.typing.forEach((spid) => effects.push({ at: t, spid, kind: 'out' }))
  }
  run('rc', A.rencana, A.first)
  if (ids.rc) t += A.gap
  run('sa', A.saran, A.gap)
  // Penutup (kartu pantun): bubble ke-5 (Yoga) muncul setelah chat diam, sama dengan web.
  run('pt', A.rencana, A.first, A.pantunJeda)
  let id = 3
  const byTime = new Map()
  effects.forEach((e) => byTime.set(e.at, [...(byTime.get(e.at) || []), e]))
  const pars = [...byTime.entries()]
    .sort((x, y) => x[0] - y[0])
    .map(([at, list]) => {
      const inner = list
        .map((e, k) => {
          const vis = e.kind === 'in' ? 'visible' : 'hidden'
          const tr = e.kind === 'in' ? 'in' : 'out'
          return `<p:par><p:cTn id="${++id}" presetID="10" presetClass="${e.kind === 'in' ? 'entr' : 'exit'}" presetSubtype="0" fill="hold" grpId="0" nodeType="${k === 0 ? 'afterEffect' : 'withEffect'}"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>${
            e.kind === 'in' ? `<p:set><p:cBhvr><p:cTn id="${++id}" dur="1" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${e.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="${vis}"/></p:to></p:set>` : ''
          }<p:animEffect transition="${tr}" filter="fade"><p:cBhvr><p:cTn id="${++id}" dur="${A.fade}"/><p:tgtEl><p:spTgt spid="${e.spid}"/></p:tgtEl></p:cBhvr></p:animEffect>${
            e.kind === 'out' ? `<p:set><p:cBhvr><p:cTn id="${++id}" dur="1" fill="hold"><p:stCondLst><p:cond delay="${A.fade - 1}"/></p:stCondLst></p:cTn><p:tgtEl><p:spTgt spid="${e.spid}"/></p:tgtEl><p:attrNameLst><p:attrName>style.visibility</p:attrName></p:attrNameLst></p:cBhvr><p:to><p:strVal val="hidden"/></p:to></p:set>` : ''
          }</p:childTnLst></p:cTn></p:par>`
        })
        .join('')
      return `<p:par><p:cTn id="${++id}" fill="hold"><p:stCondLst><p:cond delay="${at}"/></p:stCondLst><p:childTnLst>${inner}</p:childTnLst></p:cTn></p:par>`
    })
    .join('')
  const spids = [...new Set(effects.map((e) => e.spid))]
  const bld = spids.map((spid) => `<p:bldP spid="${spid}" grpId="0" animBg="1"/>`).join('')
  const timing = `<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst><p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst><p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>${pars}</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn><p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst><p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq></p:childTnLst></p:cTn></p:par></p:tnLst><p:bldLst>${bld}</p:bldLst></p:timing>`
  return xml.includes('<p:timing') ? xml : xml.replace('</p:sld>', () => `${timing}</p:sld>`)
}

async function addMorphTransitions(data) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(data)
  const files = Object.keys(zip.files)
    .map((name) => ({ name, m: /^ppt\/slides\/slide(\d+)\.xml$/.exec(name) }))
    .filter((f) => f.m)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
  for (const f of files) {
    const xml = await zip.file(f.name).async('string')
    const next = planTimingXml(xml)
    if (next !== xml) zip.file(f.name, next)
  }
  // Transisi dipasang di slide tujuan, jadi slide pertama tidak perlu.
  for (const f of files.slice(1)) {
    const xml = await zip.file(f.name).async('string')
    if (xml.includes('<p:transition') || xml.includes('p159:morph') || !xml.includes('</p:clrMapOvr>')) continue
    zip.file(f.name, xml.replace('</p:clrMapOvr>', () => `</p:clrMapOvr>${MORPH_XML}`))
  }
  await dedupeMedia(zip)
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' })
}

function saveFile(data, fileName) {
  const blob = new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fileName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 5000)
}

export async function exportPptx(deck) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'WIDE', width: W, height: H })
  pptx.layout = 'WIDE'
  pptx.title = deck.cover?.title || 'Presentasi'

  // Semua slide ikut export; Ringkasan menjadi kisi diam (layoutSlide dengan opts.pptx).
  const slides = buildSlides(deck)
  for (const slide of slides) {
    const { bg, elements } = layoutSlide(slide, deck, { pptx: true })
    const sl = pptx.addSlide()
    sl.background = { color: bg }
    const notes = []
    for (const e of elements) {
      const objectName = morphName(e.id)
      if (e.type === 'orb') {
        sl.addImage({ data: orbData(), x: e.x, y: e.y, w: e.w, h: e.h, objectName })
      } else if (e.type === 'bar') {
        sl.addImage({
          data: barData(e),
          x: e.x - BAR_PAD.x,
          y: e.y - BAR_PAD.top,
          w: e.w + 2 * BAR_PAD.x,
          h: e.h + BAR_PAD.top + BAR_PAD.bottom,
          objectName,
        })
      } else if (e.type === 'photo') {
        if (e.square) sl.addImage({ data: await squarePhoto(e.src), x: e.x, y: e.y, w: e.w, h: e.h, rounding: true, objectName })
        else sl.addImage({ data: await shrinkPhoto(e.src), x: e.x, y: e.y, w: e.w, h: e.h, objectName })
      } else if (e.type === 'rect') {
        const circle = e.radius && Math.abs(e.w - e.h) < 0.001 && e.radius >= e.w / 2 - 0.001
        const shape = circle ? pptx.ShapeType.ellipse : e.radius ? pptx.ShapeType.roundRect : pptx.ShapeType.rect
        sl.addShape(shape, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fill: { color: e.fill, transparency: transparency(e.alpha) },
          line: e.line
            ? { color: e.line, width: 0.75, transparency: transparency(e.lineAlpha) }
            : { type: 'none' },
          ...(e.radius && !circle ? { rectRadius: e.radius } : {}),
          ...(e.shadow
            ? { shadow: { type: 'outer', color: '144630', opacity: 0.14, blur: 14, offset: 4, angle: 90 } }
            : {}),
          objectName,
        })
        if (e.doodle) sl.addImage({ data: await doodleCard(e.w, e.h, e.radius || 0), x: e.x, y: e.y, w: e.w, h: e.h, objectName: `${objectName}-dd` })
      } else if (e.text) {
        const content = e.runs
          ? e.runs.map((r) => ({
              text: r.text,
              options: { color: r.color, bold: !!r.bold, breakLine: !!r.br },
            }))
          : e.text
        sl.addText(content, {
          x: e.x,
          y: e.y,
          w: e.w,
          h: e.h,
          fontFace: FONT,
          fontSize: e.size,
          color: e.color,
          bold: !!e.bold,
          align: e.align || 'left',
          valign: e.valign === 'middle' ? 'middle' : e.valign === 'bottom' ? 'bottom' : 'top',
          margin: 0,
          fit: 'none',
          objectName,
        })
        notes.push(e.text)
      }
    }
    sl.addNotes(notes.join('\n'))
  }

  const stamp = new Date().toISOString().slice(0, 10)
  const fileName = `presentasi-${stamp}.pptx`
  const raw = await pptx.write({ outputType: 'arraybuffer' })
  let out = raw
  try {
    out = await addMorphTransitions(raw)
  } catch (err) {
    // Bila penyisipan gagal, file tetap diunduh tanpa transisi (nama objek "!!" tetap ada,
    // jadi Morph bisa dipasang manual lewat Transitions → Morph di PowerPoint).
    console.warn('Transisi Morph tidak bisa disisipkan ke PPTX', err)
  }
  saveFile(out, fileName)
}
