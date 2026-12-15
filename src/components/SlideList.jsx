import { cn } from '../lib/utils'
import { SlideView } from './SlideView'

// Horizontal di mobile (di bawah kanvas), vertikal di desktop (kolom kiri).
export function SlideList({ slides, deck, index, onSelect }) {
  return (
    <div className="scroll-thin flex gap-2 overflow-x-auto px-3 py-2 lg:flex-col lg:overflow-y-auto lg:overflow-x-hidden lg:p-3">
      {slides.map((s, i) => (
        <button
          key={s.key}
          onClick={() => onSelect(i)}
          className={cn(
            'flex shrink-0 items-start gap-2 rounded-xl p-1 text-left transition lg:w-full',
            i === index ? 'bg-brand-soft ring-2 ring-brand' : 'hover:bg-black/5',
          )}
          aria-label={`Slide ${i + 1}`}
          aria-current={i === index}
        >
          <span className="hidden w-5 pt-1 text-right text-[11px] text-muted lg:block">{i + 1}</span>
          <span className="pointer-events-none block w-32 overflow-hidden rounded-md border border-line lg:w-full">
            <SlideView slide={s} deck={deck} />
          </span>
        </button>
      ))}
    </div>
  )
}
