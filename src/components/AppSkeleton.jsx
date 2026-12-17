import { APP_VERSION } from '../lib/version'

// Skeleton awal: meniru tata letak App.jsx (header, daftar slide, kanvas 16:9, panel edit) selagi data dimuat dari Supabase.
// Desktop dan HP dibedakan lewat CSS (`lg:`), tanpa JavaScript, jadi tampil benar sejak render pertama.
// Animasi kilau (`.sk`) ada di index.css dan mati otomatis bila pengguna memilih "kurangi gerakan".
// `showPanel`: sudah ada sesi tersimpan (sales), jadi kemungkinan besar panel edit akan muncul setelah dimuat.

const Bar = ({ className = '' }) => <div className={`sk rounded-md ${className}`} />

// Kanvas: ukuran sama dengan kanvas asli (lebar dan tinggi dibatasi, rasio 16:9), isinya petunjuk judul dan dua kartu.
function CanvasSkeleton() {
  return (
    <div className="flex h-full w-full items-center justify-center">
      <div
        className="sk relative rounded-xl border border-line lg:rounded-2xl"
        style={{ width: 'min(100cqw, calc(100cqh * 16 / 9))', aspectRatio: '16 / 9' }}
      >
        <div className="absolute left-[6%] top-[10%] h-[8%] w-[38%] rounded-full bg-white/60" />
        <div className="absolute left-[6%] top-[22%] h-[4%] w-[24%] rounded-full bg-white/50" />
        <div className="absolute left-[6%] top-[36%] h-[50%] w-[56%] rounded-2xl bg-white/50" />
        <div className="absolute left-[66%] top-[36%] h-[50%] w-[28%] rounded-2xl bg-white/50" />
      </div>
    </div>
  )
}

function FormSkeleton() {
  return (
    <div className="space-y-3">
      <Bar className="h-3 w-12" />
      <Bar className="h-5 w-32" />
      <div className="sk h-10 rounded-xl" />
      <div className="space-y-2.5 rounded-2xl border border-line bg-white p-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-1.5">
            <Bar className="h-4" />
            <div className="sk h-9 rounded-xl" />
            <div className="sk h-9 rounded-xl" />
            <Bar className="h-4" />
          </div>
        ))}
      </div>
      <Bar className="h-3 w-40" />
    </div>
  )
}

export function AppSkeleton({ showPanel = false }) {
  return (
    <div className="flex h-full flex-col pt-[env(safe-area-inset-top)]" role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Memuat presentasi…</span>

      <header className="flex items-center gap-2 border-b border-line bg-ivory px-3 py-2">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex items-center gap-1.5">
            <Bar className="h-4 w-40" />
            <span className="shrink-0 rounded-full bg-brand-soft px-1.5 py-0.5 text-[10px] font-medium text-brand">{APP_VERSION}</span>
          </div>
          <Bar className="h-3 w-24" />
        </div>
        <div className="sk h-9 w-12 rounded-xl sm:w-28" />
        <div className="sk h-9 w-12 rounded-xl sm:w-20" />
      </header>

      {/* Desktop */}
      <div className="hidden min-h-0 flex-1 lg:flex">
        <aside className="w-56 shrink-0 space-y-2 overflow-hidden border-r border-line bg-cream p-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-start gap-2 p-1">
              <Bar className="mt-1 h-3 w-5" />
              <div className="sk aspect-video min-w-0 flex-1 rounded-md" />
            </div>
          ))}
        </aside>
        <main className="min-h-0 min-w-0 flex-1 p-5 [container-type:size]">
          <CanvasSkeleton />
        </main>
        {showPanel && (
          <aside className="w-96 shrink-0 overflow-hidden border-l border-line bg-ivory p-4">
            <FormSkeleton />
          </aside>
        )}
      </div>

      {/* HP */}
      <div className="flex min-h-0 flex-1 flex-col lg:hidden">
        <main className="h-[36dvh] shrink-0 bg-cream p-2 [container-type:size] landscape:h-[52dvh]">
          <CanvasSkeleton />
        </main>
        <section className="flex min-h-0 flex-1 flex-col rounded-t-2xl border-t border-line bg-ivory shadow-[0_-4px_12px_rgba(0,0,0,0.05)]">
          <div className="flex items-center gap-2 border-b border-line p-2">
            <div className="sk size-10 rounded-xl" />
            <div className="sk h-10 flex-1 rounded-xl" />
            <div className="sk size-10 rounded-xl" />
          </div>
          <div className="min-h-0 flex-1 overflow-hidden p-3">
            {showPanel ? (
              <FormSkeleton />
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div key={i} className="sk aspect-video rounded-md" />
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  )
}
