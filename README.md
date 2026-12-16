# Slide

Editor presentasi berbasis web ala PowerPoint untuk laporan penjualan. React 19, Vite, Tailwind CSS v4, shadcn/ui (Radix), Lucide, Supabase, PptxGenJS.

Mobile-first: di smartphone slide di atas dan panel edit menempel di bawahnya (tab Edit / Slide). Di desktop: daftar slide, kanvas, dan panel edit berdampingan.

## Versi
Versi tampil di header aplikasi (lencana kecil di samping judul), dibaca dari `"version"` di `package.json`.

**Aturan untuk setiap agen:** setiap ada perubahan yang di-push, naikkan minor di `package.json` (1.0.0 → 1.1.0 → 1.2.0, tampil v1.0 → v1.1 → v1.2), lalu tambahkan satu baris di tabel di bawah. Jangan menaikkan versi lebih dari sekali per push.

| Versi | Tanggal | Perubahan |
| --- | --- | --- |
| v1.8 | 2026-12-16 | Transisi **Morph**. Web: pindah slide menggeser halus elemen dengan id sama (kartu, bola, judul, teks), elemen baru muncul perlahan, elemen yang hilang memudar; thumbnail tidak beranimasi. PPTX: nama objek diawali `!!` agar PowerPoint mencocokkan objek antar slide, dan transisi Morph ditulis ke XML slide ke-2 dan seterusnya (cadangan fade untuk PowerPoint lama). Dependensi baru: `jszip` |
| v1.7 | 2026-12-16 | Menu Admin tab **Akses**: daftar semua sales dengan status Aktif/Diblokir, tombol Blokir / Buka blokir dengan konfirmasi dua langkah. Memakai tabel `lp_sales_blokir` yang sama dengan aplikasi lama |
| v1.6 | 2026-12-16 | **Menu Admin** (tombol perisai di header, hanya untuk admin): tab Progres (kelengkapan omzet per sales per bulan), Peringatan (omzet belum diisi, target kosong, target berubah antar bulan; tombol Buka lompat ke slide sales), Riwayat (60 aktivitas terakhir dari `lp_activity`) |
| v1.5 | 2026-12-15 | Tema slide **Glassmorphism** (acuan: gambar template hijau-abu dari pengguna): latar abu muda, kartu kaca putih tembus pandang, bola hijau bergradasi terpotong di tepi, judul dua warna (gelap + hijau), angka statistik hijau besar, tombol panah bulat, logo kecil kiri atas, nomor halaman dalam lingkaran putih kanan bawah. Sampul kini punya kartu total omzet semua sales; slide brand punya angka besar capaian bulan terakhir; slide penutup bergaya "Thank You". Ikut ke export PPTX |
| v1.4 | 2026-12-15 | Editor lebih ramah: di HP slide tetap terlihat di atas dan panel edit menempel di bawahnya (tidak menutupi slide), tab Edit/Slide dengan kisi thumbnail; persen capaian langsung muncul saat mengetik; tombol "Pakai target bulan lalu"; "Lewati bulan ini" per brand; kolom Rp rata kanan, pilih semua saat disentuh, Enter pindah ke kolom berikutnya; tombol "Masuk untuk mengedit" di panel; hitung karakter catatan |
| v1.3 | 2026-12-15 | Slide **Kesimpulan** per sales (otomatis, setelah slide brand terakhir sales itu): total semua brand per bulan, persen capaian, naik/turun vs bulan sebelumnya, brand tertinggi dan brand yang perlu perhatian; ikut ke export PPTX |
| v1.2 | 2026-12-15 | Tampilan: kanvas slide memenuhi ruang layar (menyesuaikan lebar dan tinggi, rasio 16:9); tombol slide sebelumnya/berikutnya di HP; panah keyboard pindah slide; tombol "perbesar kanvas" di desktop untuk menyembunyikan daftar slide dan panel |
| v1.1 | 2026-12-15 | Perbaikan mode presentasi: tidak lagi keluar dari layar penuh setiap pindah slide |
| v1.0 | 2026-12-15 | Rilis awal: editor slide, data dari Supabase (`lp_deck`), login sales (nama + password) dan admin (username), simpan otomatis, mode presentasi, export PPTX, deploy GitHub Pages, tampilan versi |

## Belum ada dibanding aplikasi lama (`dehos/presentasi`)
Acuan lengkap perilaku aplikasi lama ada di README repo itu. Yang belum dibuat di sini:

- Tema lain (Skeuomorph, Kain Sage) dan pemilih tema; sekarang hanya ada Glassmorphism
- Logo brand (`deck.logos`, folder `logos/`) dan foto sales (`deck.photos`) di slide (tema kaca punya tempat untuk foto bulat seperti slide "Expert Team" di gambar acuan)
- Tambah/hapus/urutkan slide sales, tambah/hapus brand, atur urutan sales
- Slide **Catatan dari Sales** (tabel `lp_notes`) dan **Canvasing** (tabel `lp_canvas`, ada foto)
- Menu admin: tombol "abaikan" pada peringatan (`deck.dismissed`). Progres, Peringatan, Riwayat (v1.6) dan Akses/blokir (v1.7) sudah ada
- Selisih naik/turun per brand di slide brand, tampilan padat untuk brand lebih dari 5, grafik donat/panah ala template
- Font disematkan di PPTX, klik elemen slide untuk lompat ke kolom isian (transisi Morph sudah ada sejak v1.8)
- Toast dan dialog konfirmasi umum, tombol "Slide saya", cadangan localStorage untuk admin
- Slide Kesimpulan versi lama menggabung ke slide brand bila sales hanya punya 1-2 brand; di sini selalu slide terpisah
- Belum ada undo/redo

## Jejak Agen
Aturan: baca bagian ini sebelum mulai, lalu tinggalkan catatan (terbaru di atas) setelah selesai.

- **2026-12-16 · Agen Claude** (v1.8, transisi Morph): file baru `src/lib/morph.js` (`MORPH_MS` 700 ms web, `MORPH_PPT_MS` 1000 ms PPTX, `morphName(id)` = id berawalan `!!`). **Web** (`SlideView.jsx`, hook `useMorph`): saat `slide.key` berubah, elemen dengan `id` sama dari `layout.js` tetap terpasang di DOM sehingga transisi CSS (`left/top/width/height/font-size/warna`) berjalan; elemen baru memakai animasi `sv-in`, elemen yang hilang digambar ulang sebentar dengan `sv-out` lalu dibuang. Urutan DOM dijaga stabil lewat daftar urutan kemunculan id dan tumpukan lewat `z-index`, karena memindah node di DOM membatalkan transisi. Berlaku di kanvas dan mode presentasi; thumbnail (`lite`) tidak beranimasi; `prefers-reduced-motion` mematikannya. Perubahan data di slide yang sama (mengetik angka) ikut tergeser halus, tapi tanpa efek masuk/keluar. Teks yang isinya berubah langsung berganti (belum cross-fade). **PPTX** (`exportPptx.js`): `objectName` semua objek = `!!<id>` (Morph PowerPoint mencocokkan objek bernama `!!` yang sama di dua slide berurutan; id di `layout.js` sengaja konsisten antar slide, jadi jangan ganti nama id tanpa alasan). PptxGenJS tidak punya API transisi, jadi setelah `pptx.write({outputType:'arraybuffer'})` file dibuka dengan JSZip dan blok `mc:AlternateContent` (Morph `option="byObject"`, cadangan `fade`) disisipkan setelah `</p:clrMapOvr>` di `ppt/slides/slideN.xml` untuk slide ke-2 dan seterusnya. Bila penyisipan gagal, file tetap diunduh tanpa transisi dan Morph bisa dipasang manual (Transitions → Morph). Syarat: PowerPoint 2019/365; Google Slides dan LibreOffice mengabaikan Morph. **Belum diuji**: build Vite, tampilan animasi di browser, dan membuka file hasil export di PowerPoint asli (apakah muncul permintaan "repair", apakah Morph aktif di tab Transitions, dan apakah pencocokan objek terlihat benar).
- **2026-12-16 · Agen andin** (v1.7, Akses sales): `fetchBlocked()`, `setSalesBlocked(name, blocked)` dan `blokirKey()` di `deckService.js`; tab Akses di `AdminDialog.jsx`. Tabel `lp_sales_blokir(nama text PK, diblokir_at)` punya CHECK `nama = lower(btrim(nama))`, jadi nama selalu dinormalisasi lewat `blokirKey` sebelum upsert/delete. Policy `lp_sales_blokir_admin` mengizinkan semua operasi untuk `lp_is_admin()`. Efeknya diverifikasi di kode database: `lp_sales_ok()` (dipanggil `lp_sales_login` dan `lp_sales_save`) menolak nama yang ada di tabel ini, jadi sales terblokir tidak bisa masuk maupun menyimpan, di aplikasi ini dan aplikasi presentasi lama. Konfirmasi dua langkah ("Blokir sales ini? Ya, blokir / Batal") dipasang di baris sales, bukan dialog tambahan. Saat v1.7 dibuat, 12 nama sudah ada di daftar blokir (dari aplikasi lama); tidak diubah. Belum diuji dengan klik sungguhan.
- **2026-12-16 · Agen andin** (v1.6, menu Admin): `src/lib/adminInsights.js` (fungsi murni `progress`, `warnings`, `describeActivity`), `src/components/AdminDialog.jsx` (tab), `fetchActivity()` di `deckService.js` (select `lp_activity`, hanya admin lewat RLS `lp_activity_select`), tombol perisai di header `App.jsx` hanya saat `session.role === 'admin'`. "Bulan jatuh tempo" = bulan sebelum bulan berjalan (bila tidak ada, semua bulan di rentang), supaya bulan yang sedang berjalan tidak dianggap telat. Format `lp_activity.detail` yang dipakai: `{changes: {"nilai|YYYY-MM|<brandId>|total|target": [lama, baru, namaBrand], "catatan": [lama, baru]}}`; aksi yang dikenal: `masuk`, `edit`. Belum diuji dengan login admin sungguhan.
- **2026-12-15 · Agen andin** (v1.5, tema Glassmorphism): `layout.js` ditulis ulang. Jenis elemen kini `rect` (fill, `alpha`, `line`, `lineAlpha`, `radius`, `shadow`, `blur`), `text` (`text` atau `runs[{text,color,bold,br}]`, `valign`), dan `orb` (bola gradasi). Palet di objek `C`, gradasi bola di `ORB` (dipakai CSS `radial-gradient(circle farthest-side at 35% 30%)` di web dan canvas di export, jadi sama). `buildSlides` memberi `slide.no` (nomor halaman) yang juga memilih salah satu dari 4 set posisi bola (`ORB_SETS`) agar tiap slide variasi. `SlideView`: `backdrop-filter: blur` untuk kartu kaca, `lite` (tanpa blur/bayangan) dipakai thumbnail. PPTX: bola = PNG dari canvas (PptxGenJS tidak punya gradasi bentuk), kaca = isian transparan + bayangan (blur latar tidak ada di PowerPoint, jadi sedikit beda dari web), judul dua warna = run teks asli. Font tetap Arial (aman di PowerPoint). Hal yang BELUM dicek di perangkat atau di PowerPoint asli: posisi bola yang bertabrakan dengan teks pada data nyata, teks panjang yang meluber di kartu 5 brand, tampilan transparansi dan bayangan di PowerPoint.
- **2026-12-15 · Agen andin** (v1.4, editor lebih ramah): `App.jsx` kini memilih satu dari dua tata letak lewat `useIsDesktop()` (>= 1024px), bukan CSS ganda, supaya panel hanya dirender sekali. HP: kanvas `36dvh` (52dvh saat lanskap) di atas, di bawahnya dock dengan tombol sebelumnya/berikutnya dan tab Edit/Slide (tab Slide = kisi thumbnail, `SlideList variant="grid"`); bottom sheet dihapus dari alur edit karena menutupi slide yang sedang diubah (`ui/sheet.jsx` masih dipakai `LoginDialog` dan `AdminDialog`). `EditorPanel.jsx`: kolom `MoneyInput` berawalan Rp, rata kanan, `select()` saat fokus; Enter pindah ke input `data-nav` berikutnya; `Progress` menampilkan persen dan bar langsung; tombol "Pakai target <bulan lalu>" muncul bila target kosong dan bulan sebelumnya punya target; kotak "Lewati bulan ini" mengisi `skip` (field yang sama dengan aplikasi lama); tombol Masuk di panel bila belum login. Belum dilihat di perangkat sungguhan; yang paling perlu dicek adalah tinggi kanvas dan dock di HP saat keyboard terbuka.
- **2026-12-15 · Agen andin** (v1.3, Kesimpulan): `buildSlides` menambah slide `kind: 'summary'` setelah halaman brand terakhir tiap sales; `summarize()` di `deckModel.js` menghitung total per bulan, persen, perubahan vs bulan berisi data sebelumnya, brand tertinggi dan terendah (hanya di dalam satu sales). Aturan sama dengan slide brand: bulan `skip` diabaikan, target hanya dihitung bila omzet bulan itu terisi. Tata letak di `layout.js` (`summary()`), jadi web dan PPTX sama. Panel edit hanya menampilkan keterangan karena isinya otomatis. Belum dibandingkan angkanya dengan aplikasi lama dan belum dilihat di perangkat.
- **2026-12-15 · Agen andin** (v1.2, tampilan): di `App.jsx` area kanvas dijadikan container query (`container-type: size`) dan lebar slide `min(100cqw, 100cqh * 16/9)`, sehingga slide selalu sebesar mungkin tanpa terpotong di semua ukuran layar (batas `max-w-5xl` dihapus). Panah keyboard pindah slide (dimatikan saat mengetik di kolom isian atau dialog terbuka). Tombol di header (hanya desktop) menyembunyikan daftar slide dan panel untuk kanvas penuh.
- **2026-12-15 · Agen andin** (v1.1, perbaikan bug): `PresentMode.jsx` memasang efek layar penuh dengan dependensi `onClose`, yang dibuat baru setiap `App` dirender (tiap pindah slide), sehingga fullscreen keluar-masuk dan presentasi bisa tertutup sendiri. Sekarang `onClose` disimpan di ref dan efek fullscreen hanya jalan sekali. Belum diuji di perangkat sungguhan.
- **2026-12-15 · Agen andin** (v1.0, tampilan versi): ditambahkan `src/lib/version.js` dan lencana versi di header `App.jsx`. `vite.config.js` menyuntik `__APP_VERSION__` dari `package.json`. Aturan menaikkan versi ada di bagian "Versi" di atas.
- **2026-12-15 · Agen andin** (login admin tanpa email): tab Admin sekarang meminta **username** (bukan email). Dikirim ke edge function Supabase yang sudah ada, `login-username` (mencari email di `app_admins`, membatasi percobaan, mengembalikan sesi), lalu sesi dipasang dengan `supabase.auth.setSession`. Function itu hanya mengizinkan origin `https://dehos.github.io` dan `https://coronakamuh.github.io`, jadi aplikasi ini harus tetap di salah satu domain itu. Username harus huruf/angka 2-32 karakter dan password minimal 8 karakter (aturan function). Setelah login, `lp_is_admin()` tetap dicek: hanya email yang ada di `lp_admin` yang jadi admin presentasi (saat ini cocok untuk username `Toni`). Belum diuji dengan login sungguhan.
- **2026-12-15 · Agen andin** (workflow deploy): `.github/workflows/deploy.yml` ditambahkan (build Vite lalu deploy ke GitHub Pages saat push ke `main`). Pages: Settings → Pages → Source = **GitHub Actions**. Deploy pertama sudah hijau.
- **2026-12-15 · Agen andin** (fondasi): semua kode awal di-push ke `main`.
  - **Audit** (hanya baca, database tidak diubah): Supabase project `lebwxqkbpjqqszzvmnas`. Aplikasi lama **Presentasi Dhouse** (`dehos/presentasi`, JS tanpa bundler) memakai tabel `lp_deck` (satu baris `id='utama'`, kolom `data` jsonb: `cover`, `closing`, `range`, `sales[]`, `logos`, `photos`, `slideTheme`, dst). Tabel lain di project yang sama dipakai aplikasi lain (`lot_*`, `rb_*`, `es_*`, `fl_*`, `barang/brand/penjualan/transaksi`). Tidak disentuh.
  - **Auth** (dipertahankan dari aplikasi lama): sales memilih nama + password lewat fungsi `lp_sales_names`, `lp_sales_login`, `lp_sales_save`; admin lewat username (lihat catatan di atas); tampilan publik memakai `lp_deck_publik()`. RLS `lp_deck`: hanya admin yang boleh select/insert/update langsung.
  - **Dibuat**: kanvas 16:9, daftar slide, panel edit (slide langsung berubah saat input diketik), simpan otomatis ~1 detik, mode presentasi layar penuh (ketuk kiri/kanan di HP), export PPTX objek asli (admin). Satu sumber tata letak `src/lib/layout.js` dipakai renderer web dan export PPTX.
  - **Aturan data**: target hanya dihitung bila omzet bulan itu terisi; sales hanya bisa mengubah slide miliknya; admin bisa semua. Simpan admin mengambil data terbaru dulu lalu mengganti hanya bagian yang berubah (foto, logo, dismissed tidak tertimpa).

## Menjalankan

```bash
npm install
npm run dev
```

Konfigurasi Supabase ada di `src/lib/supabase.js` (kunci publishable, boleh publik) dan bisa ditimpa dengan `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY`. Catatan: login admin lewat `login-username` ditolak dari `localhost` karena pembatasan origin.

## Struktur

| Lokasi | Isi |
| --- | --- |
| `src/lib/deckModel.js` | Model data deck, bulan, aturan persen, ringkasan, pembagian slide |
| `src/lib/layout.js` | Tema Glassmorphism dan tata letak slide (inci), sumber tunggal renderer dan export |
| `src/lib/morph.js` | Durasi dan penamaan objek untuk transisi Morph (web dan PPTX) |
| `src/lib/exportPptx.js` | Export PPTX dengan PptxGenJS, lalu menyisipkan transisi Morph lewat JSZip |
| `src/lib/adminInsights.js` | Perhitungan menu Admin (progres, peringatan, teks riwayat) |
| `src/lib/version.js` | Teks versi yang tampil di header |
| `src/services/deckService.js` | Semua akses Supabase |
| `src/state/useDeck.js` | State deck, perubahan, simpan otomatis |
| `src/components/` | SlideView, SlideList, EditorPanel, LoginDialog, AdminDialog, PresentMode |
| `src/components/ui/` | Komponen gaya shadcn/ui |
