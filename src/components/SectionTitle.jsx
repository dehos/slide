import { cn } from '../lib/utils'

// Judul panel edit, dipakai semua panel supaya gayanya seragam.
// Section = satu bagian isian: judul bagian (tingkat 1) dengan keterangan kecil opsional, lalu isinya.
// divider = garis pemisah di atas bagian ini, dipakai bila ada bagian lain sebelumnya.
// SubTitle = judul kecil di dalam bagian (tingkat 2), mis. "Catatan baru" atau "Pesan saya".
export function Section({ title, hint, divider, className, children }) {
  return (
    <section className={cn('space-y-3', divider && 'border-t border-line pt-5', className)}>
      <div>
        <h3 className="text-[15px] font-semibold leading-tight">{title}</h3>
        {hint && <p className="mt-0.5 text-xs text-muted">{hint}</p>}
      </div>
      {children}
    </section>
  )
}

export function SubTitle({ children, className }) {
  return <h4 className={cn('text-xs font-semibold text-muted', className)}>{children}</h4>
}
