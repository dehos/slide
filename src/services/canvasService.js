import { supabase } from '../lib/supabase'

// Canvasing (tabel lp_canvas): sales mencatat kontraktor yang didatangi, tampil di slide Canvasing bersama foto.
// Baca publik lewat lp_canvas_publik (dipakai useDeck). Simpan dan hapus lewat fungsi database yang memeriksa
// nama + password sales di server; sales hanya bisa mengubah atau menghapus catatannya sendiri.
// Batas panjang mengikuti fungsi database (kelebihannya dipotong di sana).
export const CANVAS_MAX = { kontraktor: 120, produk: 160, catatan: 250 }

const GAGAL = 'Canvasing belum tersimpan. Periksa koneksi lalu coba lagi.'

// item: { id?, kontraktor, produk, catatan, foto }. Tanpa id = catatan baru. foto berupa data:image/jpeg (boleh kosong).
export async function saveCanvas(name, pass, item) {
  const { data, error } = await supabase.rpc('lp_canvas_save', {
    p_name: name,
    p_pass: pass,
    p_id: item.id || null,
    p_kontraktor: item.kontraktor,
    p_produk: item.produk,
    p_catatan: item.catatan,
    p_foto: item.foto ?? '',
  })
  if (error) throw new Error(GAGAL)
  if (!data) throw new Error('Tidak bisa menyimpan: sesi sales tidak valid, akses dihentikan, atau catatan bukan milik Anda. Coba masuk lagi.')
  return data
}

export async function removeCanvas(name, pass, id) {
  const { data, error } = await supabase.rpc('lp_canvas_delete', { p_name: name, p_pass: pass, p_id: id })
  if (error || !data) throw new Error('Catatan belum terhapus.')
}
