import { useState, useMemo, useCallback, useRef, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { clsx } from 'clsx'
import { Download, RefreshCw, Search, X, XCircle, ShieldCheck, CheckCircle2 } from 'lucide-react'
import { useAudit, usePersistedState } from '@/hooks'
import { buildAuditExportUrl } from '@/api/telemetry'
import { useAuthStore } from '@/store/authStore'
import { useUiStore } from '@/store/uiStore'
import { PageHeader } from '@/components/layout/AppLayout'
import {
  LoadingState,
  EmptyState,
  ErrorState,
  Button,
  IconButton,
  CopyButton,
} from '@/components/common'
import { selectChevron } from '@/components/common/styles'
import { downloadFile, formatTimestamp, timeAgo } from '@/utils'
import type { AuditLog } from '@/types'

// ─── Constants ────────────────────────────────────────────────────────────────

const RESOURCES = ['agents', 'users', 'auth', 'logs', 'config', 'metrics']

const ACTIONS = [
  'LOGIN', 'LOGOUT', 'PASSWORD_CHANGE', 'PASSWORD_RECOVERY',
  'USER_CREATE', 'USER_UPDATE', 'USER_DELETE', 'USER_ROLE_ASSIGN',
  'AGENT_REGISTER', 'AGENT_REMOVE', 'AGENT_RENAME', 'AGENT_REGEN_ID',
  'AGENT_ENABLE', 'AGENT_DISABLE', 'LOG_CLEAR', 'CONFIG_SET',
  'CONFIG_UPDATE', 'CONFIG_DELETE', 'RETENTION_UPDATE',
  'AGENT_KILL_PROCESS', 'AGENT_KILL_PROCESS_RESULT',
]

type ActionTone = 'blue' | 'green' | 'red' | 'yellow' | 'purple' | 'muted'

const ACTION_TONE: Record<string, ActionTone> = {
  LOGIN: 'blue', LOGOUT: 'muted', PASSWORD_CHANGE: 'blue', PASSWORD_RECOVERY: 'blue',
  USER_CREATE: 'green', USER_UPDATE: 'green', USER_DELETE: 'red', USER_ROLE_ASSIGN: 'purple',
  AGENT_REGISTER: 'green', AGENT_REMOVE: 'red', AGENT_RENAME: 'muted', AGENT_REGEN_ID: 'yellow',
  AGENT_ENABLE: 'green', AGENT_DISABLE: 'red', AGENT_KILL_PROCESS: 'red', AGENT_KILL_PROCESS_RESULT: 'yellow',
  LOG_CLEAR: 'red', CONFIG_SET: 'yellow', CONFIG_UPDATE: 'yellow', CONFIG_DELETE: 'red', RETENTION_UPDATE: 'yellow',
}

const TONE_CLS: Record<ActionTone, string> = {
  blue: 'bg-(--color-blue-dim) text-(--color-blue)',
  green: 'bg-(--color-green-dim) text-(--color-green)',
  red: 'bg-(--color-red-dim) text-(--color-red)',
  yellow: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  purple: 'bg-(--color-purple)/12 text-(--color-purple)',
  muted: 'bg-(--color-surface-2) text-(--color-text-muted)',
}

function prettyAction(a: string) {
  const s = a.toLowerCase().replace(/_/g, ' ')
  return s.charAt(0).toUpperCase() + s.slice(1)
}

const ROW_HEIGHT = 44 // px, fixed for virtual scroll
const OVERSCAN   = 8  // extra rows above/below viewport
const GRID_COLS  = 'grid-cols-[170px_120px_minmax(160px,1fr)_100px_130px_120px_80px]'

// ─── Helpers ─────────────────────────────────────────────────────────────────

function pickDetailValue(details: Record<string, unknown> | undefined, keys: string[]) {
  if (!details) return null
  for (const key of keys) {
    const value = details[key]
    if (value === undefined || value === null) continue
    if (typeof value === 'object') continue
    if (typeof value === 'boolean') return value ? 'true' : 'false'
    return String(value)
  }
  return null
}

function resolveActor(log: AuditLog) {
  const normalized = (log.user ?? '').trim()
  if (normalized && normalized.toLowerCase() !== 'anonymous') return normalized
  const fallback = pickDetailValue(log.details, ['user', 'username', 'actor', 'requester', 'owner', 'agent', 'agent_id'])
  if (fallback) return fallback
  return normalized || 'system'
}

function resolveResourceId(log: AuditLog) {
  return (log.resource_id ?? '').trim()
    || pickDetailValue(log.details, ['resource_id', 'target_id', 'id', 'uuid', 'agent_id'])
    || ''
}

function resolveAuditHash(log: AuditLog) {
  return log.sha256 ?? pickDetailValue(log.details, ['sha256', 'hash', 'fingerprint']) ?? ''
}

function resolveRequestId(log: AuditLog) {
  if (log.request_id !== undefined && log.request_id !== null) return String(log.request_id)
  return pickDetailValue(log.details, ['request_id', 'requestId', 'req_id', 'trace_id'])
}

function resolveStatus(log: AuditLog) {
  return pickDetailValue(log.details, ['status', 'state']) ?? (log.success ? 'success' : 'failure')
}

function resolvePid(log: AuditLog) {
  return pickDetailValue(log.details, ['pid', 'process_id'])
}

function resolveError(log: AuditLog) {
  const error = pickDetailValue(log.details, ['error', 'reason', 'message'])
  if (!error) return null
  if (error.trim() === '') return null
  return error
}

function resolveIp(log: AuditLog) {
  return log.ip_address ?? pickDetailValue(log.details, ['ip', 'ip_address', 'client_ip']) ?? '—'
}

function shorten(value: string, tail = 12) {
  if (value.length <= tail) return value
  return `…${value.slice(-tail)}`
}

// ─── Virtual scroll hook ──────────────────────────────────────────────────────

function useVirtualRows(total: number, rowHeight: number, overscan = OVERSCAN) {
  const containerRef = useRef<HTMLDivElement>(null)
  const [scrollTop, setScrollTop] = useState(0)
  const [viewportH, setViewportH] = useState(600)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setViewportH(el.clientHeight))
    ro.observe(el)
    setViewportH(el.clientHeight)
    return () => ro.disconnect()
  }, [])

  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    setScrollTop((e.currentTarget as HTMLDivElement).scrollTop)
  }, [])

  const startIdx = Math.max(0, Math.floor(scrollTop / rowHeight) - overscan)
  const endIdx   = Math.min(total - 1, Math.ceil((scrollTop + viewportH) / rowHeight) + overscan)

  return { containerRef, onScroll, startIdx, endIdx, totalH: total * rowHeight }
}

// ─── Main page ────────────────────────────────────────────────────────────────

export function AuditPage() {
  const { accessToken } = useAuthStore()
  const addNotification = useUiStore((s) => s.addNotification)

  const [userFilter, setUserFilter]         = usePersistedState('audit_user', '')
  const [actionFilter, setActionFilter]     = usePersistedState('audit_action', '')
  const [resourceFilter, setResourceFilter] = usePersistedState('audit_resource', '')
  const [selectedId, setSelectedId]         = useState<number | null>(null)
  const [failOnly, setFailOnly]             = useState(false)

  const { data: logs, isLoading, error, refetch } = useAudit({
    user: userFilter || undefined,
    action: actionFilter || undefined,
    resource: resourceFilter || undefined,
    limit: 500,
  })

  const filtered = useMemo(() => {
    if (!logs) return []
    return failOnly ? logs.filter((l) => !l.success) : logs
  }, [logs, failOnly])

  const failCount = useMemo(() => logs?.filter((l) => !l.success).length ?? 0, [logs])
  const selected = useMemo(() => filtered.find((l) => l.id === selectedId) ?? null, [filtered, selectedId])

  const handleExport = async () => {
    if (!accessToken) return
    try {
      await downloadFile(buildAuditExportUrl(), 'atlas_audit.json', accessToken)
    } catch (e: unknown) {
      addNotification({
        type: 'error',
        title: 'Export failed',
        message: e instanceof Error ? e.message : undefined,
      })
    }
  }

  const clearFilters = () => {
    setUserFilter('')
    setActionFilter('')
    setResourceFilter('')
    setFailOnly(false)
  }

  const hasFilters = userFilter || actionFilter || resourceFilter || failOnly
  const control = 'h-8 rounded-md border border-(--color-border) bg-(--color-surface) text-[13px] text-(--color-text) focus:border-(--color-accent) focus:outline-none'

  return (
    <>
      <PageHeader
        title="Audit log"
        subtitle="Append-only record of every action taken in ATLAS"
        actions={
          <>
            <Button size="sm" variant="secondary" onClick={() => refetch()}>
              <RefreshCw /> Refresh
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExport}>
              <Download /> Export
            </Button>
          </>
        }
      />

      <section className="flex min-h-[420px] flex-col overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card)" style={{ height: 'calc(100vh - 200px)' }}>
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-(--color-border) px-4 py-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--color-text-dim)" />
            <input
              className={clsx(control, 'w-40 pl-8 pr-2 placeholder:text-(--color-text-dim)')}
              placeholder="User"
              value={userFilter}
              onChange={(e) => setUserFilter(e.target.value)}
              spellCheck={false}
              aria-label="Filter by user"
            />
          </div>
          <select className={clsx(control, selectChevron, 'w-48 cursor-pointer pl-2.5')} value={actionFilter} onChange={(e) => setActionFilter(e.target.value)} aria-label="Filter by action">
            <option value="">All actions</option>
            {ACTIONS.map((a) => <option key={a} value={a}>{prettyAction(a)}</option>)}
          </select>
          <select className={clsx(control, selectChevron, 'w-40 cursor-pointer pl-2.5')} value={resourceFilter} onChange={(e) => setResourceFilter(e.target.value)} aria-label="Filter by resource">
            <option value="">All resources</option>
            {RESOURCES.map((r) => <option key={r} value={r}>{r.charAt(0).toUpperCase() + r.slice(1)}</option>)}
          </select>
          <button
            type="button"
            aria-pressed={failOnly}
            onClick={() => setFailOnly((v) => !v)}
            className={clsx(
              'inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] font-medium transition-colors',
              failOnly
                ? 'border-(--color-red)/40 bg-(--color-red-dim) text-(--color-red)'
                : 'border-(--color-border) text-(--color-text-muted) hover:text-(--color-text)',
            )}
          >
            <XCircle className="size-3.5" />
            Failures only
            {failCount > 0 && <span className="rounded bg-(--color-red-dim) px-1 text-[11px] text-(--color-red)">{failCount}</span>}
          </button>
          {hasFilters && (
            <button type="button" className="text-[13px] text-(--color-text-muted) hover:text-(--color-text) hover:underline" onClick={clearFilters}>
              Clear filters
            </button>
          )}
          <span className="ml-auto text-xs text-(--color-text-muted)">
            <span className="font-medium text-(--color-text)">{filtered.length.toLocaleString()}</span>
            {hasFilters ? ` of ${(logs?.length ?? 0).toLocaleString()} entries` : ' entries'}
          </span>
        </div>

        {/* Table */}
        <div className="flex min-h-0 flex-1 flex-col overflow-x-auto">
          <div className={clsx('grid min-w-[880px] shrink-0 border-b border-(--color-border) bg-(--color-surface-2) text-xs font-medium text-(--color-text-muted)', GRID_COLS)}>
            {['Time', 'User', 'Action', 'Resource', 'Target', 'IP address', 'Result'].map((h) => (
              <div key={h} className="px-3 py-2">{h}</div>
            ))}
          </div>

          {isLoading ? (
            <LoadingState />
          ) : error ? (
            <div className="p-4"><ErrorState error="Could not load audit log" onRetry={refetch} /></div>
          ) : !filtered.length ? (
            <EmptyState icon={<ShieldCheck />} message={hasFilters ? 'No entries match these filters' : 'No audit entries yet'} />
          ) : (
            <VirtualList logs={filtered} selectedId={selectedId} onSelect={setSelectedId} />
          )}
        </div>
      </section>

      {selected && <DetailDrawer log={selected} onClose={() => setSelectedId(null)} />}
    </>
  )
}

// ─── Virtual list ─────────────────────────────────────────────────────────────

function VirtualList({
  logs,
  selectedId,
  onSelect,
}: {
  logs: AuditLog[]
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const { containerRef, onScroll, startIdx, endIdx, totalH } = useVirtualRows(logs.length, ROW_HEIGHT)

  return (
    <div ref={containerRef} onScroll={onScroll} className="relative min-h-0 min-w-[880px] flex-1 overflow-y-auto">
      <div style={{ height: totalH, position: 'relative' }}>
        {logs.slice(startIdx, endIdx + 1).map((log, i) => (
          <AuditRow
            key={log.id}
            log={log}
            top={(startIdx + i) * ROW_HEIGHT}
            active={log.id === selectedId}
            onClick={() => onSelect(log.id)}
          />
        ))}
      </div>
    </div>
  )
}

// ─── Row ──────────────────────────────────────────────────────────────────────

function ActionChip({ action }: { action: string }) {
  return (
    <span className={clsx('inline-flex max-w-full truncate rounded-md px-1.5 py-0.5 text-xs font-medium', TONE_CLS[ACTION_TONE[action] ?? 'muted'])}>
      {prettyAction(action)}
    </span>
  )
}

function ResultBadge({ ok, title }: { ok: boolean; title?: string }) {
  return (
    <span title={title} className={clsx('inline-flex items-center gap-1 text-xs font-medium', ok ? 'text-(--color-green)' : 'text-(--color-red)')}>
      {ok ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
      {ok ? 'Success' : 'Failed'}
    </span>
  )
}

function AuditRow({
  log,
  top,
  active,
  onClick,
}: {
  log: AuditLog
  top: number
  active: boolean
  onClick: () => void
}) {
  const actor = resolveActor(log)
  const resourceId = resolveResourceId(log)
  const ip = resolveIp(log)
  const rawUser = (log.user ?? '').trim()

  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        'absolute inset-x-0 grid items-center border-b border-(--color-border) text-left text-[13px] transition-colors',
        GRID_COLS,
        active ? 'bg-(--color-accent-dim)' : 'hover:bg-(--color-surface-2)/60',
        !log.success && 'shadow-[inset_2px_0_0_var(--color-red)]',
      )}
      style={{ top, height: ROW_HEIGHT }}
    >
      <div className="truncate px-3 text-xs text-(--color-text-muted)" title={formatTimestamp(log.timestamp)}>
        {formatTimestamp(log.timestamp)}
      </div>
      <div className="truncate px-3 font-medium text-(--color-text)" title={rawUser && rawUser !== actor ? `raw: ${rawUser}` : undefined}>
        {actor}
      </div>
      <div className="min-w-0 px-3"><ActionChip action={log.action} /></div>
      <div className="truncate px-3 capitalize text-(--color-text-muted)">{log.resource}</div>
      <div className="truncate px-3 font-mono text-xs text-(--color-text-dim)" title={resourceId || undefined}>
        {resourceId ? shorten(resourceId) : '—'}
      </div>
      <div className="truncate px-3 font-mono text-xs text-(--color-text-muted)">{ip}</div>
      <div className="px-3"><ResultBadge ok={log.success} title={resolveError(log) ?? resolveStatus(log)} /></div>
    </button>
  )
}

// ─── Detail drawer ────────────────────────────────────────────────────────────

function DetailDrawer({ log, onClose }: { log: AuditLog; onClose: () => void }) {
  useEffect(() => {
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [onClose])

  const details = log.details ?? {}
  const hasDetails = Object.keys(details).length > 0
  const actor = resolveActor(log)
  const auditHash = resolveAuditHash(log) || `audit-${log.id}`
  const status = resolveStatus(log)
  const rawUser = (log.user ?? '').trim()
  const errorMessage = resolveError(log)

  const fields: [string, string, boolean?][] = [
    ['Actor', actor],
    ...(rawUser && rawUser !== actor ? [['User (raw)', rawUser] as [string, string]] : []),
    ['Resource', log.resource],
    ['Resource ID', resolveResourceId(log) || '—', true],
    ['Status', status],
    ['Request ID', resolveRequestId(log) ?? '—', true],
    ['Process ID', resolvePid(log) ?? '—', true],
    ['Agent', pickDetailValue(details, ['agent', 'agent_id', 'agent_name']) ?? '—', true],
    ['IP address', resolveIp(log), true],
    ['Timestamp', formatTimestamp(log.timestamp)],
  ]

  return createPortal(
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Audit entry details"
        className="atlas-fade-up flex h-full w-full max-w-md flex-col bg-(--color-surface) shadow-(--shadow-pop)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-(--color-border) px-5 py-4">
          <div className="min-w-0 space-y-2">
            <ActionChip action={log.action} />
            <div className="text-[13px] text-(--color-text-muted)">
              {timeAgo(log.timestamp)} by <span className="font-medium text-(--color-text)">{actor}</span>
            </div>
          </div>
          <IconButton size="sm" aria-label="Close" onClick={onClose}><X /></IconButton>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          <ResultBadge ok={log.success} />

          {errorMessage && (
            <div className="rounded-lg border border-(--color-red)/30 bg-(--color-red-dim) px-3 py-2.5 text-[13px] text-(--color-text)">
              <span className="font-semibold text-(--color-red)">Error: </span>{errorMessage}
            </div>
          )}

          <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
            {fields.map(([label, value, mono]) => (
              <div key={label} className="min-w-0">
                <dt className="text-xs text-(--color-text-muted)">{label}</dt>
                <dd className={clsx('mt-0.5 break-all text-[13px] text-(--color-text)', mono && 'font-mono text-xs')}>{value}</dd>
              </div>
            ))}
          </dl>

          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs text-(--color-text-muted)">Audit hash</span>
              <CopyButton text={auditHash} size="xs" label="Copy audit hash" />
            </div>
            <div className="break-all rounded-md bg-(--color-surface-2) px-2.5 py-2 font-mono text-xs text-(--color-text-muted)">{auditHash}</div>
          </div>

          <div>
            <div className="mb-1 text-xs text-(--color-text-muted)">Details</div>
            {hasDetails ? (
              <pre className="overflow-x-auto whitespace-pre-wrap break-all rounded-md bg-(--color-surface-2) px-3 py-2.5 font-mono text-xs leading-relaxed text-(--color-text)">
                {JSON.stringify(details, null, 2)}
              </pre>
            ) : (
              <p className="text-[13px] text-(--color-text-dim)">No additional details were recorded for this entry.</p>
            )}
          </div>
        </div>
      </aside>
    </div>,
    document.body,
  )
}
