// Ukuran font slide yang bisa diatur admin (menu Admin > Font). Disimpan di deck.fonts = { kunci: pt }.
// Satu "bagian" (peran) = satu jenis teks. Teks yang berperan sama di beberapa slide memakai satu angka yang sama
// (mis. persen capaian di slide Sales dan Kesimpulan). Peran dikenali dari jenis slide dan id elemen hasil layout.
// Bubble chat (Rencana, Saran, Penutup) memakai angka sebagai ukuran terbesar: mengecil otomatis bila tidak muat.

export const FONT_MIN = 8
export const FONT_MAX = 60

const role = (key, label, def, kinds, re) => ({ key, label, def, kinds, re })
const chat = (key, label) => ({ key, label, def: 16, kinds: [], chat: true })
const ALL = ['cover', 'overview', 'sales', 'summary', 'canvas', 'plan', 'closing']

export const FONT_GROUPS = [
  {
    id: 'umum',
    title: 'Umum',
    roles: [
      role('judul', 'Judul slide', 30, ['overview', 'sales', 'summary', 'canvas'], /^!!title$/),
      role('sub', 'Sub judul', 12, ['overview', 'sales', 'summary', 'canvas'], /^sub$/),
      role('nomor', 'Nomor slide', 9, ALL, /^!!no$/),
    ],
  },
  {
    id: 'cover',
    title: 'Slide pembukaan',
    roles: [
      role('cover-judul', 'Judul sampul', 46, ['cover'], /^!!title$/),
      role('cover-sub', 'Sub judul sampul', 14, ['cover'], /^!!sub$/),
      role('cover-periode', 'Rentang bulan', 14, ['cover'], /^range$/),
      role('cover-kredit', 'Nama Claude, GitHub, Supabase', 10, ['cover'], /^kr-n-/),
      role('cover-audience', 'Keterangan bawah', 10, ['cover'], /^audience$/),
      role('cover-total-l', 'Label total omzet', 12, ['cover'], /^stat-l$/),
      role('cover-total-v', 'Angka total omzet', 24, ['cover'], /^stat-v$/),
      role('cover-total-t', 'Target dan keterangan capaian', 11, ['cover'], /^stat-(t|pl)$/),
      role('cover-persen', 'Persen capaian', 48, ['cover'], /^stat-p$/),
    ],
  },
  {
    id: 'overview',
    title: 'Slide Ringkasan (semua sales)',
    roles: [
      role('ov-nama', 'Nama sales', 10, ['overview'], /^ov-n-/),
      role('ov-persen', 'Persen capaian', 20, ['overview'], /^ov-p-/),
      role('ov-ket', 'Omzet dari target', 8, ['overview'], /^ov-t-/),
    ],
  },
  {
    id: 'sales',
    title: 'Slide Sales',
    roles: [
      role('brand', 'Nama brand', 13, ['sales'], /^bn-\d+$/),
      role('bulan', 'Nama bulan di grafik', 9, ['sales'], /^mo-/),
      role('persen-bar', 'Persen capaian di atas batang', 9, ['sales'], /^lb-/),
      role('omzet', 'Omzet per bulan di bawah batang', 9, ['sales'], /^om-/),
      role('target-bulan', 'Target per bulan di bawah batang', 9, ['sales'], /^ts-/),
      role('kosong', 'Teks "Belum ada omzet"', 10, ['sales'], /^empty-/),
      role('kes-judul', 'Judul kartu Kesimpulan (1-2 brand)', 15, ['sales'], /^kc-t$/),
      role('kes-isi', 'Kalimat Kesimpulan (1-2 brand)', 17, ['sales'], /^kc-[ks]-/),
    ],
  },
  {
    id: 'kesimpulan',
    title: 'Slide Kesimpulan (3 brand atau lebih)',
    roles: [
      role('k-total', 'Judul "Total semua brand"', 15, ['summary'], /^bn-\d+$/),
      role('k-head', 'Judul kolom tabel', 11, ['summary'], /^h-/),
      role('k-bulan', 'Kolom Bulan', 14, ['summary'], /^t-m-/),
      role('k-omzet', 'Kolom Omzet', 14, ['summary'], /^t-v-/),
      role('k-target', 'Kolom Target', 13, ['summary'], /^t-g-/),
      role('k-capaian', 'Kolom Capaian', 14, ['summary'], /^t-p-/),
      role('k-vs', 'Kolom Vs bulan lalu', 13, ['summary'], /^t-(c|tr)-/),
      role('k-brand', 'Kalimat ringkasan brand', 14, ['summary'], /^sb-/),
      role('k-nt', 'Keterangan omzet tanpa target', 10, ['summary'], /^nt-note$/),
    ],
  },
  {
    id: 'kartu',
    title: 'Kartu target dan catatan (Sales dan Kesimpulan)',
    roles: [
      role('kartu-persen', 'Persen capaian (lingkaran)', 28, ['sales', 'summary'], /^target-p$/),
      role('kartu-target', 'Target di bawah lingkaran', 11, ['sales', 'summary'], /^target-v$/),
      role('kartu-dari', 'Keterangan "dari target"', 9, ['sales', 'summary'], /^target-t$/),
      role('catatan-label', 'Label "Catatan"', 10, ['sales', 'summary'], /^note-chip-t$/),
      role('catatan', 'Isi catatan sales', 15, ['sales', 'summary'], /^note$/),
    ],
  },
  {
    id: 'canvas',
    title: 'Slide Canvasing',
    roles: [
      role('cv-nama', 'Nama kontraktor', 14, ['canvas'], /^cv-k-/),
      role('cv-produk', 'Produk', 11, ['canvas'], /^cv-p-/),
      role('cv-catatan', 'Catatan', 10, ['canvas'], /^cv-c-/),
      role('cv-sales', 'Sales dan tanggal', 9, ['canvas'], /^cv-d-/),
      role('cv-nofoto', 'Teks "Tanpa foto"', 11, ['canvas'], /^cv-no-/),
    ],
  },
  {
    id: 'rencana',
    title: 'Slide Rencana',
    roles: [
      role('rc-judul', 'Judul header', 17, ['plan'], /^rc-h-t$/),
      role('rc-anggota', 'Nama anggota di header', 11, ['plan'], /^rc-h-s$/),
      role('rc-ketik', 'Kolom ketik pesan', 12, ['plan'], /^rc-w-in-t$/),
      role('rc-kosong', 'Teks "Belum ada rencana"', 14, ['plan'], /^rc-empty$/),
      chat('rc-bubble', 'Isi bubble (ukuran terbesar)'),
    ],
  },
  {
    id: 'saran',
    title: 'Slide Saran',
    roles: [
      role('sa-judul', 'Judul header', 17, ['plan'], /^sa-h-t$/),
      role('sa-anggota', 'Nama anggota di header', 11, ['plan'], /^sa-h-s$/),
      role('sa-ketik', 'Kolom ketik pesan', 12, ['plan'], /^sa-w-in-t$/),
      chat('sa-bubble', 'Isi bubble (ukuran terbesar)'),
    ],
  },
  {
    id: 'penutup',
    title: 'Slide Penutup',
    roles: [
      role('pt-judul', 'Judul besar', 44, ['closing'], /^!!title$/),
      role('pt-sub', 'Teks penutup (tanpa pantun)', 14, ['closing'], /^sub$/),
      role('pt-header', 'Judul header pantun', 17, ['closing'], /^pt-h-t$/),
      role('pt-anggota', 'Nama anggota di header', 11, ['closing'], /^pt-h-s$/),
      role('pt-ketik', 'Kolom ketik pesan', 12, ['closing'], /^pt-w-in-t$/),
      chat('pt-bubble', 'Isi bubble pantun (ukuran terbesar)'),
    ],
  },
]

export const FONT_ROLES = FONT_GROUPS.flatMap((g) => g.roles)
const TEXT_ROLES = FONT_ROLES.filter((r) => !r.chat)

// Angka yang sah untuk satu kunci (8-60 pt) atau null bila kosong atau tidak sah.
export function fontSize(deck, key) {
  const n = Number(deck?.fonts?.[key])
  return Number.isFinite(n) && n >= FONT_MIN && n <= FONT_MAX ? n : null
}

// Menimpa ukuran teks hasil layout sesuai pengaturan admin. Tanpa pengaturan, layout dikembalikan apa adanya.
export function applyFonts(layout, slide, deck) {
  const f = deck?.fonts
  if (!f || !Object.keys(f).length) return layout
  let changed = false
  const elements = layout.elements.map((e) => {
    if (e.type !== 'text') return e
    const r = TEXT_ROLES.find((x) => x.kinds.includes(slide.kind) && x.re.test(e.id))
    const n = r && fontSize(deck, r.key)
    if (!n || n === e.size) return e
    changed = true
    return { ...e, size: n }
  })
  return changed ? { ...layout, elements } : layout
}
