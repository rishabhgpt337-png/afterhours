import { useId, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export interface TextareaProps extends ComponentProps<'textarea'> {
  label?: string
  error?: string
  helper?: string
  containerClassName?: string
}

export function Textarea({
  className,
  containerClassName,
  label,
  error,
  helper,
  id,
  'aria-describedby': ariaDescribedBy,
  ...props
}: TextareaProps) {
  const autoId = useId()
  const textareaId = id || autoId
  const helperId = `${textareaId}-helper`
  const errorId = `${textareaId}-error`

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
        <label htmlFor={textareaId} className="text-sm font-medium text-[var(--fg)]">
          {label}
          {props.required ? <span className="ml-1 text-[var(--accent)]" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      <textarea
        id={textareaId}
        data-slot="textarea"
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          'min-h-[112px] w-full resize-y rounded-[var(--radius-sm)] border bg-[var(--bg-elevated)] px-3.5 py-2.5 text-sm text-[var(--fg)] placeholder:text-[var(--fg-muted)]/60 transition-colors duration-150 disabled:opacity-50',
          error
            ? 'border-[var(--destructive)] focus-visible:outline-[var(--destructive)]'
            : 'border-[var(--border-bright)] hover:border-[var(--fg-subtle)] focus-visible:border-[var(--accent)]',
          className
        )}
        {...props}
      />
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
