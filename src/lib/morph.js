// Pengaturan transisi Morph yang dipakai bersama oleh pratinjau web (SlideView) dan export PPTX.
//
// Cara kerja Morph di PowerPoint: objek di dua slide berurutan dicocokkan lewat NAMA objek bila
// namanya diawali "!!". Karena id elemen di layout.js sudah konsisten antar slide (mis. orb-0, card-0,
// title), cukup memberi awalan "!!" pada nama objek saat export.

// Lama animasi di web (ms).
export const MORPH_MS = 700

// Lama transisi Morph yang ditulis ke file PPTX (ms).
export const MORPH_PPT_MS = 1000

// Nama objek PPTX: id elemen dengan awalan "!!" (tidak digandakan bila sudah ada).
export const morphName = (id) => (String(id).startsWith('!!') ? String(id) : `!!${id}`)
