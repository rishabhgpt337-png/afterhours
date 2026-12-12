import { useId, type ComponentProps } from 'react'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface CheckboxProps extends Omit<ComponentProps<'input'>, 'type'> {
  label?: string
  description?: string
  error?: string
  helper?: string
  containerClassName?: string
}

export function Checkbox({
  className,
  containerClassName,
  label,
  description,
  error,
  helper,
  id,
  'aria-describedby': ariaDescribedBy,
  ...props
}: CheckboxProps) {
  const autoId = useId()
  const checkboxId = id || autoId
  const descId = `${checkboxId}-desc`
  const helperId = `${checkboxId}-helper`
  const errorId = `${checkboxId}-error`

  const describedBy = [
    ariaDescribedBy,
    description ? descId : null,
    helper ? helperId : null,
    error ? errorId : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined

  return (
    <div className={cn('grid gap-1', containerClassName)}>
      <label
        htmlFor={checkboxId}
        className="group inline-flex min-h-[44px] cursor-pointer items-start gap-3 py-2 select-none"
      >
        <span className="relative mt-0.5 flex size-5 shrink-0 items-center justify-center">
          <input
            id={checkboxId}
            type="checkbox"
            data-slot="checkbox"
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              'peer size-5 appearance-none rounded-[5px] border border-[var(--border-bright)] bg-[var(--bg-elevated)] transition-colors duration-150 checked:border-[var(--accent)] checked:bg-[var(--accent)] group-hover:border-[var(--fg-muted)] disabled:cursor-not-allowed disabled:opacity-50',
              className
            )}
            {...props}
          />
          <Check
            aria-hidden="true"
            className="pointer-events-none absolute size-3.5 text-[var(--fg)] opacity-0 transition-opacity peer-checked:opacity-100"
            strokeWidth={2.5}
          />
        </span>
        {(label || description) ? (
          <span className="grid gap-0.5">
            {label ? <span className="text-sm font-medium leading-snug text-[var(--fg)]">{label}</span> : null}
            {description ? (
              <span id={descId} className="text-xs leading-relaxed text-[var(--fg-muted)]">
                {description}
              </span>
            ) : null}
          </span>
        ) : null}
      </label>
      {error ? (
        <p id={errorId} role="alert" className="text-xs text-[oklch(0.82_0.16_25)]">
          {error}
        </p>
      ) : helper ? (
        <p id={helperId} className="text-xs text-[var(--fg-muted)]">
          {helper}
        </p>
      ) : null}
    </div>
  )
}
