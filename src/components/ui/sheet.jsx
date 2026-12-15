import * as Dialog from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import { cn } from '../../lib/utils'

export const Sheet = Dialog.Root
export const SheetTrigger = Dialog.Trigger

// side="bottom" untuk bottom sheet di mobile, side="center" untuk dialog biasa.
export function SheetContent({ title, description, side = 'bottom', className, children }) {
  return (
    <Dialog.Portal>
      <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
      <Dialog.Content
        className={cn(
          'fixed z-50 bg-ivory shadow-xl outline-none',
          side === 'bottom'
            ? 'inset-x-0 bottom-0 max-h-[82dvh] overflow-y-auto rounded-t-3xl p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]'
            : 'left-1/2 top-1/2 w-[min(92vw,26rem)] -translate-x-1/2 -translate-y-1/2 rounded-3xl p-5',
          className,
        )}
      >
        <div className="mb-3 flex items-center justify-between">
          <Dialog.Title className="text-base font-semibold">{title}</Dialog.Title>
          <Dialog.Close className="rounded-lg p-1.5 text-muted hover:bg-black/5" aria-label="Tutup">
            <X className="size-4" />
          </Dialog.Close>
        </div>
        <Dialog.Description className="sr-only">{description || title}</Dialog.Description>
        {children}
      </Dialog.Content>
    </Dialog.Portal>
  )
}
