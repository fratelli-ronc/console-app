import { Plus } from 'lucide-react'
import { FilledButton } from './FilledButton'
import { HoverCard, HoverCardContent, HoverCardTrigger } from './HoverCard'

interface PageHeaderProps {
  title: string
  subtitle?: string
  // Inline content (e.g. filters) laid out right after the title, wrapping
  // onto extra lines when the window is narrow.
  children?: React.ReactNode
  newLabel?: string
  trailing?: React.JSX.Element
  onNewClick?: () => void
  newDisabled?: boolean
  // When the new button is disabled, hovering it reveals this text in a
  // popover explaining why.
  newDisabledReason?: string
}

export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  children,
  newLabel,
  trailing,
  onNewClick,
  newDisabled = false,
  newDisabledReason,
}) => {
  const newButton = newLabel ? (
    <FilledButton
      type="button"
      disabled={newDisabled}
      onClick={onNewClick}
      className="inline-flex items-center gap-2"
    >
      <Plus size={16} />
      {newLabel}
    </FilledButton>
  ) : null

  return (
    <div className="flex items-start justify-between gap-4">
      <div className="flex flex-1 min-w-0 flex-wrap items-center gap-x-4 gap-y-3">
        <div className="min-h-10 flex flex-col justify-center">
          <h1 className="text-xl font-bold text-foreground">{title}</h1>

          {subtitle && (
            <p className="text-sm text-muted-foreground mt-0.5">{subtitle}</p>
          )}
        </div>

        {children}
      </div>

      <div className="flex shrink-0 items-center gap-4">
        {trailing}

        {newButton &&
          (newDisabled && newDisabledReason ? (
            <HoverCard openDelay={100}>
              <HoverCardTrigger asChild>
                <span className="inline-flex cursor-not-allowed">
                  {newButton}
                </span>
              </HoverCardTrigger>
              <HoverCardContent className="w-auto max-w-xs p-3">
                <p className="text-xs text-muted-foreground">
                  {newDisabledReason}
                </p>
              </HoverCardContent>
            </HoverCard>
          ) : (
            newButton
          ))}
      </div>
    </div>
  )
}
