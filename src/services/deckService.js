import { supabase, SUPABASE_KEY, SUPABASE_URL } from '../lib/supabase'
import { markSaved, mergeSales } from '../lib/merge'

// Semua akses memakai objek dan fungsi database yang sudah dipakai aplikasi Presentasi Dhouse.
// Tabel: public.lp_deck (satu baris, id 'utama'). Tidak ada perubahan skema.

export async function fetchDeckPublic() {
  const { data, error } = await supabase.rpc('lp_deck_publik')
  if (error) throw error
  if (!data) throw new Error('Deck belum ada di database.')
  return data
}

export async function fetchSalesNames() {
  const { data, error } = await supabase.rpc('lp_sales_names')
  if (error) throw error
  return data || []
}

// Mengembalikan deck bila nama + password benar, null bila salah/diblokir.
export async function loginSales(name, pass) {
  const { data, error } = await supabase.rpc('lp_sales_login', { p_name: name, p_pass: pass })
  if (error) throw error
  return data
}

// Admin login dengan USERNAME (tanpa email), lewat edge function lama `login-username`.
// Function itu mencari email di tabel app_admins, memeriksa batas percobaan, lalu mengembalikan sesi.
export async function loginAdmin(username, password) {
  const uname = String(username || '').trim().toLowerCase()
  let res
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/login-username`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ username: uname, password }),
    })
  } catch {
    throw new Error('Tidak bisa terhubung ke server login.')
  }
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.access_token) throw new Error(body.error || 'Username atau password salah.')

  const { error } = await supabase.auth.setSession({
    access_token: body.access_token,
    refresh_token: body.refresh_token,
  })
  if (error) throw error

  const { data: ok, error: e2 } = await supabase.rpc('lp_is_admin')
  if (e2 || !ok) {
    await supabase.auth.signOut()
    throw new Error('Akun ini bukan admin untuk aplikasi presentasi.')
  }
}

export async function currentAdminEmail() {
  const { data } = await supabase.auth.getSession()
  if (!data?.session) return null
  const { data: ok } = await supabase.rpc('lp_is_admin')
  return ok ? data.session.user.email : null
}

export async function logoutAdmin() {
  // Tunggu simpan yang sedang berjalan. Bila gagal, admin tetap masuk supaya perubahan tidak hilang.
  try {
    await pending
  } catch (e) {
    if (!window.confirm('Perubahan gagal disimpan. Tetap keluar dan buang perubahan?')) throw e
  }
  await supabase.auth.signOut()
}

// Sales hanya boleh menyimpan slide miliknya sendiri (ditegakkan di fungsi database).
export async function saveAsSales(name, pass, item) {
  const { data, error } = await supabase.rpc('lp_sales_save', { p_name: name, p_pass: pass, p_sales: item })
  if (error) throw error
  if (!data) throw new Error('Simpan ditolak oleh database.')
}

// Admin: ambil data terbaru, ganti hanya bagian yang diubah, lalu tulis kembali
// (supaya perubahan orang lain, foto, logo, dan field lain tidak tertimpa).
// Simpan yang datang saat simpan lain berjalan mengantre. Bila yang di depan gagal, antreannya ikut gagal.
let pending = null
let running = false
export function saveAsAdmin(change) {
  const prev = running ? pending : null
  const job = (async () => {
    await prev
    await writeAsAdmin(change)
  })()
  pending = job
  running = true
  const done = () => {
    if (pending === job) running = false
  }
  job.then(done, done)
  return job
}

async function writeAsAdmin({ sales, top, photos = {} }) {
  const { data: row, error } = await supabase.from('lp_deck').select('data').eq('id', 'utama').single()
  if (error) throw error
  const d = { ...row.data }
  d.sales = (d.sales || []).map((s) => {
    const mine = sales.find((x) => x.id === s.id)
    return mine ? mergeSales(mine, s) : s
  })
  // Sales baru (dibuat admin di aplikasi ini) ditambahkan di akhir daftar.
  for (const x of sales) if (!d.sales.some((s) => s.id === x.id)) d.sales.push(x)
  Object.assign(d, top)
  // Foto diubah per sales (null = dihapus); foto sales lain tidak tersentuh.
  if (Object.keys(photos).length) {
    d.photos = { ...(d.photos || {}) }
    for (const [id, src] of Object.entries(photos)) {
      if (src) d.photos[id] = src
      else delete d.photos[id]
    }
  }
  const { data: written, error: e2 } = await supabase
    .from('lp_deck')
    .update({ data: d, updated_at: new Date().toISOString() })
    .eq('id', 'utama')
    .select('id')
  if (e2) throw e2
  // Tanpa izin (sesi habis) database tidak memberi error, hanya tidak mengubah apa pun.
  if (!written?.length) throw new Error('Simpan ditolak oleh database.')
  markSaved(sales)
}

// Riwayat aktivitas (tabel lp_activity). Hanya admin yang boleh membaca (RLS lp_activity_select).
export async function fetchActivity(limit = 60) {
  const { data, error } = await supabase
    .from('lp_activity')
    .select('id,at,last_at,actor,action,detail')
    .order('last_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

// Nama di lp_sales_blokir selalu huruf kecil tanpa spasi tepi (CHECK nama = lower(btrim(nama))).
export const blokirKey = (name) => String(name || '').trim().toLowerCase()

// Daftar sales yang diblokir (kunci sudah dinormalisasi). Hanya admin yang boleh (RLS lp_sales_blokir_admin).
export async function fetchBlocked() {
  const { data, error } = await supabase.from('lp_sales_blokir').select('nama')
  if (error) throw error
  return (data || []).map((r) => r.nama)
}

// Blokir atau buka blokir satu sales. Sales yang diblokir tidak bisa masuk dan tidak bisa menyimpan
// (keduanya memanggil lp_sales_ok). Data dan slide mereka tidak berubah.
export async function setSalesBlocked(name, blocked) {
  const nama = blokirKey(name)
  if (!nama) throw new Error('Nama sales kosong.')
  const q = blocked
    ? supabase.from('lp_sales_blokir').upsert({ nama }, { onConflict: 'nama' })
    : supabase.from('lp_sales_blokir').delete().eq('nama', nama)
  const { error } = await q
  if (error) throw error
}

// Slide Rencana (tabel lp_rencana): tiap sales menulis pesan yang tampil seperti chat grup di satu slide.
// Baca publik lewat lp_rencana_publik; sales menulis dan menghapus pesannya sendiri lewat fungsi database
// (nama + password dicek di server, sales yang diblokir ditolak); admin menghapus pesan siapa pun lewat RLS.
export const RENCANA_MAX = 100
const RENCANA_ALASAN = {
  login: 'Sesi sales tidak valid atau akses dihentikan. Coba masuk lagi.',
  kosong: 'Tulis sesuatu dulu.',
  izin: 'Hanya admin yang bisa mengubah pesan ini. Coba masuk lagi sebagai admin.',
  tidak_ada: 'Sales bernama Toni tidak ditemukan di deck.',
  sudah: 'Anda sudah menulis rencana. Hapus pesan lama dulu bila ingin menulis ulang.',
  panjang: `Pesan terlalu panjang (maksimal ${RENCANA_MAX} huruf).`,
  sering: 'Terlalu banyak pesan dalam 1 jam. Coba lagi nanti.',
}

// null bila gagal diambil (supaya pesan yang sudah tampil tidak hilang).
export async function fetchRencana() {
  const { data, error } = await supabase.rpc('lp_rencana_publik')
  if (error || !Array.isArray(data)) return null
  return data
}

export async function sendRencana(name, pass, teks) {
  const { data, error } = await supabase.rpc('lp_rencana_add', { p_name: name, p_pass: pass, p_teks: teks })
  if (error) throw new Error('Pesan belum terkirim. Periksa koneksi lalu coba lagi.')
  if (!data?.ok) throw new Error(RENCANA_ALASAN[data?.alasan] || 'Pesan belum terkirim.')
}

export async function removeRencana(session, id) {
  if (session?.role === 'admin') {
    const { error } = await supabase.from('lp_rencana').delete().eq('id', id)
    if (error) throw new Error('Pesan belum terhapus.')
    return
  }
  const { data, error } = await supabase.rpc('lp_rencana_delete', { p_name: session?.name, p_pass: session?.pass, p_id: id })
  if (error || !data) throw new Error('Pesan belum terhapus.')
}

// Admin menulis atau mengubah pesan Toni (Toni anggota sekaligus admin). Pesan tetap di posisinya bila sudah ada.
export async function saveRencanaToni(teks) {
  const { data, error } = await supabase.rpc('lp_rencana_toni_simpan', { p_teks: teks })
  if (error) throw new Error('Pesan belum tersimpan. Periksa koneksi lalu coba lagi.')
  if (!data?.ok) throw new Error(RENCANA_ALASAN[data?.alasan] || 'Pesan belum tersimpan.')
}

// Ganti nama sales (admin): database memindahkan nama di deck, pesan Rencana, canvasing, dan status blokir sekaligus.
const RENAME_ALASAN = {
  izin: 'Sesi admin berakhir. Coba masuk lagi sebagai admin.',
  nama: 'Nama harus 1 sampai 40 huruf.',
  dipakai: 'Nama itu sudah dipakai sales atau admin lain.',
  toni: 'Nama Toni dipakai khusus untuk pesan admin, jadi tidak bisa diganti atau dipakai.',
  pesan_bentrok: 'Masih ada pesan Rencana lama atas nama itu. Hapus pesan tersebut dulu.',
  tidak_ada: 'Sales ini belum tersimpan. Tunggu sebentar lalu coba lagi.',
}
export async function renameSalesDb(id, name) {
  const { data, error } = await supabase.rpc('lp_admin_rename_sales', { p_id: id, p_name: name })
  if (error) throw new Error('Gagal mengganti nama. Periksa koneksi lalu coba lagi.')
  if (data !== 'ok') throw new Error(RENAME_ALASAN[data] || 'Gagal mengganti nama.')
}
