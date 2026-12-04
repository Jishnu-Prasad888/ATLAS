import { useState, useMemo, useCallback, memo, useEffect } from 'react'
import { createPortal } from 'react-dom'
import { useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { useAgents, useLatestMetrics, useLogs } from '@/hooks'
import { queryKeys } from '@/hooks/queryKeys'
import { useUiStore } from '@/store/uiStore'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/AppLayout'
import { DockerMetricsCard, KubernetesMetricsCard } from '@/components/agents'
import {
  AgentStatusBadge,
  SeverityBadge,
  Button,
  IconButton,
  LoadingState,
  EmptyState,
  Tag,
  Panel,
  Segmented,
} from '@/components/common'
import { selectChevron } from '@/components/common/styles'
import { timeAgo, formatBandwidth } from '@/utils'
import type {
  Agent,
  DockerData,
  KubernetesData,
  LogEntry,
  LogSource,
  NetworkData,
  NetworkInterface,
  ProcessConnection,
  OpenPort,
} from '@/types'
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Maximize2,
  X,
  Search,
  RefreshCw,
  Network,
  Cable,
  Plug,
  ScrollText,
  Server,
} from 'lucide-react'

const DOCKER_SOURCES = new Set<string>(['docker', 'docker_engine'])
const K8S_SOURCES = new Set<string>(['kubernetes', 'k3s_engine'])
const ALL_COLLECTOR_SOURCES = new Set<string>([...DOCKER_SOURCES, ...K8S_SOURCES])

// ─── Agent list row ───────────────────────────────────────────────────────────

const AgentRow = memo(function AgentRow({
  agent,
  selected,
  onClick,
  capabilities,
}: {
  agent: Agent
  selected: boolean
  onClick: () => void
  capabilities: string[]
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'relative w-full px-3.5 py-3 text-left transition-colors',
        selected ? 'bg-(--color-surface-2)' : 'hover:bg-(--color-surface-2)/60',
      )}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-(--color-accent)" />}
      <div className="flex items-center justify-between gap-2">
        <span className="truncate text-[13px] font-medium text-(--color-text)">{agent.hostname}</span>
        <AgentStatusBadge status={agent.status} />
      </div>
      <div className="mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs text-(--color-text-dim)">{timeAgo(agent.last_seen)}</span>
        {capabilities.length > 0 && (
          <span className="flex gap-1">{capabilities.map((c) => <Tag key={c}>{c}</Tag>)}</span>
        )}
      </div>
    </button>
  )
})

// ─── Interface card ───────────────────────────────────────────────────────────

function ifaceTone(state?: string) {
  const s = (state ?? '').toLowerCase()
  if (s === 'up') return { label: 'Up', cls: 'bg-(--color-green-dim) text-(--color-green)' }
  if (['down', 'lowerlayerdown'].includes(s)) return { label: 'Down', cls: 'bg-(--color-red-dim) text-(--color-red)' }
  return { label: state ? state.charAt(0).toUpperCase() + state.slice(1).toLowerCase() : 'Unknown', cls: 'bg-(--color-surface-2) text-(--color-text-muted)' }
}

function InterfaceCard({ iface }: { iface: NetworkInterface }) {
  const addresses = iface.addresses ?? []
  const tone = ifaceTone(iface.state)
  return (
    <div className="flex flex-col overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card)">
      <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
        <span className="truncate font-mono text-[13px] font-medium text-(--color-text)">{iface.name}</span>
        <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', tone.cls)}>{tone.label}</span>
      </div>
      <div className="grid grid-cols-2 border-y border-(--color-border) bg-(--color-surface-2)/50">
        <div className="px-3.5 py-2">
          <div className="flex items-center gap-1 text-xs text-(--color-text-muted)"><ArrowDownLeft className="size-3.5 text-(--color-accent)" /> In</div>
          <div className="mt-0.5 text-[13px] font-semibold text-(--color-text)">{formatBandwidth(iface.rx_bytes_rate ?? 0)}</div>
        </div>
        <div className="border-l border-(--color-border) px-3.5 py-2">
          <div className="flex items-center gap-1 text-xs text-(--color-text-muted)"><ArrowUpRight className="size-3.5 text-(--color-blue)" /> Out</div>
          <div className="mt-0.5 text-[13px] font-semibold text-(--color-text)">{formatBandwidth(iface.tx_bytes_rate ?? 0)}</div>
        </div>
      </div>
      <dl className="space-y-1.5 px-3.5 py-2.5 text-xs">
        <Row label="MTU" value={iface.mtu ?? '–'} />
        <Row label="Queue discipline" value={iface.qdisc ?? '–'} />
        <Row label="MAC" value={iface.mac ?? '–'} mono />
        {addresses.map((addr, idx) => (
          <Row key={idx} label={addr.family === 'inet6' ? 'IPv6' : 'IPv4'} value={`${addr.address}/${addr.prefix}`} mono />
        ))}
      </dl>
    </div>
  )
}

function Row({ label, value, mono }: { label: string; value: React.ReactNode; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-(--color-text-muted)">{label}</dt>
      <dd className={clsx('min-w-0 truncate text-right text-(--color-text)', mono && 'font-mono text-[11.5px]')} title={String(value)}>{value}</dd>
    </div>
  )
}

// ─── Tables ───────────────────────────────────────────────────────────────────

const STATE_TONE: Record<string, string> = {
  ESTABLISHED: 'bg-(--color-green-dim) text-(--color-green)',
  LISTEN: 'bg-(--color-blue-dim) text-(--color-blue)',
  TIME_WAIT: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  CLOSE_WAIT: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  SYN_SENT: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  SYN_RECV: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  FIN_WAIT1: 'bg-(--color-yellow-dim) text-(--color-yellow)',
  FIN_WAIT2: 'bg-(--color-yellow-dim) text-(--color-yellow)',
}

function StatePill({ state }: { state: string }) {
  return (
    <span className={clsx('inline-flex rounded px-1.5 py-0.5 text-[11px] font-semibold', STATE_TONE[state] ?? 'bg-(--color-surface-2) text-(--color-text-muted)')}>
      {state.replace(/_/g, ' ')}
    </span>
  )
}

function Proto({ value }: { value: string }) {
  return <span className="font-mono text-xs uppercase text-(--color-text-muted)">{value}</span>
}

function ProcessCell({ name, exe }: { name?: string | null; exe?: string | null }) {
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate font-medium">{name ?? '–'}</span>
      {exe && <span className="truncate font-mono text-[11px] text-(--color-text-dim)">{exe}</span>}
    </div>
  )
}

function TableToolbar({
  search, setSearch, stateFilter, setStateFilter, stateOptions, shown, total,
}: {
  search: string
  setSearch: (v: string) => void
  stateFilter: string
  setStateFilter: (v: string) => void
  stateOptions: string[]
  shown: number
  total: number
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-(--color-border) px-4 py-2.5">
      <div className="relative min-w-[180px] flex-1">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-(--color-text-dim)" />
        <input
          className="h-8 w-full rounded-md border border-(--color-border) bg-(--color-surface) pl-8 pr-2 text-[13px] text-(--color-text) placeholder:text-(--color-text-dim) focus:border-(--color-accent) focus:outline-none"
          placeholder="Search process, port, address…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          aria-label="Search"
        />
      </div>
      <select
        className={clsx(selectChevron, 'h-8 cursor-pointer rounded-md border border-(--color-border) bg-(--color-surface) pl-2.5 text-[13px] text-(--color-text) focus:border-(--color-accent) focus:outline-none')}
        value={stateFilter}
        onChange={(e) => setStateFilter(e.target.value)}
        aria-label="Filter by state"
      >
        <option value="">All states</option>
        {stateOptions.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      <span className="whitespace-nowrap text-xs text-(--color-text-muted)">{shown} of {total}</span>
    </div>
  )
}

function ProcessConnectionsTable({ rows, compact }: { rows: ProcessConnection[]; compact?: boolean }) {
  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState('')

  const filtered = useMemo(() => {
    let result = rows
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((c) =>
        String(c.pid).includes(q) ||
        c.name.toLowerCase().includes(q) ||
        (c.exe ?? '').toLowerCase().includes(q) ||
        c.protocol.toLowerCase().includes(q) ||
        c.local_addr.toLowerCase().includes(q) ||
        c.remote_addr.toLowerCase().includes(q) ||
        String(c.local_port).includes(q) ||
        String(c.remote_port).includes(q) ||
        c.state.toLowerCase().includes(q),
      )
    }
    if (stateFilter) result = result.filter((c) => c.state === stateFilter)
    return result
  }, [rows, search, stateFilter])

  const stateOptions = useMemo(() => Array.from(new Set(rows.map((c) => c.state))).sort(), [rows])

  if (!rows.length) return <EmptyState icon={<Cable />} message="No process connections" />

  return (
    <div>
      <TableToolbar {...{ search, setSearch, stateFilter, setStateFilter, stateOptions }} shown={filtered.length} total={rows.length} />
      {filtered.length === 0 ? (
        <EmptyState icon={<Search />} message="No matches" detail="Try a different search or state." />
      ) : (
        <div className="overflow-auto" style={compact ? { maxHeight: 340 } : undefined}>
          <table className="atlas-table">
            <thead>
              <tr>
                <th>PID</th>
                <th>Process</th>
                <th>Proto</th>
                <th>Local</th>
                <th>Remote</th>
                <th>State</th>
                <th className="!text-right">Rx / Tx queue</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((c, idx) => (
                <tr key={`${c.pid}-${c.local_port}-${c.remote_port}-${idx}`}>
                  <td className="font-mono text-xs text-(--color-text-muted)">{c.pid}</td>
                  <td className="max-w-[260px]"><ProcessCell name={c.name} exe={c.exe} /></td>
                  <td><Proto value={c.protocol} /></td>
                  <td className="whitespace-nowrap font-mono text-xs">{c.local_addr}:{c.local_port}</td>
                  <td className="whitespace-nowrap font-mono text-xs text-(--color-text-muted)">{c.remote_addr}:{c.remote_port}</td>
                  <td><StatePill state={c.state} /></td>
                  <td className="text-right font-mono text-xs text-(--color-text-muted)">{c.rx_queue} / {c.tx_queue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

function OpenPortsTable({ rows, compact }: { rows: OpenPort[]; compact?: boolean }) {
  const [search, setSearch] = useState('')
  const [stateFilter, setStateFilter] = useState('')

  const filtered = useMemo(() => {
    let result = rows
    if (search.trim()) {
      const q = search.toLowerCase()
      result = result.filter((p) =>
        p.protocol.toLowerCase().includes(q) ||
        p.local_addr.toLowerCase().includes(q) ||
        String(p.local_port).includes(q) ||
        p.state.toLowerCase().includes(q) ||
        (p.name ?? '').toLowerCase().includes(q) ||
        String(p.pid ?? '').includes(q),
      )
    }
    if (stateFilter) result = result.filter((p) => p.state === stateFilter)
    return result
  }, [rows, search, stateFilter])

  const stateOptions = useMemo(() => Array.from(new Set(rows.map((p) => p.state))).sort(), [rows])

  if (!rows.length) return <EmptyState icon={<Plug />} message="No open ports" />

  return (
    <div>
      <TableToolbar {...{ search, setSearch, stateFilter, setStateFilter, stateOptions }} shown={filtered.length} total={rows.length} />
      {filtered.length === 0 ? (
        <EmptyState icon={<Search />} message="No matches" detail="Try a different search or state." />
      ) : (
        <div className="overflow-auto" style={compact ? { maxHeight: 340 } : undefined}>
          <table className="atlas-table">
            <thead>
              <tr>
                <th>Proto</th>
                <th>Address</th>
                <th>State</th>
                <th>Process</th>
                <th>PID</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((p, idx) => (
                <tr key={`${p.protocol}-${p.local_port}-${idx}`}>
                  <td><Proto value={p.protocol} /></td>
                  <td className="whitespace-nowrap font-mono text-xs">{p.local_addr}:{p.local_port}</td>
                  <td><StatePill state={p.state} /></td>
                  <td className="max-w-[320px]">
                    {p.pid ? <ProcessCell name={p.name ?? `pid ${p.pid}`} exe={p.exe} /> : <span className="text-(--color-text-dim)">–</span>}
                  </td>
                  <td className="font-mono text-xs text-(--color-text-muted)">{p.pid ?? '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

// ─── Fullscreen table modal ───────────────────────────────────────────────────

function TableModal({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    if (!open) return
    const handler = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [open, onClose])

  if (!open) return null

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        className="atlas-fade-up flex h-[85vh] w-full max-w-6xl flex-col overflow-hidden rounded-xl bg-(--color-surface) shadow-(--shadow-pop)"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-(--color-border) px-4 py-3">
          <span className="text-sm font-semibold text-(--color-text)">{title}</span>
          <IconButton size="sm" aria-label="Close" onClick={onClose}><X /></IconButton>
        </div>
        <div className="flex-1 overflow-auto">{children}</div>
      </div>
    </div>,
    document.body,
  )
}

// ─── Network view ─────────────────────────────────────────────────────────────

function CollapsiblePanel({
  title, icon, count, onExpand, children,
}: {
  title: string
  icon: React.ReactNode
  count: string
  onExpand: () => void
  children: React.ReactNode
}) {
  const [open, setOpen] = useState(true)
  return (
    <Panel
      title={title}
      icon={icon}
      description={count}
      flush
      actions={
        <>
          <IconButton size="sm" aria-label="Expand to full screen" title="Full screen" onClick={onExpand}><Maximize2 /></IconButton>
          <IconButton size="sm" aria-label={open ? 'Collapse' : 'Show'} onClick={() => setOpen((v) => !v)}>
            {open ? <ChevronUp /> : <ChevronDown />}
          </IconButton>
        </>
      }
    >
      {open && children}
    </Panel>
  )
}

function NetworkPanel({ data }: { data?: NetworkData }) {
  const [modalContent, setModalContent] = useState<'processes' | 'ports' | null>(null)
  const closeModal = useCallback(() => setModalContent(null), [])

  if (!data) {
    return (
      <div className="rounded-xl border border-dashed border-(--color-border-strong) bg-(--color-surface)">
        <EmptyState
          icon={<Network />}
          message="No network data yet"
          detail="Enable the network collector for this agent to see interfaces, open ports and per-process connections."
        />
      </div>
    )
  }

  const interfaces = data.interfaces ?? []
  const processConnections = data.process_connections ?? []
  const openPorts = data.open_ports ?? []

  return (
    <div className="space-y-4">
      <TableModal open={modalContent === 'processes'} title="Per-process connections" onClose={closeModal}>
        <ProcessConnectionsTable rows={processConnections} />
      </TableModal>
      <TableModal open={modalContent === 'ports'} title="Open ports" onClose={closeModal}>
        <OpenPortsTable rows={openPorts} />
      </TableModal>

      {interfaces.length > 0 && (
        <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
          {interfaces.map((iface) => <InterfaceCard key={iface.name} iface={iface} />)}
        </div>
      )}

      <CollapsiblePanel
        title="Per-process connections"
        icon={<Cable />}
        count={`${processConnections.length} connections`}
        onExpand={() => setModalContent('processes')}
      >
        <ProcessConnectionsTable rows={processConnections} compact />
      </CollapsiblePanel>

      <CollapsiblePanel
        title="Open ports"
        icon={<Plug />}
        count={`${openPorts.length} listening sockets`}
        onExpand={() => setModalContent('ports')}
      >
        <OpenPortsTable rows={openPorts} compact />
      </CollapsiblePanel>
    </div>
  )
}

// ─── Collector logs ───────────────────────────────────────────────────────────

const CollectorLogRow = memo(function CollectorLogRow({ log }: { log: LogEntry }) {
  const src = DOCKER_SOURCES.has(log.source ?? '') ? 'Docker' : K8S_SOURCES.has(log.source ?? '') ? 'K8s' : log.source
  return (
    <div className="flex items-center gap-3 px-4 py-2 transition-colors hover:bg-(--color-surface-2)/60">
      <SeverityBadge severity={log.severity} />
      <span className="w-[70px] shrink-0 font-mono text-[11.5px] text-(--color-text-dim)">
        {new Date(log.timestamp).toLocaleTimeString()}
      </span>
      <Tag>{src}</Tag>
      <span className="min-w-0 flex-1 truncate font-mono text-xs text-(--color-text)" title={log.message}>{log.message}</span>
    </div>
  )
})

function CollectorLogsPanel({ agentId }: { agentId: string | null }) {
  const [filterSource, setFilterSource] = useState<LogSource | 'all'>('all')
  const { data: logs = [], isLoading } = useLogs(
    { agent_id: agentId ?? undefined, limit: 200 },
    !!agentId,
  )
  const filtered = useMemo(() => logs.filter((l) => {
    const source = l.source ?? ''
    if (filterSource === 'docker') return DOCKER_SOURCES.has(source)
    if (filterSource === 'kubernetes') return K8S_SOURCES.has(source)
    return ALL_COLLECTOR_SOURCES.has(source)
  }), [logs, filterSource])

  return (
    <Panel
      title="Collector logs"
      icon={<ScrollText />}
      description={`${filtered.length} entries from Docker and Kubernetes collectors`}
      flush
      actions={
        <Segmented
          size="sm"
          value={filterSource as 'all' | 'docker' | 'kubernetes'}
          onChange={(v) => setFilterSource(v)}
          options={[
            { value: 'all', label: 'All' },
            { value: 'docker', label: 'Docker' },
            { value: 'kubernetes', label: 'K8s' },
          ]}
        />
      }
    >
      <div className="max-h-[320px] divide-y divide-(--color-border) overflow-y-auto">
        {isLoading ? (
          <LoadingState label="Loading logs..." />
        ) : filtered.length === 0 ? (
          <EmptyState icon={<ScrollText />} message={agentId ? 'No collector logs yet' : 'Select an agent'} />
        ) : (
          filtered.map((log) => <CollectorLogRow key={log.id} log={log} />)
        )}
      </div>
    </Panel>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

type View = 'docker' | 'kubernetes' | 'network'

export function OperationsPage() {
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const { selectedAgentId, selectAgent } = useUiStore()
  const { canAccessAgent } = useAuthStore()
  const { data: agentsData, isLoading: agentsLoading } = useAgents()
  const agents = useMemo(() => agentsData?.filter((a) => canAccessAgent(a.agent_id)) ?? [], [agentsData, canAccessAgent])

  const activeAgentId = useMemo(
    () => selectedAgentId ?? agents?.[0]?.agent_id ?? null,
    [selectedAgentId, agents],
  )
  const activeAgent = agents.find((a) => a.agent_id === activeAgentId)

  useEffect(() => {
    if (!agents.length && selectedAgentId) {
      selectAgent(null)
      return
    }
    if (selectedAgentId && !agents.some((a) => a.agent_id === selectedAgentId)) {
      selectAgent(agents[0]?.agent_id ?? null)
    }
  }, [agents, selectedAgentId, selectAgent])

  const { data: latestMetrics } = useLatestMetrics(activeAgentId)

  const dockerData = latestMetrics?.['docker']?.data as DockerData | undefined
  const k8sData = latestMetrics?.['kubernetes']?.data as KubernetesData | undefined
  const networkData = latestMetrics?.['network']?.data as NetworkData | undefined

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    qc.invalidateQueries({ queryKey: queryKeys.agents() })
    if (activeAgentId) {
      qc.invalidateQueries({ queryKey: queryKeys.telemetryLatest(activeAgentId) })
      qc.invalidateQueries({ queryKey: queryKeys.logs({ agent_id: activeAgentId, limit: 200 }) })
    }
    setTimeout(() => setRefreshing(false), 800)
  }, [qc, activeAgentId])

  const preferredView: View = dockerData ? 'docker' : k8sData ? 'kubernetes' : 'network'
  const [view, setView] = useState<View>(preferredView)

  useEffect(() => {
    if (view === 'docker' && !dockerData && (k8sData || networkData)) {
      setView(k8sData ? 'kubernetes' : 'network')
    } else if (view === 'kubernetes' && !k8sData && (dockerData || networkData)) {
      setView(dockerData ? 'docker' : 'network')
    } else if (!dockerData && !k8sData && view !== 'network') {
      setView('network')
    }
  }, [view, dockerData, k8sData, networkData])

  const viewOptions: { value: View; label: string; available: boolean }[] = [
    { value: 'docker', label: 'Docker', available: !!dockerData },
    { value: 'kubernetes', label: 'Kubernetes', available: !!k8sData },
    { value: 'network', label: 'Network', available: !!networkData },
  ]

  const capabilitiesFor = (agentId: string) =>
    agentId !== activeAgentId ? [] : [dockerData && 'Docker', k8sData && 'K8s', networkData && 'Net'].filter(Boolean) as string[]

  return (
    <>
      <PageHeader
        title="Operations"
        subtitle="Containers, clusters and network activity per agent"
        actions={
          <Button size="sm" variant="secondary" onClick={handleRefresh}>
            <RefreshCw className={refreshing ? 'atlas-spin' : ''} /> Refresh
          </Button>
        }
      />

      <div className="flex flex-col items-start gap-4 xl:flex-row">
        {/* Agent list */}
        <section className="w-full overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card) xl:sticky xl:top-20 xl:w-72 xl:shrink-0">
          <div className="flex items-center justify-between border-b border-(--color-border) px-4 py-3">
            <h2 className="text-sm font-semibold text-(--color-text)">Agents</h2>
            <span className="text-xs text-(--color-text-muted)">{agents.length}</span>
          </div>
          <div className="max-h-[260px] divide-y divide-(--color-border) overflow-y-auto xl:max-h-[calc(100vh-200px)]">
            {agentsLoading ? (
              <LoadingState />
            ) : agents.length === 0 ? (
              <EmptyState icon={<Server />} message="No agents registered" />
            ) : (
              agents.map((agent) => (
                <AgentRow
                  key={agent.agent_id}
                  agent={agent}
                  selected={agent.agent_id === activeAgentId}
                  onClick={() => selectAgent(agent.agent_id)}
                  capabilities={capabilitiesFor(agent.agent_id)}
                />
              ))
            )}
          </div>
        </section>

        {/* Main content */}
        <div className="w-full min-w-0 flex-1 space-y-4">
          {!activeAgentId ? (
            <EmptyState icon={<Server />} message="Select an agent" />
          ) : (
            <>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <Segmented
                  ariaLabel="Telemetry view"
                  value={view}
                  onChange={(v) => setView(v)}
                  options={viewOptions.map((o) => ({
                    value: o.value,
                    label: (
                      <span className={clsx('inline-flex items-center gap-1.5', !o.available && 'opacity-50')}>
                        <span className={clsx('size-1.5 rounded-full', o.available ? 'bg-(--color-green)' : 'bg-(--color-text-dim)')} />
                        {o.label}
                      </span>
                    ),
                  }))}
                />
                {activeAgent && (
                  <span className="text-[13px] text-(--color-text-muted)">
                    Showing <span className="font-medium text-(--color-text)">{activeAgent.hostname}</span>
                  </span>
                )}
              </div>

              {view === 'docker' && (
                dockerData ? <DockerMetricsCard data={dockerData} /> : (
                  <div className="rounded-xl border border-dashed border-(--color-border-strong) bg-(--color-surface)">
                    <EmptyState message="No Docker data for this agent" detail="Enable the Docker collector on the agent to see containers here." />
                  </div>
                )
              )}

              {view === 'kubernetes' && (
                k8sData ? <KubernetesMetricsCard data={k8sData} loading={false} /> : (
                  <div className="rounded-xl border border-dashed border-(--color-border-strong) bg-(--color-surface)">
                    <EmptyState message="No Kubernetes data for this agent" detail="Enable the Kubernetes collector on the agent to see cluster state here." />
                  </div>
                )
              )}

              {view === 'network' && <NetworkPanel data={networkData} />}

              <CollectorLogsPanel agentId={activeAgentId} />
            </>
          )}
        </div>
      </div>
    </>
  )
}
