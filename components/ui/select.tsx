import { useId, type ComponentProps } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface SelectOption {
  value: string
  label: string
  disabled?: boolean
}

export interface SelectProps extends ComponentProps<'select'> {
  label?: string
  error?: string
  helper?: string
  options?: SelectOption[]
  placeholder?: string
  containerClassName?: string
}

export function Select({
  className,
  containerClassName,
  label,
  error,
  helper,
  options,
  placeholder,
  children,
  id,
  'aria-describedby': ariaDescribedBy,
  ...props
}: SelectProps) {
  const autoId = useId()
  const selectId = id || autoId
  const helperId = `${selectId}-helper`
  const errorId = `${selectId}-error`

  const describedBy =
    [ariaDescribedBy, helper ? helperId : null, error ? errorId : null]
      .filter(Boolean)
      .join(' ') || undefined

  return (
    <div className={cn('grid gap-1.5', containerClassName)}>
      {label ? (
        <label htmlFor={selectId} className="text-sm font-semibold text-[var(--fg)]">
          {label}
          {props.required ? <span className="ml-1 text-[var(--orange)]" aria-hidden="true">*</span> : null}
        </label>
      ) : null}
      <div className="relative">
        <select
          id={selectId}
          data-slot="select"
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={cn(
            'min-h-[48px] w-full appearance-none rounded-[var(--radius-card)] border bg-[var(--bg-elevated)] py-2.5 pr-10 pl-3.5 text-base text-[var(--fg)] transition-colors duration-150 disabled:opacity-50',
            error
              ? 'border-[var(--destructive)] focus-visible:outline-[var(--destructive)]'
              : 'border-[var(--border-bright)] hover:border-[var(--fg-muted)] focus-visible:border-[var(--orange)]',
            className
          )}
          {...props}
        >
          {placeholder ? (
            <option value="" disabled={props.required}>
              {placeholder}
            </option>
          ) : null}
          {options
            ? options.map((opt) => (
                <option key={opt.value} value={opt.value} disabled={opt.disabled}>
                  {opt.label}
                </option>
              ))
            : children}
        </select>
        <ChevronDown
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-[var(--fg-muted)]"
        />
      </div>
      {error ? (
        <p id={errorId} role="alert" className="text-sm text-[#FF8CA0]">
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
