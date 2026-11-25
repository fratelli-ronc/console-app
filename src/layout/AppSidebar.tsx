import { type ReactNode, useEffect, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  Settings,
  ChevronDown,
  ChevronRight,
  LogOut,
  Server,
  Container,
  Rocket,
  UserCog,
  Network,
  Radio,
  Boxes,
  Variable,
  History,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { clearToken, clearRefreshToken } from '@/client/tokenStore'
import { useSidebarStore, useUserStore } from '@/store'
import { logout } from '@/client'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components'

interface NavChild {
  label: string
  href: string
}

interface NavItem {
  label: string
  href?: string
  icon: ReactNode
  children?: NavChild[]
}

interface NavSection {
  title: string
  items: NavItem[]
}

const navSections: NavSection[] = [
  {
    title: 'Menu',
    items: [
      { label: 'Dashboard', href: '/', icon: <LayoutDashboard size={20} /> },
      { label: 'Stazioni', href: '/stations', icon: <Radio size={20} /> },
      { label: 'Gruppi', href: '/groups', icon: <Boxes size={20} /> },
      { label: 'Variabili', href: '/variables', icon: <Variable size={20} /> },
      { label: 'Deploy', href: '/deploy', icon: <Rocket size={20} /> },
      { label: 'Attività', href: '/activity', icon: <History size={20} /> },
    ],
  },
  {
    title: 'Infrastruttura',
    items: [
      {
        label: 'Server',
        href: '/servers',
        icon: <Server size={20} />,
      },
      {
        label: 'Servizi',
        href: '/services',
        icon: <Container size={20} />,
      },
      {
        label: 'Alberatura',
        href: '/server-tree',
        icon: <Network size={20} />,
      },
    ],
  },
  {
    title: 'Amministrazione',
    items: [
      { label: 'Utenti', href: '/users', icon: <Users size={20} /> },
      {
        label: 'Profilazione',
        href: '/profilation',
        icon: <UserCog size={20} />,
      },
    ],
  },
  {
    title: 'Altro',
    items: [
      {
        label: 'Impostazioni',
        href: '/settings',
        icon: <Settings size={20} />,
      },
    ],
  },
]

// Shows the label as a tooltip only while the sidebar is collapsed, since the
// label is otherwise visible next to the icon.
const CollapsedTooltip: React.FC<{
  collapsed: boolean
  label: string
  children: ReactNode
}> = ({ collapsed, label, children }) => {
  if (!collapsed) return <>{children}</>

  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side="right">{label}</TooltipContent>
    </Tooltip>
  )
}

export const AppSidebar: React.FC = () => {
  const location = useLocation()
  const navigate = useNavigate()
  const user = useUserStore((s) => s.user)
  const collapsed = useSidebarStore((s) => s.collapsed)
  const setCollapsed = useSidebarStore((s) => s.setCollapsed)
  const toggleCollapsed = useSidebarStore((s) => s.toggleCollapsed)

  const [openSubmenus, setOpenSubmenus] = useState<Set<string>>(new Set())

  // Cmd/Ctrl+B toggles the sidebar.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key.toLowerCase() === 'b' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        toggleCollapsed()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [toggleCollapsed])

  async function handleLogout() {
    await logout()
    await Promise.all([clearToken(), clearRefreshToken()])
    navigate('/auth', { replace: true })
  }

  function toggleSubmenu(label: string) {
    // Submenus can't be shown in icon-only mode: expand first, then open.
    if (collapsed) {
      setCollapsed(false)
      setOpenSubmenus((prev) => new Set(prev).add(label))
      return
    }
    setOpenSubmenus((prev) => {
      const next = new Set(prev)
      next.has(label) ? next.delete(label) : next.add(label)
      return next
    })
  }

  const isActive = (href: string) =>
    href === '/' ? location.pathname === href : location.pathname.includes(href)

  return (
    <TooltipProvider delayDuration={200}>
      <aside
        className={cn(
          'fixed left-0 top-0 z-50 h-screen flex flex-col overflow-hidden bg-sidebar border-r border-sidebar-border transition-[width] duration-300',
          collapsed
            ? 'w-(--sidebar-width-collapsed)'
            : 'w-(--sidebar-width)',
        )}
      >
        {/* Logo */}
        <div
          data-tauri-drag-region
          className={cn(
            'h-14 flex shrink-0 items-center',
            collapsed ? 'justify-center' : 'px-4',
          )}
        >
          <div className={cn('relative h-9 w-9 shrink-0', !collapsed && 'mr-3')}>
            <img
              draggable={false}
              src="/logo-verde-castoro-ronc.png"
              alt="logo"
              className="w-full h-full"
            />
          </div>

          {!collapsed && (
            <span className="whitespace-nowrap text-base text-sidebar-foreground">
              <span className="font-bold">Ronc</span>
              <span className="ml-1">Console</span>
            </span>
          )}
        </div>

        {/* Nav */}
        <nav
          className={cn(
            'flex-1 overflow-y-auto overflow-x-hidden py-4 px-2',
            collapsed ? 'space-y-3' : 'space-y-6',
          )}
        >
          {navSections.map((section, sectionIndex) => (
            <div key={section.title}>
              {collapsed ? (
                sectionIndex > 0 && (
                  <div className="mx-3 mb-3 border-t border-sidebar-border" />
                )
              ) : (
                <p className="px-3 mb-2 whitespace-nowrap text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/50">
                  {section.title}
                </p>
              )}

              <ul className="space-y-1">
                {section.items.map((item) => {
                  const hasChildren = !!item.children?.length
                  const isOpen = !collapsed && openSubmenus.has(item.label)
                  const active = item.href ? isActive(item.href) : false

                  return (
                    <li key={item.label}>
                      <CollapsedTooltip collapsed={collapsed} label={item.label}>
                        {hasChildren ? (
                          <button
                            onClick={() => toggleSubmenu(item.label)}
                            aria-label={item.label}
                            className={cn(
                              'w-full flex items-center rounded-md py-3 text-sm font-medium transition-colors cursor-pointer',
                              'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                              collapsed ? 'justify-center' : 'px-3',
                            )}
                          >
                            <span className="shrink-0">{item.icon}</span>

                            {!collapsed && (
                              <>
                                <span className="ml-3 flex-1 whitespace-nowrap text-left">
                                  {item.label}
                                </span>

                                {isOpen ? (
                                  <ChevronDown size={16} />
                                ) : (
                                  <ChevronRight size={16} />
                                )}
                              </>
                            )}
                          </button>
                        ) : (
                          <Link
                            draggable={false}
                            to={item.href ?? '#'}
                            aria-label={item.label}
                            className={cn(
                              'flex items-center rounded-md py-3 text-sm font-medium transition-colors',
                              collapsed ? 'justify-center' : 'px-3',
                              active
                                ? 'bg-sidebar-primary text-sidebar-primary-foreground'
                                : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                            )}
                          >
                            <span className="shrink-0">{item.icon}</span>

                            {!collapsed && (
                              <span className="ml-3 whitespace-nowrap">
                                {item.label}
                              </span>
                            )}
                          </Link>
                        )}
                      </CollapsedTooltip>

                      {hasChildren && isOpen && (
                        <ul className="mt-1 ml-9 space-y-1 border-l border-sidebar-border pl-3">
                          {item.children!.map((child) => (
                            <li key={child.href}>
                              <Link
                                draggable={false}
                                to={child.href}
                                className={cn(
                                  'block rounded-md px-3 py-1.5 text-sm transition-colors',
                                  isActive(child.href)
                                    ? 'text-sidebar-primary font-medium'
                                    : 'text-sidebar-foreground/70 hover:text-sidebar-foreground',
                                )}
                              >
                                {child.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  )
                })}
              </ul>
            </div>
          ))}
        </nav>

        {/* User + Logout */}
        <div className="shrink-0 border-t border-sidebar-border p-3">
          {user ? (
            <div
              className={cn(
                'flex items-center',
                collapsed ? 'flex-col gap-2' : 'gap-3',
              )}
            >
              <CollapsedTooltip collapsed={collapsed} label={user.name}>
                <img
                  draggable={false}
                  src={user.avatar}
                  alt={user.name}
                  className="h-9 w-9 rounded-md object-cover shrink-0"
                />
              </CollapsedTooltip>

              {!collapsed && (
                <div className="flex-1 min-w-0 leading-tight">
                  <p className="text-sm font-medium text-sidebar-foreground truncate">
                    {user.name}
                  </p>
                  <p className="text-xs text-sidebar-foreground/50 truncate">
                    {user.email}
                  </p>
                </div>
              )}

              <CollapsedTooltip collapsed={collapsed} label="Logout">
                <button
                  onClick={handleLogout}
                  title={collapsed ? undefined : 'Logout'}
                  aria-label="Logout"
                  className="shrink-0 rounded-md p-1.5 text-sidebar-foreground/50 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors cursor-pointer"
                >
                  <LogOut size={16} />
                </button>
              </CollapsedTooltip>
            </div>
          ) : (
            <CollapsedTooltip collapsed={collapsed} label="Logout">
              <button
                onClick={handleLogout}
                aria-label="Logout"
                className={cn(
                  'w-full flex items-center rounded-md py-3 text-sm font-medium transition-colors cursor-pointer',
                  'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  collapsed ? 'justify-center' : 'px-3',
                )}
              >
                <LogOut size={20} />
                {!collapsed && <span className="ml-3">Logout</span>}
              </button>
            </CollapsedTooltip>
          )}
        </div>
      </aside>
    </TooltipProvider>
  )
}
