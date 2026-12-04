import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { clsx } from 'clsx'
import {
  Menu,
  Moon,
  Sun,
  LogOut,
  Settings as SettingsIcon,
  ChevronDown,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  Info,
  X,
} from 'lucide-react'
import { Sidebar } from './Sidebar'
import { ROUTE_TITLES } from './nav'
import { useUiStore } from '@/store/uiStore'
import type { Notification } from '@/store/uiStore'
import { useAuthStore } from '@/store/authStore'
import { AtlasAiPanel } from '@/components/atlasAi'
import { useAtlasAiStore } from '@/store/atlasAiStore'
import { IconButton } from '@/components/common'
import { authApi } from '@/api'
import { wsClient } from '@/ws/client'

export function AppLayout({ children }: { children: ReactNode }) {
  const { sidebarCollapsed } = useUiStore()
  const { open: aiOpen, panelWidth } = useAtlasAiStore()
  const [mobileNav, setMobileNav] = useState(false)
  const closeMobileNav = useCallback(() => setMobileNav(false), [])

  return (
    <div className="min-h-screen bg-(--color-bg)">
      <Sidebar mobileOpen={mobileNav} onMobileClose={closeMobileNav} />
      <div
        className={clsx(
          'flex min-h-screen min-w-0 flex-col transition-[padding-left] duration-200 ease-out',
          sidebarCollapsed ? 'lg:pl-16' : 'lg:pl-60',
        )}
        style={aiOpen ? { paddingRight: panelWidth } : undefined}
      >
        <TopBar onMenu={() => setMobileNav(true)} />
        <main className="mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          <div className="page-stack">{children}</div>
        </main>
      </div>
      <NotificationStack />
      <AtlasAiPanel />
    </div>
  )
}

// ─── Top bar ──────────────────────────────────────────────────────────────────

function TopBar({ onMenu }: { onMenu: () => void }) {
  const { pathname } = useLocation()
  const { theme, setTheme, wsConnected } = useUiStore()
  const title = ROUTE_TITLES[pathname] ?? ''

  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-(--color-border) bg-(--color-bg)/85 px-4 backdrop-blur-md sm:px-6 lg:px-8">
      <IconButton className="lg:hidden" aria-label="Open navigation" onClick={onMenu}>
        <Menu />
      </IconButton>

      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-[13px]">
        <span className="hidden text-(--color-text-dim) sm:inline">ATLAS</span>
        {title && <span className="hidden text-(--color-text-dim) sm:inline">/</span>}
        <span className="truncate font-medium text-(--color-text)">{title}</span>
      </nav>

      <div className="ml-auto flex items-center gap-1.5">
        <span
          className={clsx(
            'mr-1 hidden h-7 items-center gap-2 rounded-full border px-2.5 text-xs font-medium sm:inline-flex',
            wsConnected
              ? 'border-(--color-green)/25 bg-(--color-green-dim) text-(--color-green)'
              : 'border-(--color-border) bg-(--color-surface) text-(--color-text-muted)',
          )}
          role="status"
          title={wsConnected ? 'Receiving live updates over WebSocket' : 'Live stream disconnected; data refreshes on an interval'}
        >
          <span className={clsx('live-dot', !wsConnected && 'is-off')} style={{ width: 6, height: 6 }} />
          {wsConnected ? 'Live' : 'Polling'}
        </span>

        <IconButton
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
          onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
        >
          {theme === 'dark' ? <Sun /> : <Moon />}
        </IconButton>

        <UserMenu />
      </div>
    </header>
  )
}

function UserMenu() {
  const { user, refreshToken, logout, isGuest } = useAuthStore()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const handleLogout = async () => {
    try {
      if (refreshToken) await authApi.logout(refreshToken)
    } catch { /* best-effort */ }
    wsClient.destroy()
    logout()
    navigate('/login', { replace: true })
  }

  if (!user) return null
  const initials = user.username.slice(0, 2).toUpperCase()

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 items-center gap-2 rounded-lg pl-1 pr-2 transition-colors hover:bg-(--color-surface-2)"
        aria-haspopup="menu"
        aria-expanded={open}
      >
        <span className="grid size-7 place-items-center rounded-full bg-(--color-accent-dim) text-[11px] font-semibold text-(--color-accent)">
          {initials}
        </span>
        <span className="hidden text-left leading-tight md:block">
          <span className="block text-[13px] font-medium text-(--color-text)">{user.username}</span>
          <span className="block text-[11px] capitalize text-(--color-text-dim)">{user.role}</span>
        </span>
        <ChevronDown className="hidden size-3.5 text-(--color-text-dim) md:block" />
      </button>

      {open && (
        <div
          role="menu"
          className="atlas-fade-up absolute right-0 top-full z-50 mt-1.5 w-56 rounded-xl bg-(--color-surface) p-1.5 shadow-(--shadow-pop)"
        >
          <div className="px-2.5 py-2">
            <div className="truncate text-[13px] font-medium text-(--color-text)">{user.username}</div>
            <div className="text-xs capitalize text-(--color-text-muted)">{user.role}</div>
          </div>
          <div className="my-1 h-px bg-(--color-border)" />
          {!isGuest && (
            <MenuItem icon={<SettingsIcon />} onClick={() => { setOpen(false); navigate('/settings') }}>
              Settings
            </MenuItem>
          )}
          <MenuItem icon={<LogOut />} onClick={handleLogout} danger>
            Sign out
          </MenuItem>
        </div>
      )}
    </div>
  )
}

function MenuItem({ icon, children, onClick, danger }: { icon: ReactNode; children: ReactNode; onClick: () => void; danger?: boolean }) {
  return (
    <button
      type="button"
      role="menuitem"
      onClick={onClick}
      className={clsx(
        'flex h-8 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors [&_svg]:size-4',
        danger
          ? 'text-(--color-red) hover:bg-(--color-red-dim)'
          : 'text-(--color-text) hover:bg-(--color-surface-2)',
      )}
    >
      {icon}
      {children}
    </button>
  )
}

// ─── Toasts ───────────────────────────────────────────────────────────────────

function NotificationStack() {
  const { notifications, removeNotification } = useUiStore()

  if (notifications.length === 0) return null

  return (
    <div
      className="fixed bottom-4 right-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2"
      aria-live="polite"
      aria-atomic="false"
    >
      {notifications.map((n) => (
        <NotificationToast key={n.id} notification={n} onDismiss={() => removeNotification(n.id)} />
      ))}
    </div>
  )
}

const toastIcon = {
  success: <CheckCircle2 className="text-(--color-green)" />,
  error: <XCircle className="text-(--color-red)" />,
  warning: <AlertTriangle className="text-(--color-yellow)" />,
  info: <Info className="text-(--color-blue)" />,
}

function NotificationToast({
  notification,
  onDismiss,
}: {
  notification: Notification
  onDismiss: () => void
}) {
  return (
    <div className="atlas-fade-up flex items-start gap-3 rounded-xl bg-(--color-surface) px-3.5 py-3 shadow-(--shadow-pop)">
      <span className="mt-px shrink-0 [&_svg]:size-[18px]">{toastIcon[notification.type]}</span>
      <div className="min-w-0 flex-1">
        <p className="text-[13px] font-medium text-(--color-text)">{notification.title}</p>
        {notification.message && (
          <p className="mt-0.5 break-words text-[13px] text-(--color-text-muted)">{notification.message}</p>
        )}
      </div>
      <button
        onClick={onDismiss}
        className="shrink-0 rounded p-0.5 text-(--color-text-dim) transition-colors hover:text-(--color-text)"
        aria-label="Dismiss"
      >
        <X className="size-4" />
      </button>
    </div>
  )
}

// ─── Page header ──────────────────────────────────────────────────────────────

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        <h1 className="text-[22px] font-semibold leading-tight tracking-tight text-(--color-text)">{title}</h1>
        {subtitle && <p className="mt-1 text-[13px] text-(--color-text-muted)">{subtitle}</p>}
      </div>
      {actions && (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">{actions}</div>
      )}
    </div>
  )
}
