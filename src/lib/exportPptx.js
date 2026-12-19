import { buildSlides } from './deckModel'
import { FONT, H, ORB, W, layoutSlide } from './layout'
import { BAR_PAD, BAR_SHADOW, GLOSS, barPalette, barRadii, rgbStr } from './bar3d'
import { MORPH_PPT_MS, morphName } from './morph'
import { APP_VERSION } from './version'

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

// Gambar batang (PNG transparan, 240 piksel per inci agar tajam). Bayangan ikut digambar, jadi gambar
// dibuat lebih besar dari batangnya sebesar BAR_PAD (dipakai lagi saat menempatkan gambar).
const barCache = new Map()
function barData(e) {
  const key = `${e.kind}|${e.color}|${Math.round(e.w * 1000)}|${Math.round(e.h * 1000)}`
  if (barCache.has(key)) return barCache.get(key)
  const S = 240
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
    g.lineWidth = 1.5
    g.stroke()
  } else {
    const p = barPalette(e.color)
    g.globalAlpha = e.kind === 'flat' ? 0.8 : 1
    g.save()
    g.shadowColor = `rgba(15, 40, 30, ${BAR_SHADOW.alpha})`
    g.shadowBlur = BAR_SHADOW.blurIn * S
    g.shadowOffsetY = BAR_SHADOW.offsetIn * S
    g.fillStyle = rgbStr(p.mid)
    g.fill()
    g.restore()
    const body = g.createLinearGradient(x, 0, x + w, 0)
    p.stops.forEach(([o, k]) => body.addColorStop(o, rgbStr(p[k])))
    g.fillStyle = body
    g.fill()
    const gloss = g.createLinearGradient(x, 0, x + w, 0)
    GLOSS.forEach(([o, a]) => gloss.addColorStop(o, `rgba(255, 255, 255, ${a})`))
    g.fillStyle = gloss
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

// Pemicu "putar otomatis" untuk video dengan id bentuk `id` (format yang sama dengan yang ditulis PowerPoint:
// efek media "mediacall" yang berjalan sendiri setelah transisi slide selesai, diputar dari awal).
const autoplayXml = (id) =>
  '<p:timing><p:tnLst><p:par><p:cTn id="1" dur="indefinite" restart="never" nodeType="tmRoot"><p:childTnLst>' +
  '<p:seq concurrent="1" nextAc="seek"><p:cTn id="2" dur="indefinite" nodeType="mainSeq"><p:childTnLst>' +
  '<p:par><p:cTn id="3" fill="hold"><p:stCondLst><p:cond delay="indefinite"/><p:cond evt="onBegin" delay="0"><p:tn val="2"/></p:cond></p:stCondLst><p:childTnLst>' +
  '<p:par><p:cTn id="4" fill="hold"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>' +
  '<p:par><p:cTn id="5" presetID="1" presetClass="mediacall" presetSubtype="0" fill="hold" nodeType="afterEffect"><p:stCondLst><p:cond delay="0"/></p:stCondLst><p:childTnLst>' +
  `<p:cmd type="call" cmd="playFrom(0.0)"><p:cBhvr><p:cTn id="6" dur="1" fill="hold"/><p:tgtEl><p:spTgt spid="${id}"/></p:tgtEl></p:cBhvr></p:cmd>` +
  '</p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn></p:par></p:childTnLst></p:cTn>' +
  '<p:prevCondLst><p:cond evt="onPrev" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:prevCondLst>' +
  '<p:nextCondLst><p:cond evt="onNext" delay="0"><p:tgtEl><p:sldTgt/></p:tgtEl></p:cond></p:nextCondLst></p:seq>' +
  '</p:childTnLst></p:cTn></p:par></p:tnLst></p:timing>'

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

async function addMorphTransitions(data) {
  const { default: JSZip } = await import('jszip')
  const zip = await JSZip.loadAsync(data)
  const files = Object.keys(zip.files)
    .map((name) => ({ name, m: /^ppt\/slides\/slide(\d+)\.xml$/.exec(name) }))
    .filter((f) => f.m)
    .sort((a, b) => Number(a.m[1]) - Number(b.m[1]))
  // Transisi dipasang di slide tujuan, jadi slide pertama tidak perlu.
  for (const f of files.slice(1)) {
    const xml = await zip.file(f.name).async('string')
    if (xml.includes('<p:transition') || xml.includes('p159:morph') || !xml.includes('</p:clrMapOvr>')) continue
    zip.file(f.name, xml.replace('</p:clrMapOvr>', () => `</p:clrMapOvr>${MORPH_XML}`))
  }
  // Video diputar otomatis begitu slide-nya terbuka (PptxGenJS hanya menulis video, tanpa pemicu putar).
  for (const f of files) {
    const xml = await zip.file(f.name).async('string')
    const at = xml.indexOf('<a:videoFile')
    if (at < 0 || xml.includes('<p:timing')) continue
    const id = /<p:cNvPr id="(\d+)"/.exec(xml.slice(xml.lastIndexOf('<p:pic>', at)))?.[1]
    if (!id) continue
    const ext = xml.lastIndexOf('<p:extLst>')
    const end = ext > xml.lastIndexOf('</p:clrMapOvr>') ? ext : xml.lastIndexOf('</p:sld>')
    zip.file(f.name, xml.slice(0, end) + autoplayXml(id) + xml.slice(end))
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

// Video animasi chat dan posternya (public/masukan-sales.mp4 dan .png, dibuat dengan tools/buat-video-chat.mjs).
// Bila salah satu tidak bisa diambil, slide Masukan Sales dilewati dan export tetap jalan.
async function loadChatMedia() {
  try {
    const base = import.meta.env.BASE_URL
    const [vid, img] = await Promise.all([
      fetch(`${base}masukan-sales.mp4?v=${APP_VERSION}`),
      fetch(`${base}masukan-sales.png?v=${APP_VERSION}`),
    ])
    if (!vid.ok || !img.ok) return null
    const b64 = async (res) => {
      const blob = await res.blob()
      const url = await new Promise((ok, no) => {
        const r = new FileReader()
        r.onload = () => ok(r.result)
        r.onerror = () => no(r.error)
        r.readAsDataURL(blob)
      })
      return String(url).split('base64,')[1]
    }
    const [video, poster] = await Promise.all([b64(vid), b64(img)])
    if (!video || !poster) return null
    return { video: `video/mp4;base64,${video}`, poster: `data:image/png;base64,${poster}` }
  } catch (err) {
    console.warn('Video chat untuk PPTX tidak bisa dimuat', err)
    return null
  }
}

export async function exportPptx(deck) {
  const { default: PptxGenJS } = await import('pptxgenjs')
  const pptx = new PptxGenJS()
  pptx.defineLayout({ name: 'WIDE', width: W, height: H })
  pptx.layout = 'WIDE'
  pptx.title = deck.cover?.title || 'Presentasi'

  // Semua slide ikut: Ringkasan menjadi kisi diam dan Masukan Sales menjadi video mp4 (layoutSlide dengan opts.pptx).
  // Hanya bila videonya tidak bisa dimuat, slide Masukan Sales dilewati dan nomor halaman dirapatkan.
  const all = buildSlides(deck)
  const chat = all.some((s) => s.kind === 'feedback') ? await loadChatMedia() : null
  const slides = all.filter((s) => s.kind !== 'feedback' || chat).map((s, i) => ({ ...s, no: i + 1 }))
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
        sl.addImage({ data: e.src.replace(/^data:/, ''), x: e.x, y: e.y, w: e.w, h: e.h, objectName })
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
      } else if (e.type === 'video') {
        sl.addMedia({ type: 'video', data: chat.video, cover: chat.poster, x: e.x, y: e.y, w: e.w, h: e.h, objectName })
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
          valign: e.valign === 'middle' ? 'middle' : 'top',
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
