import { forwardRef, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import { clsx } from 'clsx'
import type { AgentStatus, CollectorStatus, LogSeverity } from '@/types'
import { useUiStore } from '@/store/uiStore'
import logoDark from '@/assets/logo-dark-theme.png'
import logoLight from '@/assets/logo-light-theme.png'
import {
  Copy as CopyIcon,
  Check as CheckIcon,
  AlertTriangle,
  Inbox,
  RotateCw,
  X,
} from 'lucide-react'
import {
  agentStatusVariant,
  collectorStatusVariant,
} from '@/utils'
import { levelTone, selectChevron } from './styles'

// ─── Logo ──────────────────────────────────────────────────────────────────────

type BrandLogoProps = {
  className?: string
  height?: number
  alt?: string
}

export function BrandLogo({ className, height = 32, alt = 'ATLAS logo' }: BrandLogoProps) {
  const theme = useUiStore((s) => s.theme)
  const src = theme === 'light' ? logoLight : logoDark

  return (
    <img
      src={src}
      alt={alt}
      className={clsx('block select-none', className)}
      style={{ height, width: 'auto' }}
      loading="lazy"
    />
  )
}

/** The ATLAS mark as inline SVG, so it inherits colour and stays crisp. */
export function AtlasMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <path d="M12 2.5 21 20.5H3L12 2.5Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
      <path d="M12 9.5 16.2 18H7.8L12 9.5Z" fill="currentColor" opacity="0.9" />
    </svg>
  )
}

// ─── Button ───────────────────────────────────────────────────────────────────

type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost'
type ButtonSize = 'sm' | 'md' | 'lg'

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant
  size?: ButtonSize
  loading?: boolean
  children: ReactNode
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  ({ variant = 'secondary', size = 'md', loading, children, className, disabled, type = 'button', ...props }, ref) => {
    const base =
      'inline-flex items-center justify-center gap-1.5 whitespace-nowrap font-medium select-none ' +
      'transition-[background-color,border-color,color,box-shadow] duration-150 ' +
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-(--color-accent)/50 ' +
      'disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:shrink-0'

    const variants: Record<ButtonVariant, string> = {
      primary:
        'bg-(--color-accent) text-(--color-accent-fg) border border-transparent hover:bg-(--color-accent-strong) shadow-(--shadow-card)',
      secondary:
        'bg-(--color-surface) text-(--color-text) border border-(--color-border) hover:bg-(--color-surface-2) hover:border-(--color-border-strong) shadow-(--shadow-card)',
      danger:
        'bg-transparent text-(--color-red) border border-(--color-red)/35 hover:bg-(--color-red-dim) hover:border-(--color-red)/60',
      ghost:
        'bg-transparent text-(--color-text-muted) border border-transparent hover:text-(--color-text) hover:bg-(--color-surface-2)',
    }

    const sizes: Record<ButtonSize, string> = {
      sm: 'h-8 px-3 text-[13px] rounded-md [&_svg]:size-3.5',
      md: 'h-9 px-3.5 text-[13px] rounded-lg [&_svg]:size-4',
      lg: 'h-10 px-5 text-sm rounded-lg [&_svg]:size-4',
    }

    return (
      <button
        ref={ref}
        type={type}
        data-variant={variant}
        disabled={disabled || loading}
        className={clsx(base, variants[variant], sizes[size], className)}
        {...props}
      >
        {loading && <Spinner size="sm" />}
        {children}
      </button>
    )
  },
)
Button.displayName = 'Button'

/** Square icon-only button. Always pass an aria-label. */
export const IconButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { size?: 'sm' | 'md'; active?: boolean }
>(({ className, size = 'md', active, type = 'button', ...props }, ref) => (
  <button
    ref={ref}
    type={type}
    className={clsx(
      'inline-flex items-center justify-center rounded-lg text-(--color-text-muted) transition-colors',
      'hover:bg-(--color-surface-2) hover:text-(--color-text) disabled:opacity-40 disabled:pointer-events-none',
      'focus:outline-none focus-visible:ring-2 focus-visible:ring-(--color-accent)/50',
      size === 'sm' ? 'size-7 [&_svg]:size-3.5' : 'size-9 [&_svg]:size-4',
      active && 'bg-(--color-surface-2) text-(--color-text)',
      className,
    )}
    {...props}
  />
))
IconButton.displayName = 'IconButton'

// ─── Form fields ──────────────────────────────────────────────────────────────

const fieldBase =
  'w-full rounded-lg border bg-(--color-surface) text-[13px] text-(--color-text) placeholder:text-(--color-text-dim) ' +
  'transition-[border-color,box-shadow] duration-150 shadow-(--shadow-card) ' +
  'focus:outline-none focus:border-(--color-accent) focus:ring-3 focus:ring-(--color-accent)/15 ' +
  'disabled:opacity-60 disabled:cursor-not-allowed'

function fieldBorder(error?: string) {
  return error
    ? 'border-(--color-red)/70'
    : 'border-(--color-border) hover:border-(--color-border-strong)'
}

function FieldLabel({ htmlFor, children }: { htmlFor?: string; children: ReactNode }) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-medium text-(--color-text)">
      {children}
    </label>
  )
}

function FieldMessage({ error, hint }: { error?: string; hint?: string }) {
  if (error) return <p className="text-xs text-(--color-red)">{error}</p>
  if (hint) return <p className="text-xs text-(--color-text-muted)">{hint}</p>
  return null
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  hint?: string
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, hint, className, id, ...props }, ref) => {
    const inputId = id ?? label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className="flex flex-col gap-1.5">
        {label && <FieldLabel htmlFor={inputId}>{label}</FieldLabel>}
        <input
          ref={ref}
          id={inputId}
          aria-invalid={error ? true : undefined}
          className={clsx(fieldBase, 'h-9 px-3', fieldBorder(error), className)}
          {...props}
        />
        <FieldMessage error={error} hint={hint} />
      </div>
    )
  },
)
Input.displayName = 'Input'

interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string
  error?: string
  hint?: string
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, className, id, rows = 4, ...props }, ref) => {
    const textareaId = id ?? label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className="flex flex-col gap-1.5">
        {label && <FieldLabel htmlFor={textareaId}>{label}</FieldLabel>}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={error ? true : undefined}
          className={clsx(fieldBase, 'px-3 py-2 leading-relaxed', fieldBorder(error), className)}
          {...props}
        />
        <FieldMessage error={error} hint={hint} />
      </div>
    )
  },
)
Textarea.displayName = 'Textarea'

interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  label?: string
  error?: string
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, children, className, id, ...props }, ref) => {
    const selectId = id ?? label?.toLowerCase().replace(/\s+/g, '-')

    return (
      <div className="flex flex-col gap-1.5">
        {label && <FieldLabel htmlFor={selectId}>{label}</FieldLabel>}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={error ? true : undefined}
          className={clsx(fieldBase, selectChevron, 'h-9 pl-3 cursor-pointer', fieldBorder(error), className)}
          {...props}
        >
          {children}
        </select>
        <FieldMessage error={error} />
      </div>
    )
  },
)
Select.displayName = 'Select'

// ─── Spinner ──────────────────────────────────────────────────────────────────

export function Spinner({ size = 'md', className }: { size?: 'sm' | 'md' | 'lg'; className?: string }) {
  const sizes = { sm: 'size-3.5 border-[1.5px]', md: 'size-4 border-2', lg: 'size-6 border-2' }
  return (
    <span
      aria-hidden="true"
      className={clsx(
        'inline-block rounded-full border-(--color-border-strong) border-t-(--color-accent) animate-spin',
        sizes[size],
        className,
      )}
    />
  )
}

// ─── Card / Panel ─────────────────────────────────────────────────────────────

export function Card({
  children,
  className,
  padding = true,
  style,
}: {
  children: ReactNode
  className?: string
  padding?: boolean
  style?: React.CSSProperties
}) {
  return (
    <div
      className={clsx(
        'rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card)',
        padding && 'p-4 sm:p-5',
        className,
      )}
      style={style}
    >
      {children}
    </div>
  )
}

/**
 * Card with a titled header row. The standard building block for dashboard
 * sections: title on the left, optional actions on the right, body below.
 */
export function Panel({
  title,
  description,
  icon,
  actions,
  children,
  className,
  bodyClassName,
  flush = false,
}: {
  title: ReactNode
  description?: ReactNode
  icon?: ReactNode
  actions?: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
  /** Remove body padding (for tables and lists that run edge to edge). */
  flush?: boolean
}) {
  return (
    <section
      className={clsx(
        'flex min-w-0 flex-col overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card)',
        className,
      )}
    >
      <header className="flex min-h-12 flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b border-(--color-border) px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {icon && <span className="text-(--color-text-dim) [&_svg]:size-4">{icon}</span>}
          <div className="min-w-0">
            <h2 className="truncate text-sm font-semibold text-(--color-text)">{title}</h2>
            {description && <p className="truncate text-xs text-(--color-text-muted)">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
      </header>
      <div className={clsx('min-h-0 flex-1', !flush && 'p-4', bodyClassName)}>{children}</div>
    </section>
  )
}

// ─── Section header ───────────────────────────────────────────────────────────

export function SectionHeader({
  title,
  description,
  action,
}: {
  title: string
  description?: string
  action?: ReactNode
}) {
  return (
    <div className="mb-4 flex items-start justify-between gap-4">
      <div>
        <h2 className="text-sm font-semibold text-(--color-text)">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-(--color-text-muted)">{description}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  )
}

// ─── Stat card ────────────────────────────────────────────────────────────────

export type Tone = 'neutral' | 'accent' | 'green' | 'yellow' | 'red' | 'blue' | 'purple'

const toneText: Record<Tone, string> = {
  neutral: 'text-(--color-text)',
  accent: 'text-(--color-accent)',
  green: 'text-(--color-green)',
  yellow: 'text-(--color-yellow)',
  red: 'text-(--color-red)',
  blue: 'text-(--color-blue)',
  purple: 'text-(--color-purple)',
}

const toneIconBg: Record<Tone, string> = {
  neutral: 'bg-(--color-surface-2) text-(--color-text-muted)',
  accent: 'bg-(--color-accent-dim) text-(--color-accent)',
  green: 'bg-(--color-green-dim) text-(--color-green)',
  yellow: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  red: 'bg-(--color-red-dim) text-(--color-red)',
  blue: 'bg-(--color-blue-dim) text-(--color-blue)',
  purple: 'bg-(--color-purple)/12 text-(--color-purple)',
}

export function StatCard({
  label,
  value,
  hint,
  icon,
  tone = 'neutral',
  valueTone,
  footer,
  className,
}: {
  label: ReactNode
  value: ReactNode
  hint?: ReactNode
  icon?: ReactNode
  /** Colour of the icon chip. */
  tone?: Tone
  /** Colour of the big number (defaults to normal text). */
  valueTone?: Tone
  footer?: ReactNode
  className?: string
}) {
  return (
    <div
      className={clsx(
        'flex min-w-0 flex-col gap-3 rounded-xl border border-(--color-border) bg-(--color-surface) p-4 shadow-(--shadow-card)',
        className,
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="text-[13px] font-medium text-(--color-text-muted)">{label}</span>
        {icon && (
          <span className={clsx('grid size-8 shrink-0 place-items-center rounded-lg [&_svg]:size-4', toneIconBg[tone])}>
            {icon}
          </span>
        )}
      </div>
      <div className="min-w-0">
        <div className={clsx('truncate text-2xl font-semibold leading-tight tracking-tight', toneText[valueTone ?? 'neutral'])}>
          {value}
        </div>
        {hint && <div className="mt-1 truncate text-xs text-(--color-text-muted)">{hint}</div>}
      </div>
      {footer}
    </div>
  )
}

// ─── Key / value grid ─────────────────────────────────────────────────────────

export function InfoGrid({ items, cols = 2 }: { items: { label: ReactNode; value: ReactNode; mono?: boolean }[]; cols?: 2 | 3 | 4 }) {
  const colClass = { 2: 'grid-cols-2', 3: 'grid-cols-2 sm:grid-cols-3', 4: 'grid-cols-2 sm:grid-cols-4' }[cols]
  return (
    <dl className={clsx('grid gap-x-4 gap-y-3', colClass)}>
      {items.map((it, i) => (
        <div key={i} className="min-w-0">
          <dt className="text-xs text-(--color-text-muted)">{it.label}</dt>
          <dd className={clsx('mt-0.5 truncate text-[13px] font-medium text-(--color-text)', it.mono && 'font-mono text-xs')}>
            {it.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}

// ─── Segmented control (tabs / filter pills) ──────────────────────────────────

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  size = 'md',
  className,
  ariaLabel,
}: {
  value: T
  onChange: (v: T) => void
  options: { value: T; label: ReactNode; count?: number }[]
  size?: 'sm' | 'md'
  className?: string
  ariaLabel?: string
}) {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className={clsx(
        'inline-flex max-w-full items-center gap-0.5 overflow-x-auto rounded-lg border border-(--color-border) bg-(--color-surface-2) p-0.5',
        className,
      )}
    >
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={clsx(
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md font-medium transition-colors',
              size === 'sm' ? 'h-6 px-2 text-xs' : 'h-7 px-2.5 text-[13px]',
              active
                ? 'bg-(--color-surface) text-(--color-text) shadow-(--shadow-card) ring-1 ring-(--color-border)'
                : 'text-(--color-text-muted) hover:text-(--color-text)',
            )}
          >
            {o.label}
            {o.count !== undefined && (
              <span className={clsx('rounded px-1 text-[11px]', active ? 'bg-(--color-surface-2)' : 'text-(--color-text-dim)')}>
                {o.count}
              </span>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ─── Status badge ─────────────────────────────────────────────────────────────

type StatusVariant = 'online' | 'warning' | 'error' | 'muted' | 'blue'

const variantStyles: Record<StatusVariant, { text: string; dot: string; bg: string }> = {
  online:  { dot: 'bg-(--color-green)',  text: 'text-(--color-green)',  bg: 'bg-(--color-green-dim)' },
  warning: { dot: 'bg-(--color-yellow)', text: 'text-(--color-yellow)', bg: 'bg-(--color-yellow-dim)' },
  error:   { dot: 'bg-(--color-red)',    text: 'text-(--color-red)',    bg: 'bg-(--color-red-dim)' },
  blue:    { dot: 'bg-(--color-blue)',   text: 'text-(--color-blue)',   bg: 'bg-(--color-blue-dim)' },
  muted:   { dot: 'bg-(--color-gray)',   text: 'text-(--color-text-muted)', bg: 'bg-(--color-surface-2)' },
}

export function StatusBadge({
  status,
  variant,
  pulse,
}: {
  status: string
  variant?: StatusVariant
  pulse?: boolean
}) {
  const v = variant ?? 'muted'
  const s = variantStyles[v]

  return (
    <span
      data-tone={v}
      className={clsx(
        'inline-flex h-6 shrink-0 items-center gap-1.5 rounded-full px-2 text-[11px] font-semibold tracking-wide',
        s.bg,
        s.text,
      )}
    >
      <span className={clsx('size-1.5 shrink-0 rounded-full', s.dot, pulse && v === 'online' && 'animate-pulse')} />
      {status.replace(/_/g, ' ')}
    </span>
  )
}

export function AgentStatusBadge({ status }: { status: AgentStatus }) {
  return <StatusBadge status={status} variant={agentStatusVariant(status)} pulse={status === 'ONLINE'} />
}

export function CollectorStatusBadge({ status }: { status: CollectorStatus }) {
  return <StatusBadge status={status} variant={collectorStatusVariant(status)} />
}

const severityStyle: Record<LogSeverity, string> = {
  Trace: 'text-(--color-text-dim) bg-(--color-surface-2)',
  Debug: 'text-(--color-blue) bg-(--color-blue-dim)',
  Info: 'text-(--color-accent) bg-(--color-accent-dim)',
  Warning: 'text-(--color-yellow) bg-(--color-yellow-dim)',
  Error: 'text-(--color-red) bg-(--color-red-dim)',
  Critical: 'text-white bg-(--color-red)',
}

export function SeverityBadge({ severity }: { severity: LogSeverity }) {
  return (
    <span
      data-severity={severity}
      className={clsx(
        'inline-flex h-5 min-w-[58px] shrink-0 items-center justify-center rounded px-1.5 text-[10.5px] font-semibold tracking-wide',
        severityStyle[severity] ?? severityStyle.Info,
      )}
    >
      {(severity ?? '').toUpperCase()}
    </span>
  )
}

// ─── Empty / error / loading ──────────────────────────────────────────────────

export function EmptyState({ message, detail, icon, action }: { message: string; detail?: string; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-1 px-6 py-12 text-center">
      <span className="mb-2 grid size-10 place-items-center rounded-full bg-(--color-surface-2) text-(--color-text-dim) [&_svg]:size-5">
        {icon ?? <Inbox />}
      </span>
      <p className="text-sm font-medium text-(--color-text)">{message}</p>
      {detail && <p className="max-w-sm text-[13px] text-(--color-text-muted)">{detail}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  )
}

export function ErrorState({ error, onRetry }: { error: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex items-start gap-3 rounded-lg border border-(--color-red)/30 bg-(--color-red-dim) px-3.5 py-3 text-[13px]"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-(--color-red)" />
      <span className="flex-1 text-(--color-text)">{error}</span>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex shrink-0 items-center gap-1 font-medium text-(--color-red) hover:underline"
        >
          <RotateCw className="size-3.5" />
          Retry
        </button>
      )}
    </div>
  )
}

export function LoadingState({ label = 'Loading...' }: { label?: string }) {
  return (
    <div className="flex items-center justify-center gap-2.5 py-14 text-(--color-text-muted)">
      <Spinner />
      <span className="text-[13px]">{label}</span>
    </div>
  )
}

/** Shimmer placeholder for content that is still loading. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={clsx('animate-pulse rounded-md bg-(--color-surface-2)', className)} />
}

// ─── Tag ──────────────────────────────────────────────────────────────────────

export function Tag({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-5 items-center rounded-md border border-(--color-border) bg-(--color-surface-2) px-1.5 text-[11.5px] font-medium text-(--color-text-muted)">
      {children}
    </span>
  )
}

// ─── Divider ─────────────────────────────────────────────────────────────────

export function Divider({ className }: { className?: string }) {
  return <hr className={clsx('border-(--color-border)', className)} />
}

// ─── KV Row ───────────────────────────────────────────────────────────────────

export function KvRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-(--color-border) py-2 last:border-0">
      <span className="text-[13px] text-(--color-text-muted)">{label}</span>
      <span className="text-right text-[13px] font-medium text-(--color-text)">{value}</span>
    </div>
  )
}

// ─── Toggle ───────────────────────────────────────────────────────────────────

export function Toggle({
  checked,
  onChange,
  disabled,
}: {
  checked: boolean
  onChange: (v: boolean) => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={clsx(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors duration-150',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-(--color-accent)/50',
        'disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-(--color-accent)' : 'bg-(--color-border-strong)',
      )}
    >
      <span
        className={clsx(
          'inline-block size-4 rounded-full bg-white shadow-sm transition-transform duration-150',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

// ─── Confirm dialog ───────────────────────────────────────────────────────────

export function ConfirmDialog({
  title,
  message,
  confirmLabel = 'Confirm',
  onConfirm,
  onCancel,
  danger = false,
}: {
  title: string
  message: string
  confirmLabel?: string
  onConfirm: () => void
  onCancel: () => void
  danger?: boolean
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="atlas-fade-up w-full max-w-sm rounded-xl bg-(--color-surface) p-5 shadow-(--shadow-pop)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3">
          {danger && (
            <span className="grid size-9 shrink-0 place-items-center rounded-full bg-(--color-red-dim) text-(--color-red)">
              <AlertTriangle className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            <h3 id="confirm-title" className="text-[15px] font-semibold text-(--color-text)">{title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-(--color-text-muted)">{message}</p>
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            variant={danger ? 'danger' : 'primary'}
            size="sm"
            onClick={onConfirm}
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  )
}

// ─── Modal shell (for forms) ──────────────────────────────────────────────────

export function Modal({
  title,
  description,
  onClose,
  children,
  footer,
  width = 'max-w-md',
}: {
  title: ReactNode
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  width?: string
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-[2px]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className={clsx('atlas-fade-up flex max-h-[90vh] w-full flex-col rounded-xl bg-(--color-surface) shadow-(--shadow-pop)', width)}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-(--color-border) px-5 py-4">
          <div>
            <h3 className="text-[15px] font-semibold text-(--color-text)">{title}</h3>
            {description && <p className="mt-0.5 text-[13px] text-(--color-text-muted)">{description}</p>}
          </div>
          <IconButton size="sm" aria-label="Close" onClick={onClose}><X /></IconButton>
        </div>
        <div className="overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-(--color-border) px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

// ─── Progress / gauge bar ─────────────────────────────────────────────────────


const barFill = { green: 'bg-(--color-green)', yellow: 'bg-(--color-yellow)', red: 'bg-(--color-red)' }

export function ProgressBar({ value, warn = 70, danger = 90, className }: { value: number; warn?: number; danger?: number; className?: string }) {
  const pct = Math.min(100, Math.max(0, value))
  const tone = levelTone(pct, warn, danger)
  return (
    <div className={clsx('h-1.5 w-full overflow-hidden rounded-full bg-(--color-surface-3)', className)}>
      <div
        data-tone={tone}
        className={clsx('h-full rounded-full transition-[width] duration-500', barFill[tone])}
        style={{ width: `${pct}%` }}
      />
    </div>
  )
}

export function GaugeBar({
  label,
  value,
  unit = '%',
  warn = 70,
  danger = 90,
  detail,
}: {
  label: string
  value: number
  unit?: string
  warn?: number
  danger?: number
  detail?: string
}) {
  const pct = Math.min(100, Math.max(0, value))

  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-[13px] text-(--color-text-muted)">{label}</span>
        <span className="text-[13px] font-semibold text-(--color-text)">
          {pct.toFixed(1)}{unit}
        </span>
      </div>
      <ProgressBar value={pct} warn={warn} danger={danger} />
      {detail && <p className="text-xs text-(--color-text-dim)">{detail}</p>}
    </div>
  )
}

// ─── Sparkline SVG ────────────────────────────────────────────────────────────

let sparkSeq = 0

export function Sparkline({
  values,
  color = 'var(--color-accent)',
  width = 120,
  height = 32,
  fill = true,
}: {
  values: number[]
  color?: string
  width?: number | string
  height?: number
  fill?: boolean
}) {
  const [gid] = useState(() => `spark-${++sparkSeq}`)
  if (values.length < 2) return <span className="text-xs text-(--color-text-dim)">—</span>

  const W = 100
  const max = Math.max(...values, 1)
  const min = Math.min(...values, 0)
  const span = max - min || 1
  const step = W / (values.length - 1)
  const pts = values.map((v, i) => [i * step, height - ((v - min) / span) * (height - 4) - 2] as const)
  const line = pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const area = `${line} L${W},${height} L0,${height} Z`

  return (
    <svg
      width={width}
      height={height}
      viewBox={`0 0 ${W} ${height}`}
      preserveAspectRatio="none"
      className="block overflow-visible"
      aria-hidden="true"
    >
      {fill && (
        <>
          <defs>
            <linearGradient id={gid} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.22" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill={`url(#${gid})`} />
        </>
      )}
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

// ─── Copy button ─────────────────────────────────────────────────────────────

type CopyButtonProps = {
  text: string
  className?: string
  label?: string
  variant?: 'ghost' | 'solid'
  size?: 'xs' | 'sm'
  iconSize?: number
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'onClick'>

export function CopyButton({
  text,
  className,
  label = 'Copy to clipboard',
  variant = 'ghost',
  size = 'sm',
  iconSize = 14,
  ...props
}: CopyButtonProps) {
  const [copied, setCopied] = useState(false)

  const base = 'inline-flex items-center justify-center rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--color-accent)/50'
  const variants: Record<typeof variant, string> = {
    ghost: 'bg-transparent text-(--color-text-dim) hover:text-(--color-text) hover:bg-(--color-surface-2)',
    solid: 'bg-(--color-text) text-(--color-bg) hover:opacity-85',
  }
  const sizes: Record<typeof size, string> = {
    xs: 'h-6 px-1.5 text-[11px]',
    sm: 'h-7 px-2 text-xs',
  }

  const handleCopy = async () => {
    await navigator.clipboard.writeText(text)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-label={label}
      title={copied ? 'Copied' : label}
      className={clsx(base, variants[variant], sizes[size], className)}
      {...props}
    >
      {copied ? <CheckIcon size={iconSize} strokeWidth={2} className="text-(--color-green)" /> : <CopyIcon size={iconSize} strokeWidth={1.75} />}
    </button>
  )
}
