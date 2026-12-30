import { supabase } from '../lib/supabase'
import { cacheGet, cachePut } from '../lib/assetCache'
import { fetchDeckPublic } from './deckService'
import { rememberBase } from '../lib/merge'

// Pemuatan dua tahap supaya slide tampil cepat di HP.
// Tahap 1: deck tanpa foto dan logo (sekitar 20 KB, bukan beberapa MB). Fungsi database lp_deck_publik_ringan.
// Tahap 2: foto dan logo (bagian berat) dimuat di belakang layar lewat lp_deck_aset, lalu disimpan di IndexedDB
// dengan kunci assetsHash, jadi kunjungan berikutnya tidak mengunduhnya lagi selama foto tidak berubah.
// Kedua fungsi hanya membaca dan memberi data yang sama dengan lp_deck_publik, hanya dipecah dua.

export async function fetchDeckLight() {
  const { data, error } = await supabase.rpc('lp_deck_publik_ringan')
  // Cadangan: bila fungsi ringan belum ada di database, pakai deck lengkap seperti sebelumnya.
  const deck = !error && data ? { photos: {}, logos: {}, logosMono: {}, ...data } : await fetchDeckPublic()
  rememberBase(deck)
  return deck
}

async function fetchAssets() {
  const { data, error } = await supabase.rpc('lp_deck_aset')
  if (error || !data) throw error || new Error('Foto belum ada')
  return data
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// Memanggil onAssets({photos, logos, logosMono}) bila foto dan logo sudah siap (dari cache atau dari database).
// Gagal memuat foto tidak boleh mengganggu presentasi: slide tetap tampil tanpa foto.
export async function loadAssets(hash, onAssets) {
  const cached = hash ? await cacheGet(hash) : null
  if (cached) {
    onAssets(cached)
    return
  }
  let data = null
  try {
    data = await fetchAssets()
  } catch {
    await wait(3000)
    try {
      data = await fetchAssets()
    } catch {
      return
    }
  }
  onAssets(data)
  if (hash) cachePut(hash, data)
}
