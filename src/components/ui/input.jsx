import { cn } from '../../lib/utils'

const base =
  'w-full rounded-xl border border-line bg-white px-3 text-base sm:text-sm outline-none transition focus:border-brand focus:ring-2 focus:ring-brand/20 disabled:opacity-60'

export function Input({ className, ...props }) {
  return <input className={cn(base, 'h-10', className)} {...props} />
}

export function Textarea({ className, ...props }) {
  return <textarea className={cn(base, 'min-h-24 py-2 resize-y', className)} {...props} />
}

export function NativeSelect({ className, ...props }) {
  return <select className={cn(base, 'h-10', className)} {...props} />
}
