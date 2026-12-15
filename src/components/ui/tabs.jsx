import * as TabsPrimitive from '@radix-ui/react-tabs'
import { cn } from '../../lib/utils'

export const Tabs = TabsPrimitive.Root

export function TabsList({ className, ...props }) {
  return (
    <TabsPrimitive.List
      className={cn('scroll-thin flex gap-1 overflow-x-auto rounded-xl bg-black/5 p-1', className)}
      {...props}
    />
  )
}

export function TabsTrigger({ className, ...props }) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'h-8 shrink-0 rounded-lg px-3 text-xs font-medium text-muted transition data-[state=active]:bg-ivory data-[state=active]:text-brand data-[state=active]:shadow-sm',
        className,
      )}
      {...props}
    />
  )
}
