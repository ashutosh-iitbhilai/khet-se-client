import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface StepItem {
  id: string;
  title: string;
  complete: boolean;
}

/** Progress through a multi-step flow. Steps are buttons so people can go back and forward. */
export function Stepper({ steps, current, onSelect }: { steps: StepItem[]; current: string; onSelect: (id: string) => void }) {
  const done = steps.filter((s) => s.complete).length;
  return (
    <nav aria-label="Progress">
      <p className="mb-2 text-xs text-soil-muted">
        {done} of {steps.length} steps complete
      </p>
      <ol className="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
        {steps.map((s, i) => {
          const active = s.id === current;
          return (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => onSelect(s.id)}
                aria-current={active ? 'step' : undefined}
                className={cn('flex h-full w-full items-center gap-3 bg-white px-3 py-3 text-left text-sm hover:bg-cream', active && 'bg-sprout hover:bg-sprout')}
              >
                <span
                  className={cn(
                    'flex h-7 w-7 shrink-0 items-center justify-center border text-xs font-semibold',
                    s.complete ? 'border-leaf bg-leaf text-white' : active ? 'border-leaf text-leaf' : 'border-line text-soil-muted',
                  )}
                >
                  {s.complete ? <Check className="h-4 w-4" aria-label="complete" /> : i + 1}
                </span>
                <span className={cn('leading-tight', active && 'font-semibold')}>{s.title}</span>
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
