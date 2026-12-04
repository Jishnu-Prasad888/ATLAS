import { useEffect } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { clsx } from 'clsx'
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react'
import { NAV, type NavItem } from './nav'
import { useAuthStore } from '@/store/authStore'
import { useUiStore } from '@/store/uiStore'
import { useFleetHealth } from '@/hooks'
import { AtlasMark } from '@/components/common'

interface NavGroup {
  label?: string
  items: NavItem[]
}

function useNavGroups(): NavGroup[] {
  const { isAdmin, isModerator, isGuest } = useAuthStore()

  if (isGuest) {
    return [{ items: [NAV.dashboard, NAV.agents, NAV.organizations] }]
  }

  const groups: NavGroup[] = [
    { items: [NAV.dashboard, NAV.agents, NAV.organizations] },
    { label: 'Observe', items: [NAV.metrics, NAV.logs, NAV.health, NAV.reports] },
  ]

  if (isAdmin || isModerator) {
    groups.push({ label: 'Operate', items: [NAV.operations, NAV.analyst] })
  } else {
    groups[1].items.push(NAV.analyst)
  }

  if (isAdmin) {
    groups.push({ label: 'Administration', items: [NAV.audit, NAV.users, NAV.config] })
  } else if (isModerator) {
    groups.push({ label: 'Administration', items: [NAV.audit] })
  }

  return groups
}

// ─── Sidebar ──────────────────────────────────────────────────────────────────

export function Sidebar({ mobileOpen, onMobileClose }: { mobileOpen: boolean; onMobileClose: () => void }) {
  const { isGuest } = useAuthStore()
  const { sidebarCollapsed, toggleSidebar } = useUiStore()
  const location = useLocation()
  const groups = useNavGroups()

  // Close the mobile drawer whenever the route changes.
  useEffect(() => {
    onMobileClose()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.pathname])

  // The mobile drawer is always shown expanded.
  const collapsed = sidebarCollapsed && !mobileOpen

  return (
    <>
      <div
        className={clsx(
          'fixed inset-0 z-40 bg-black/50 transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onMobileClose}
        aria-hidden="true"
      />

      <aside
        className={clsx(
          'fixed inset-y-0 left-0 z-50 flex flex-col border-r border-(--color-border) bg-(--color-surface)',
          'transition-[width,transform] duration-200 ease-out',
          collapsed ? 'w-16' : 'w-60',
          mobileOpen ? 'translate-x-0 shadow-(--shadow-pop)' : '-translate-x-full lg:translate-x-0',
        )}
        aria-label="Sidebar"
      >
        {/* Brand */}
        <div className={clsx('flex h-14 shrink-0 items-center border-b border-(--color-border)', collapsed ? 'justify-center' : 'gap-2.5 px-4')}>
          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-(--color-accent-dim) text-(--color-accent)">
            <AtlasMark size={18} />
          </span>
          {!collapsed && (
            <div className="min-w-0 leading-tight">
              <div className="text-[15px] font-semibold tracking-tight text-(--color-text)">ATLAS</div>
              <div className="truncate text-[11px] text-(--color-text-dim)">Fleet control plane</div>
            </div>
          )}
        </div>

        {!collapsed && <FleetSummary />}

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 py-3" aria-label="Primary">
          {groups.map((g, i) => (
            <div key={g.label ?? i} className={clsx(i > 0 && 'mt-5')}>
              {g.label && (collapsed
                ? <div className="mx-auto mb-2 h-px w-6 bg-(--color-border)" aria-hidden="true" />
                : <div className="mb-1.5 px-2.5 text-[11px] font-medium text-(--color-text-dim)">{g.label}</div>
              )}
              <ul className="space-y-0.5">
                {g.items.map((item) => (
                  <NavRow key={item.path} item={item} collapsed={collapsed} />
                ))}
              </ul>
            </div>
          ))}
        </nav>

        {/* Footer */}
        <div className="shrink-0 space-y-0.5 border-t border-(--color-border) px-2.5 py-2.5">
          {!isGuest && (
            <ul>
              <NavRow item={NAV.settings} collapsed={collapsed} />
            </ul>
          )}
          <button
            type="button"
            onClick={toggleSidebar}
            className={clsx(
              'hidden h-9 w-full items-center rounded-lg text-[13px] text-(--color-text-muted) transition-colors hover:bg-(--color-surface-2) hover:text-(--color-text) lg:flex',
              collapsed ? 'justify-center' : 'gap-3 px-2.5',
            )}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            aria-expanded={!collapsed}
          >
            {collapsed ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>
    </>
  )
}

// ─── Fleet summary card ───────────────────────────────────────────────────────

function FleetSummary() {
  const { data: health } = useFleetHealth()
  if (!health) return null

  const total = health.agents.total ?? 0
  const online = health.agents.online ?? 0
  const degraded = health.agents.degraded ?? 0
  const offline = health.agents.offline ?? Math.max(0, total - online - degraded)
  const pct = (n: number) => (total > 0 ? (n / total) * 100 : 0)

  const status =
    total === 0 ? { label: 'No agents registered', cls: 'text-(--color-text-muted)' }
    : online === 0 ? { label: 'Fleet offline', cls: 'text-(--color-red)' }
    : degraded > 0 || offline > 0 ? { label: 'Needs attention', cls: 'text-(--color-yellow)' }
    : { label: 'All systems healthy', cls: 'text-(--color-green)' }

  return (
    <div className="shrink-0 px-3 pt-3" role="status" aria-label={`${online} of ${total} agents online`}>
      <div className="rounded-lg border border-(--color-border) bg-(--color-surface-2) p-3">
        <div className="flex items-baseline justify-between">
          <span className="text-xs text-(--color-text-muted)">Fleet</span>
          <span className="text-xs font-semibold text-(--color-text)">
            {online}<span className="font-normal text-(--color-text-dim)"> / {total} online</span>
          </span>
        </div>
        <div className="mt-2 flex h-1.5 gap-px overflow-hidden rounded-full bg-(--color-surface-3)">
          <div className="bg-(--color-green) transition-[width] duration-500" style={{ width: `${pct(online)}%` }} />
          <div className="bg-(--color-yellow) transition-[width] duration-500" style={{ width: `${pct(degraded)}%` }} />
          <div className="bg-(--color-red) transition-[width] duration-500" style={{ width: `${pct(offline)}%` }} />
        </div>
        <div className={clsx('mt-2 text-xs font-medium', status.cls)}>{status.label}</div>
      </div>
    </div>
  )
}

// ─── Nav row ──────────────────────────────────────────────────────────────────

function NavRow({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const Icon = item.icon
  return (
    <li>
      <NavLink
        to={item.path}
        end={item.path === '/'}
        aria-label={collapsed ? item.label : undefined}
        title={collapsed ? item.label : undefined}
        className={({ isActive }) =>
          clsx(
            'group relative flex h-9 items-center rounded-lg text-[13px] font-medium transition-colors',
            collapsed ? 'justify-center' : 'gap-3 px-2.5',
            isActive
              ? 'bg-(--color-surface-2) text-(--color-text)'
              : 'text-(--color-text-muted) hover:bg-(--color-surface-2) hover:text-(--color-text)',
          )
        }
      >
        {({ isActive }) => (
          <>
            {isActive && (
              <span aria-hidden="true" className="absolute -left-2.5 inset-y-1.5 w-[3px] rounded-r-full bg-(--color-accent)" />
            )}
            <Icon
              className={clsx('size-[17px] shrink-0', isActive ? 'text-(--color-accent)' : 'text-(--color-text-dim) group-hover:text-(--color-text-muted)')}
              strokeWidth={1.8}
            />
            {!collapsed && <span className="truncate">{item.label}</span>}
          </>
        )}
      </NavLink>
    </li>
  )
}
