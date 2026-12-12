import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/utils'

export interface InputProps extends ComponentProps<'input'> {
  label?: string
  error?: string
  helper?: string
  leadingIcon?: ReactNode
  trailingElement?: ReactNode
  containerClassName?: string
}

export function Input({
  className,
  containerClassName,
  label,
  error,
  helper,
  leadingIcon,
  trailingElement,
  id,
  'aria-describedby': ariaDescribedBy,
  ...props
}: InputProps) {
  const autoId = useId()
  const inputId = id || autoId
  const helperId = `${inputId}-helper`
  const errorId = `${inputId}-error`

  const describedBy = [
    ariaDescribedBy,
    helper ? helperId : null,
    error ? errorId : null,
  ]
    .filter(Boolean)
    .join(' ') || undefined

  return (
    <div className={cn('grid gap-1.5', containerClassName)}>
      {label ? (
        <label htmlFor={inputId} className="text-sm font-medium text-[var(--fg)]">
          {label}
          {props.required ? <span className="ml-1 text-[var(--accent)]" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      <div className="relative flex items-center">
        {leadingIcon ? (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 flex items-center text-[var(--fg-muted)]"
          >
            {leadingIcon}
          </span>
        ) : null}
        <input
          id={inputId}
          data-slot="input"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-[44px] w-full rounded-[var(--radius-sm)] border bg-[var(--bg-elevated)] px-3.5 py-2 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60 transition-colors duration-150 disabled:opacity-50',
            error
              ? 'border-[var(--destructive)] focus-visible:outline-[var(--destructive)]'
              : 'border-[var(--border-bright)] hover:border-[var(--fg-subtle)] focus-visible:border-[var(--accent)]',
            Boolean(leadingIcon) && 'pl-10',
            Boolean(trailingElement) && 'pr-11',
            className
          )}
          {...props}
        />
        {trailingElement ? (
          <div className="absolute right-2 flex items-center">{trailingElement}</div>
        ) : null}
      </div>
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
