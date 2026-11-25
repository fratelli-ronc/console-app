import { useEffect, useState } from 'react'
import type { RefObject } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowLeft, ChevronRight, PanelLeft } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useSidebarStore } from '@/store'

const ROUTE_LABELS: Record<string, string> = {
  activity: 'Attività',
  deploy: 'Deploy',
  new: 'Nuovo',
  profilation: 'Profilazione',
  resources: 'Risorse',
  servers: 'Server',
  'server-tree': 'Alberatura',
  services: 'Servizi',
  settings: 'Impostazioni',
  groups: 'Gruppi',
  'group-tags': 'Tag Gruppi',
  stations: 'Stazioni',
  'station-tags': 'Tag Stazioni',
  test: 'Test',
  users: 'Utenti',
  variables: 'Variabili',
}

function isStaticSegment(seg: string): boolean {
  return seg in ROUTE_LABELS
}

type RouteState = Record<string, string> | null

interface Crumb {
  label: string
  href: string
  navigable: boolean
}

function resolveDynamicLabel(
  parentSegment: string,
  state: RouteState,
  fallback: string,
): string {
  switch (parentSegment) {
    case 'servers':
      return state?.serverName ?? fallback
    case 'users':
      return state?.name ? `Modifica ${state.name}` : fallback
    case 'stations':
      return state?.name ? `Modifica ${state.name}` : fallback
    case 'groups':
      return state?.name ? `Modifica ${state.name}` : fallback
    default:
      return fallback
  }
}

function buildCrumbs(segments: string[], state: RouteState): Crumb[] {
  return segments.map((seg, i) => ({
    label: isStaticSegment(seg)
      ? ROUTE_LABELS[seg]
      : resolveDynamicLabel(segments[i - 1] ?? '', state, seg),
    href: '/' + segments.slice(0, i + 1).join('/'),
    navigable: isStaticSegment(seg),
  }))
}

function resolveParentHref(crumbs: Crumb[]): string | null {
  if (crumbs.length === 0) return null
  for (let i = crumbs.length - 2; i >= 0; i--) {
    if (crumbs[i].navigable) return crumbs[i].href
  }
  return '/'
}

interface AppHeaderProps {
  scrollContainer?: RefObject<HTMLElement | null>
}

export const AppHeader: React.FC<AppHeaderProps> = ({ scrollContainer }) => {
  const location = useLocation()
  const navigate = useNavigate()
  const sidebarCollapsed = useSidebarStore((s) => s.collapsed)
  const toggleSidebar = useSidebarStore((s) => s.toggleCollapsed)

  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const el = scrollContainer?.current ?? window
    const onScroll = () => {
      const top =
        el instanceof Window ? el.scrollY : (el as HTMLElement).scrollTop
      setScrolled(top > 0)
    }
    el.addEventListener('scroll', onScroll, { passive: true })
    return () => el.removeEventListener('scroll', onScroll)
  }, [scrollContainer])

  const segments = location.pathname.split('/').filter(Boolean)
  const crumbs = buildCrumbs(segments, location.state as RouteState)
  const isRoot = crumbs.length === 0
  const parentHref = resolveParentHref(crumbs)

  return (
    <header
      data-tauri-drag-region
      className={cn(
        'sticky top-0 z-40 flex h-14 shrink-0 items-center bg-background px-3 border-b transition-colors gap-2',
        scrolled ? 'border-border shadow-md' : 'border-transparent',
      )}
    >
      <button
        onClick={toggleSidebar}
        title={sidebarCollapsed ? 'Espandi menu (⌘B)' : 'Comprimi menu (⌘B)'}
        aria-label={sidebarCollapsed ? 'Espandi menu' : 'Comprimi menu'}
        className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
      >
        <PanelLeft size={18} />
      </button>

      {parentHref !== null && (
        <button
          onClick={() => navigate(parentHref)}
          className="shrink-0 flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:bg-accent hover:text-foreground transition-colors cursor-pointer"
        >
          <ArrowLeft size={18} />
        </button>
      )}

      <nav className="flex items-center gap-1 text-sm relative top-px">
        {isRoot ? (
          <span className="font-semibold text-foreground">Dashboard</span>
        ) : (
          <>
            <Link
              to="/"
              className="text-muted-foreground hover:text-foreground hover:underline underline-offset-2 transition-colors leading-3.5"
            >
              Dashboard
            </Link>

            {crumbs.map((crumb, i) => (
              <span key={crumb.href} className="flex items-center gap-1">
                <ChevronRight size={14} className="text-muted-foreground/40" />
                {i === crumbs.length - 1 ? (
                  <span className="font-semibold text-foreground leading-3.5">
                    {crumb.label}
                  </span>
                ) : crumb.navigable ? (
                  <Link
                    to={crumb.href}
                    className="text-muted-foreground hover:text-foreground hover:underline underline-offset-2 transition-colors leading-3.5"
                  >
                    {crumb.label}
                  </Link>
                ) : (
                  <span className="text-foreground/50 leading-3.5">
                    {crumb.label}
                  </span>
                )}
              </span>
            ))}
          </>
        )}
      </nav>
    </header>
  )
}
