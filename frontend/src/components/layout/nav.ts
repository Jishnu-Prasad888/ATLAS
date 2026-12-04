import {
  LayoutDashboard,
  Server,
  Building2,
  Boxes,
  LineChart,
  ScrollText,
  HeartPulse,
  FileBarChart,
  Sparkles,
  ShieldCheck,
  Users,
  SlidersHorizontal,
  Settings,
  type LucideIcon,
} from 'lucide-react'

// ─── Nav model ────────────────────────────────────────────────────────────────

export interface NavItem {
  path: string
  label: string
  icon: LucideIcon
}

export const NAV = {
  dashboard:     { path: '/',              label: 'Dashboard',     icon: LayoutDashboard },
  agents:        { path: '/agents',        label: 'Agents',        icon: Server },
  organizations: { path: '/organizations', label: 'Organizations', icon: Building2 },
  operations:    { path: '/operations',    label: 'Operations',    icon: Boxes },
  metrics:       { path: '/metrics',       label: 'Metrics',       icon: LineChart },
  logs:          { path: '/logs',          label: 'Logs',          icon: ScrollText },
  health:        { path: '/health',        label: 'Health',        icon: HeartPulse },
  reports:       { path: '/reports',       label: 'Reports',       icon: FileBarChart },
  analyst:       { path: '/ai-analyst',    label: 'AI Analyst',    icon: Sparkles },
  audit:         { path: '/audit',         label: 'Audit log',     icon: ShieldCheck },
  users:         { path: '/users',         label: 'Users',         icon: Users },
  config:        { path: '/config',        label: 'Configuration', icon: SlidersHorizontal },
  settings:      { path: '/settings',      label: 'Settings',      icon: Settings },
} satisfies Record<string, NavItem>

/** Page titles for the top bar, keyed by route. */
export const ROUTE_TITLES: Record<string, string> = {
  ...Object.fromEntries(Object.values(NAV).map((n) => [n.path, n.label])),
  '/ai-workbench': 'AI Workbench',
  '/forbidden': 'Access denied',
  '/awaiting-approval': 'Awaiting approval',
}

