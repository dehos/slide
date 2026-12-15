# Slide

Editor presentasi berbasis web ala PowerPoint untuk laporan penjualan. React 19, Vite, Tailwind CSS v4, shadcn/ui (Radix), Lucide, Supabase, PptxGenJS.

Mobile-first: di smartphone kanvas di atas, daftar slide di bawahnya, dan panel edit berupa bottom sheet. Di desktop: daftar slide, kanvas, dan panel edit berdampingan.

## Versi
Versi tampil di header aplikasi (lencana kecil di samping judul), dibaca dari `"version"` di `package.json`.

**Aturan untuk setiap agen:** setiap ada perubahan yang di-push, naikkan minor di `package.json` (1.0.0 → 1.1.0 → 1.2.0, tampil v1.0 → v1.1 → v1.2), lalu tambahkan satu baris di tabel di bawah. Jangan menaikkan versi lebih dari sekali per push.

| Versi | Tanggal | Perubahan |
| --- | --- | --- |
| v1.2 | 2026-12-15 | Tampilan: kanvas slide memenuhi ruang layar (menyesuaikan lebar dan tinggi, rasio 16:9); tombol slide sebelumnya/berikutnya di HP; panah keyboard pindah slide; tombol "perbesar kanvas" di desktop untuk menyembunyikan daftar slide dan panel |
| v1.1 | 2026-12-15 | Perbaikan mode presentasi: tidak lagi keluar dari layar penuh setiap pindah slide |
| v1.0 | 2026-12-15 | Rilis awal: editor slide, data dari Supabase (`lp_deck`), login sales (nama + password) dan admin (username), simpan otomatis, mode presentasi, export PPTX, deploy GitHub Pages, tampilan versi |

## Jejak Agen
Aturan: baca bagian ini sebelum mulai, lalu tinggalkan catatan (terbaru di atas) setelah selesai.

- **2026-12-15 · Agen andin** (v1.2, tampilan): di `App.jsx` area kanvas dijadikan container query (`container-type: size`) dan lebar slide `min(100cqw, 100cqh * 16/9)`, sehingga slide selalu sebesar mungkin tanpa terpotong di semua ukuran layar (batas `max-w-5xl` dihapus). Bilah bawah HP kini punya tombol sebelumnya/berikutnya + penanda posisi. Panah keyboard pindah slide (dimatikan saat mengetik di kolom isian atau dialog terbuka). Tombol di header (hanya desktop) menyembunyikan daftar slide dan panel untuk kanvas penuh. Belum dicoba di perangkat sungguhan, terutama HP mode lanskap.
- **2026-12-15 · Agen andin** (v1.1, perbaikan bug): `PresentMode.jsx` memasang efek layar penuh dengan dependensi `onClose`, yang dibuat baru setiap `App` dirender (tiap pindah slide), sehingga fullscreen keluar-masuk dan presentasi bisa tertutup sendiri. Sekarang `onClose` disimpan di ref dan efek fullscreen hanya jalan sekali. Belum diuji di perangkat sungguhan.
- **2026-12-15 · Agen andin** (v1.0, tampilan versi): ditambahkan `src/lib/version.js` dan lencana versi di header `App.jsx`. `vite.config.js` menyuntik `__APP_VERSION__` dari `package.json`. Aturan menaikkan versi ada di bagian "Versi" di atas.
- **2026-12-15 · Agen andin** (login admin tanpa email): tab Admin sekarang meminta **username** (bukan email). Dikirim ke edge function Supabase yang sudah ada, `login-username` (mencari email di `app_admins`, membatasi percobaan, mengembalikan sesi), lalu sesi dipasang dengan `supabase.auth.setSession`. Function itu hanya mengizinkan origin `https://dehos.github.io` dan `https://coronakamuh.github.io`, jadi aplikasi ini harus tetap di salah satu domain itu. Username harus huruf/angka 2-32 karakter dan password minimal 8 karakter (aturan function). Setelah login, `lp_is_admin()` tetap dicek: hanya email yang ada di `lp_admin` yang jadi admin presentasi (saat ini cocok untuk username `Toni`). Belum diuji dengan login sungguhan.
- **2026-12-15 · Agen andin** (workflow deploy): `.github/workflows/deploy.yml` ditambahkan (build Vite lalu deploy ke GitHub Pages saat push ke `main`). Pages: Settings → Pages → Source = **GitHub Actions**. Deploy pertama sudah hijau.
- **2026-12-15 · Agen andin** (fondasi): semua kode awal di-push ke `main`.
  - **Audit** (hanya baca, database tidak diubah): Supabase project `lebwxqkbpjqqszzvmnas`. Aplikasi lama **Presentasi Dhouse** (`dehos/presentasi`, JS tanpa bundler) memakai tabel `lp_deck` (satu baris `id='utama'`, kolom `data` jsonb: `cover`, `closing`, `range`, `sales[]`, `logos`, `photos`, `slideTheme`, dst). Tabel lain di project yang sama dipakai aplikasi lain (`lot_*`, `rb_*`, `es_*`, `fl_*`, `barang/brand/penjualan/transaksi`). Tidak disentuh.
  - **Auth** (dipertahankan dari aplikasi lama): sales memilih nama + password lewat fungsi `lp_sales_names`, `lp_sales_login`, `lp_sales_save`; admin lewat username (lihat catatan di atas); tampilan publik memakai `lp_deck_publik()`. RLS `lp_deck`: hanya admin yang boleh select/insert/update langsung.
  - **Dibuat**: kanvas 16:9, daftar slide, panel edit (slide langsung berubah saat input diketik), simpan otomatis ~1 detik, mode presentasi layar penuh (ketuk kiri/kanan di HP), export PPTX objek asli (admin). Satu sumber tata letak `src/lib/layout.js` dipakai renderer web dan export PPTX.
  - **Aturan data**: target hanya dihitung bila omzet bulan itu terisi; sales hanya bisa mengubah slide miliknya; admin bisa semua. Simpan admin mengambil data terbaru dulu lalu mengganti hanya bagian yang berubah (foto, logo, dismissed tidak tertimpa).
  - **Belum dikerjakan / belum diuji**: login dan simpan ke database sungguhan, serta membuka PPTX di PowerPoint asli. Belum ada: logo brand, foto sales, tema (Glass/Skeuomorph/Sage), slide Catatan/Canvasing, tambah/hapus/urutkan slide dan brand, slide Kesimpulan, undo.

## Menjalankan

```bash
npm install
npm run dev
```

Konfigurasi Supabase ada di `src/lib/supabase.js` (kunci publishable, boleh publik) dan bisa ditimpa dengan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Catatan: login admin lewat `login-username` ditolak dari `localhost` karena pembatasan origin.

## Struktur

| Lokasi | Isi |
| --- | --- |
| `src/lib/deckModel.js` | Model data deck, bulan, aturan persen, pembagian slide |
| `src/lib/layout.js` | Tata letak slide (inci), sumber tunggal renderer dan export |
| `src/lib/exportPptx.js` | Export PPTX dengan PptxGenJS |
| `src/lib/version.js` | Teks versi yang tampil di header |
| `src/services/deckService.js` | Semua akses Supabase |
| `src/state/useDeck.js` | State deck, perubahan, simpan otomatis |
| `src/components/` | SlideView, SlideList, EditorPanel, LoginDialog, PresentMode |
| `src/components/ui/` | Komponen gaya shadcn/ui |
