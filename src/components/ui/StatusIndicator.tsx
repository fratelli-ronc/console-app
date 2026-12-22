import { cn } from '@/lib/utils'

export const Spinner: React.FC<{ className?: string }> = ({ className }) => (
  <span
    className={cn(
      'inline-block rounded-full border-2 border-current/25 border-t-current animate-spin',
      className,
    )}
  />
)

const RUN_SPINNER_COLORS = {
  secondary: { ring: 'border-secondary/25 border-t-secondary', fill: 'bg-secondary' },
  muted: {
    ring: 'border-muted-foreground/25 border-t-muted-foreground',
    fill: 'bg-muted-foreground',
  },
} as const

export type RunSpinnerColor = keyof typeof RUN_SPINNER_COLORS

export const RunSpinner: React.FC<{
  className?: string
  color?: RunSpinnerColor
}> = ({ className, color = 'secondary' }) => {
  const { ring, fill } = RUN_SPINNER_COLORS[color]
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span className={cn('absolute inset-0 rounded-full border-2 animate-spin', ring)} />
      <span className={cn('absolute inset-0.75 rounded-full', fill)} />
    </span>
  )
}

const STATUS_DOT_COLORS = {
  success: { ring: 'border-green-500/25', fill: 'bg-green-500' },
  failed: { ring: 'border-destructive/25', fill: 'bg-destructive' },
  warning: { ring: 'border-secondary/25', fill: 'bg-secondary' },
} as const

export const StatusDot: React.FC<{
  className?: string
  variant: keyof typeof STATUS_DOT_COLORS
}> = ({ className, variant }) => {
  const { ring, fill } = STATUS_DOT_COLORS[variant]
  return (
    <span className={cn('relative inline-flex shrink-0', className)}>
      <span className={cn('absolute inset-0 rounded-full border-2', ring)} />
      <span className={cn('absolute inset-0.75 rounded-full', fill)} />
    </span>
  )
}
