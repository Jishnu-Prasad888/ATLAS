import { useState, useMemo, memo, useCallback, useEffect, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import {
  Server,
  AlertOctagon,
  Activity,
  Users as UsersIcon,
  RefreshCw,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  Cpu,
  MemoryStick,
  HardDrive,
  Gauge,
  ArrowDownLeft,
  ArrowUpRight,
  Database,
  ScrollText,
} from 'lucide-react'
import { useAuthStore } from '@/store/authStore'
import { useUiStore } from '@/store/uiStore'
import {
  useFleetHealth, useAgents, useLiveMetrics, useLogs,
} from '@/hooks'
import { queryKeys } from '@/hooks/queryKeys'
import { PageHeader } from '@/components/layout/AppLayout'
import {
  AgentStatusBadge,
  Sparkline,
  LoadingState,
  EmptyState,
  Tag,
  Button,
  SeverityBadge,
  Panel,
  StatCard,
  InfoGrid,
  ProgressBar,
  IconButton,
  StatusBadge,
} from '@/components/common'
import { selectChevron, levelTone } from '@/components/common/styles'
import {
  formatBytes, formatBandwidth, formatUptime, timeAgo, shortAgentId, LOG_SOURCE_LABEL, formatTimestamp,
} from '@/utils'
import { configApi, usersApi } from '@/api'
import type {
  CpuData, RamData, StorageData, NetworkData, KernelData, LogEntry, GpuData,
} from '@/types'

const toneColor = { green: 'var(--color-green)', yellow: 'var(--color-yellow)', red: 'var(--color-red)' }

function greeting() {
  const h = new Date().getHours()
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'
}

// ─── Resource tile ────────────────────────────────────────────────────────────

const ResourceTile = memo(function ResourceTile({
  label,
  icon,
  value,
  detail,
  history,
}: {
  label: string
  icon: ReactNode
  value: number | null
  detail?: string
  history?: number[]
}) {
  const pct = value ?? 0
  const tone = levelTone(pct, 65, 85)
  return (
    <div className="flex min-w-0 flex-col gap-3 rounded-lg border border-(--color-border) bg-(--color-surface-2)/50 p-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-[13px] font-medium text-(--color-text-muted) [&_svg]:size-4 [&_svg]:text-(--color-text-dim)">
          {icon}
          {label}
        </span>
        {value !== null && (
          <span className="size-2 rounded-full" style={{ background: toneColor[tone] }} aria-hidden="true" />
        )}
      </div>
      <div className="flex items-baseline gap-1">
        <span className="text-[26px] font-semibold leading-none tracking-tight text-(--color-text)">
          {value === null ? '—' : Math.round(pct)}
        </span>
        {value !== null && <span className="text-sm text-(--color-text-dim)">%</span>}
      </div>
      <ProgressBar value={pct} warn={65} danger={85} />
      <div className="flex min-h-[28px] items-end justify-between gap-2">
        <span className="truncate text-xs text-(--color-text-muted)">{detail ?? ' '}</span>
        {history && history.length > 1 && (
          <div className="w-20 shrink-0 opacity-90">
            <Sparkline values={history} color={toneColor[tone]} width="100%" height={24} />
          </div>
        )}
      </div>
    </div>
  )
})

// ─── Live metrics panel ───────────────────────────────────────────────────────

const MetricPanel = memo(function MetricPanel({
  agentId,
  agentPicker,
}: {
  agentId: string | null
  agentPicker: ReactNode
}) {
  const { latest, history } = useLiveMetrics(agentId)

  const cpu     = latest.cpu?.data     as unknown as CpuData     | undefined
  const ram     = latest.ram?.data     as unknown as RamData     | undefined
  const storage = latest.storage?.data as unknown as StorageData | undefined
  const network = latest.network?.data as unknown as NetworkData | undefined
  const kernel  = latest.kernel?.data  as unknown as KernelData  | undefined
  const gpu     = latest.gpu?.data     as unknown as GpuData     | undefined
  const hasGpuMetric = Boolean(latest.gpu)
  const hasGpuDevices = Boolean(gpu && gpu.gpus && gpu.gpus.length > 0)

  const storagePartitions = storage?.partitions?.length ? storage.partitions : storage?.filesystems ?? []
  const storageDisks = storage?.disks ?? []
  const rootPartition = storagePartitions.find((p) => p.mount_point === '/') ?? storagePartitions[0]
  const osDisk = storage?.os_disk
    ?? (() => {
      if (!rootPartition) return storageDisks[0]
      const parentId = rootPartition.parent_disk ?? rootPartition.device ?? rootPartition.name
      return storageDisks.find((d) => d.device === parentId || d.name === parentId) ?? storageDisks[0]
    })()
  const primaryInterface = network?.interfaces.find((i) => i.name !== 'lo') ?? network?.interfaces[0]

  const netRxHistory = useMemo(() => history.netRx.map((v) => Math.max(0, v)), [history.netRx])
  const netTxHistory = useMemo(() => history.netTx.map((v) => Math.max(0, v)), [history.netTx])

  const hasAny = Boolean(cpu || ram || osDisk || hasGpuMetric)

  return (
    <Panel
      title="Live resources"
      description="Streaming telemetry for the selected agent"
      icon={<Activity />}
      actions={agentPicker}
      className="h-full"
    >
      {!agentId ? (
        <EmptyState message="No agent selected" detail="Pick an agent to see its live resource usage." />
      ) : !hasAny ? (
        <EmptyState icon={<Activity />} message="Waiting for metrics" detail="Telemetry will appear here as soon as the agent reports." />
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <ResourceTile
              label="CPU"
              icon={<Cpu />}
              value={cpu ? cpu.usage_pct : null}
              detail={cpu ? `Load ${cpu.load_avg_1m.toFixed(2)} · 15m ${cpu.load_avg_15m.toFixed(2)}` : 'No data'}
              history={history.cpu}
            />
            <ResourceTile
              label="Memory"
              icon={<MemoryStick />}
              value={ram ? ram.usage_pct : null}
              detail={ram ? `${formatBytes(ram.used_bytes)} of ${formatBytes(ram.total_bytes)}` : 'No data'}
              history={history.ram}
            />
            <ResourceTile
              label="OS disk"
              icon={<HardDrive />}
              value={osDisk ? osDisk.usage_pct : null}
              detail={osDisk ? `${formatBytes(osDisk.used_bytes)} of ${formatBytes(osDisk.total_bytes)}` : 'No data'}
            />
            <ResourceTile
              label="GPU"
              icon={<Gauge />}
              value={hasGpuDevices ? gpu?.summary?.avg_utilization_pct ?? 0 : null}
              detail={hasGpuDevices
                ? `${gpu?.gpus.length} GPU${(gpu?.gpus.length ?? 0) > 1 ? 's' : ''} · ${Math.round(gpu?.summary?.avg_mem_utilization_pct ?? 0)}% VRAM`
                : gpu?.collector_disabled ? 'Collector disabled' : hasGpuMetric ? 'No GPUs detected' : 'No data'}
              history={hasGpuDevices ? history.gpu : undefined}
            />
          </div>

          {primaryInterface && (
            <div className="grid gap-3 sm:grid-cols-2">
              <NetTile
                label={`Inbound · ${primaryInterface.name}`}
                icon={<ArrowDownLeft />}
                value={formatBandwidth(primaryInterface.rx_bytes_rate)}
                history={netRxHistory}
                color="var(--color-accent)"
              />
              <NetTile
                label={`Outbound · ${primaryInterface.name}`}
                icon={<ArrowUpRight />}
                value={formatBandwidth(primaryInterface.tx_bytes_rate)}
                history={netTxHistory}
                color="var(--color-blue)"
              />
            </div>
          )}

          {hasGpuDevices && gpu && (
            <div className="grid gap-2 sm:grid-cols-2">
              {gpu.gpus.map((g) => (
                <div key={g.uuid} className="rounded-lg border border-(--color-border) px-3 py-2.5">
                  <div className="flex items-center justify-between gap-2 text-[13px]">
                    <span className="truncate font-medium text-(--color-text)">{g.name || `GPU ${g.index}`}</span>
                    <span className="text-(--color-text-muted)">{g.utilization_pct.toFixed(0)}%</span>
                  </div>
                  <div className="mt-1 flex justify-between text-xs text-(--color-text-muted)">
                    <span>VRAM {Math.round(g.memory_utilization_pct)}%</span>
                    <span>{formatBytes(g.memory_used_mb * 1048576)} / {formatBytes(g.memory_total_mb * 1048576)}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {(cpu || kernel) && (
            <div className="border-t border-(--color-border) pt-4">
              <InfoGrid
                cols={4}
                items={[
                  { label: 'Load (1m)', value: cpu ? cpu.load_avg_1m.toFixed(2) : '—' },
                  { label: 'Load (15m)', value: cpu ? cpu.load_avg_15m.toFixed(2) : '—' },
                  { label: 'Uptime', value: kernel ? formatUptime(kernel.uptime_secs) : '—' },
                  { label: 'Kernel', value: kernel?.kernel_version ?? '—', mono: true },
                ]}
              />
            </div>
          )}
        </div>
      )}
    </Panel>
  )
})

function NetTile({ label, icon, value, history, color }: { label: string; icon: ReactNode; value: string; history: number[]; color: string }) {
  return (
    <div className="flex items-center gap-4 rounded-lg border border-(--color-border) bg-(--color-surface-2)/50 px-3.5 py-3">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5 truncate text-xs text-(--color-text-muted) [&_svg]:size-3.5">
          <span style={{ color }}>{icon}</span>
          {label}
        </div>
        <div className="mt-1 text-lg font-semibold text-(--color-text)">{value}</div>
      </div>
      <div className="w-28 shrink-0">
        {history.length > 1 ? <Sparkline values={history} color={color} width="100%" height={32} /> : null}
      </div>
    </div>
  )
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export function DashboardPage() {
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const { user, isAdmin, isGuest, canAccessAgent } = useAuthStore()
  const { selectedAgentId, selectAgent, wsConnected } = useUiStore()
  const { data: health }                           = useFleetHealth()
  const { data: agents, isLoading: agentsLoading } = useAgents()
  const { data: logsData, isLoading: logsLoading } = useLogs({ limit: 40 })

  const { data: usersData } = useQuery({
    queryKey: ['dashboard', 'users', isAdmin],
    queryFn: usersApi.list,
    enabled: isAdmin,
    staleTime: 60_000,
  })

  const { data: configData } = useQuery({
    queryKey: ['dashboard', 'config', isAdmin],
    queryFn: configApi.list,
    enabled: isAdmin,
    staleTime: 60_000,
  })

  const accessibleAgents = useMemo(() => agents?.filter((a) => canAccessAgent(a.agent_id)) ?? [], [agents, canAccessAgent])

  // Reset selection if persisted agent is not in the current list
  useEffect(() => {
    if (!accessibleAgents) return
    if (!accessibleAgents.length && selectedAgentId) {
      selectAgent(null)
      return
    }
    const exists = accessibleAgents.some((a) => a.agent_id === selectedAgentId)
    if (!exists && accessibleAgents.length) {
      selectAgent(accessibleAgents[0].agent_id)
    }
  }, [accessibleAgents, selectedAgentId, selectAgent])

  const activeAgentId = useMemo(
    () => selectedAgentId ?? accessibleAgents?.[0]?.agent_id ?? null,
    [selectedAgentId, accessibleAgents],
  )

  const activeAgent = useMemo(
    () => accessibleAgents?.find((a) => a.agent_id === activeAgentId),
    [accessibleAgents, activeAgentId],
  )

  const cycleAgent = useCallback((direction: 1 | -1) => {
    if (!accessibleAgents?.length) return
    const idx = accessibleAgents.findIndex((a) => a.agent_id === activeAgentId)
    const nextIdx = idx === -1 ? 0 : (idx + direction + accessibleAgents.length) % accessibleAgents.length
    selectAgent(accessibleAgents[nextIdx].agent_id)
  }, [accessibleAgents, activeAgentId, selectAgent])

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    qc.invalidateQueries({ queryKey: queryKeys.fleetHealth() })
    qc.invalidateQueries({ queryKey: queryKeys.agents() })
    qc.invalidateQueries({ queryKey: queryKeys.logs({ limit: 40 }) })
    if (activeAgentId) {
      qc.invalidateQueries({ queryKey: queryKeys.telemetryLatest(activeAgentId) })
    }
    if (isAdmin) {
      qc.invalidateQueries({ queryKey: ['dashboard', 'users', isAdmin] })
      qc.invalidateQueries({ queryKey: ['dashboard', 'config', isAdmin] })
    }
    setTimeout(() => setRefreshing(false), 800)
  }, [qc, activeAgentId, isAdmin])

  const fleetTotal    = health?.agents.total    ?? 0
  const fleetOnline   = health?.agents.online   ?? 0
  const fleetDegraded = health?.agents.degraded ?? 0
  const fleetOffline  = health?.agents.offline  ?? 0

  const logs = useMemo(() => logsData ?? [], [logsData])
  const logCounts = useMemo(() => logs.reduce<Record<string, number>>((acc, log) => {
    acc[log.severity] = (acc[log.severity] ?? 0) + 1
    return acc
  }, {}), [logs])

  const errorCount = (logCounts.Error ?? 0) + (logCounts.Critical ?? 0)
  const warningCount = logCounts.Warning ?? 0
  const infoCount = logCounts.Info ?? 0

  const importantLogs = logs.filter((log) => log.severity !== 'Trace' && log.severity !== 'Debug')
  const recentLogs: LogEntry[] = (importantLogs.length ? importantLogs : logs).slice(0, 8)

  const snapshot = (health?.latest_snapshot ?? {}) as Record<string, unknown>
  const metricsRate = typeof snapshot.metrics_rate === 'number' ? snapshot.metrics_rate : null
  const logsRateVal = typeof snapshot.logs_rate === 'number' ? snapshot.logs_rate : null
  const dbSize = typeof snapshot.db_size_bytes === 'number' ? formatBytes(snapshot.db_size_bytes) : null
  const snapshotTs = typeof snapshot.timestamp === 'string' ? snapshot.timestamp : null

  const staleCount = useMemo(() => accessibleAgents?.filter((a) => a.is_stale).length ?? 0, [accessibleAgents])
  const accessibleCount = accessibleAgents.length

  // ── Guest view ──
  if (isGuest) {
    const expiresAt = user?.expiresAt ?? null
    return (
      <>
        <PageHeader title="Monitoring overview" subtitle="Read-only guest access" />
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard label="Accessible agents" value={accessibleCount} icon={<Server />} tone="accent" />
          <StatCard label="Organizations" value={user?.accessScope.organization_ids.length ?? 0} icon={<UsersIcon />} tone="blue" />
          <StatCard label="Access mode" value="Read-only" icon={<Activity />} tone="neutral" hint={expiresAt ? `Expires ${formatTimestamp(expiresAt)}` : undefined} />
        </div>
        <div className="rounded-xl border border-(--color-border) bg-(--color-surface) p-5 text-[13px] text-(--color-text-muted)">
          You can view assigned agents and organizations. Administration, audit and controls are hidden for guest access.
        </div>
      </>
    )
  }

  const fleetTone = fleetTotal === 0 ? 'neutral' : fleetOnline === 0 ? 'red' : (fleetDegraded || fleetOffline) ? 'yellow' : 'green'
  const pct = (n: number) => (fleetTotal > 0 ? (n / fleetTotal) * 100 : 0)

  const agentPicker = accessibleAgents.length > 0 ? (
    <div className="flex items-center gap-1">
      <IconButton size="sm" aria-label="Previous agent" onClick={() => cycleAgent(-1)} disabled={accessibleAgents.length < 2}>
        <ChevronLeft />
      </IconButton>
      <select
        aria-label="Agent"
        className={clsx(
          selectChevron,
          'h-8 max-w-[180px] cursor-pointer rounded-md border border-(--color-border) bg-(--color-surface) pl-2.5 text-[13px] font-medium text-(--color-text) hover:border-(--color-border-strong) focus:border-(--color-accent) focus:outline-none',
        )}
        value={activeAgentId ?? ''}
        onChange={(e) => selectAgent(e.target.value)}
      >
        {accessibleAgents.map((agent) => (
          <option key={agent.agent_id} value={agent.agent_id}>{agent.hostname}</option>
        ))}
      </select>
      <IconButton size="sm" aria-label="Next agent" onClick={() => cycleAgent(1)} disabled={accessibleAgents.length < 2}>
        <ChevronRight />
      </IconButton>
    </div>
  ) : null

  return (
    <>
      <PageHeader
        title={user ? `${greeting()}, ${user.username}` : 'Dashboard'}
        subtitle={
          fleetTotal === 0
            ? 'No agents have registered yet.'
            : `${fleetOnline} of ${fleetTotal} agents online${errorCount ? ` · ${errorCount} error${errorCount > 1 ? 's' : ''} in recent logs` : ' · no recent errors'}`
        }
        actions={
          <Button size="sm" variant="secondary" onClick={handleRefresh}>
            <RefreshCw className={refreshing ? 'atlas-spin' : ''} />
            Refresh
          </Button>
        }
      />

      {/* ── KPI row ──────────────────────────────────────────────────── */}
      <div className={clsx('grid grid-cols-2 gap-3 sm:gap-4', isAdmin ? 'xl:grid-cols-4' : 'xl:grid-cols-3')}>
        <StatCard
          label="Agents online"
          value={<>{fleetOnline}<span className="text-base font-medium text-(--color-text-dim)"> / {fleetTotal}</span></>}
          icon={<Server />}
          tone={fleetTone}
          hint={`${fleetDegraded} degraded · ${fleetOffline} offline${staleCount ? ` · ${staleCount} stale` : ''}`}
          footer={
            <div className="flex h-1.5 gap-px overflow-hidden rounded-full bg-(--color-surface-3)">
              <div className="bg-(--color-green)" style={{ width: `${pct(fleetOnline)}%` }} />
              <div className="bg-(--color-yellow)" style={{ width: `${pct(fleetDegraded)}%` }} />
              <div className="bg-(--color-red)" style={{ width: `${pct(fleetOffline)}%` }} />
            </div>
          }
        />
        <StatCard
          label="Recent errors"
          value={errorCount}
          valueTone={errorCount ? 'red' : 'neutral'}
          icon={<AlertOctagon />}
          tone={errorCount ? 'red' : 'green'}
          hint={errorCount ? `${warningCount} warnings · ${infoCount} info` : `All clear · ${warningCount} warnings`}
        />
        <StatCard
          label="Ingest rate"
          value={metricsRate !== null ? <>{metricsRate.toFixed(1)}<span className="text-base font-medium text-(--color-text-dim)"> metrics/s</span></> : '—'}
          icon={<Database />}
          tone="purple"
          hint={`${logsRateVal !== null ? logsRateVal.toFixed(1) : '—'} logs/s${dbSize ? ` · ${dbSize} stored` : ''}`}
        />
        {isAdmin && (
          <StatCard
            label="Users"
            value={usersData?.length ?? '—'}
            icon={<UsersIcon />}
            tone="blue"
            hint={`${configData?.length ?? 0} config keys`}
          />
        )}
      </div>

      {/* ── Main grid ────────────────────────────────────────────────── */}
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <MetricPanel agentId={activeAgentId} agentPicker={agentPicker} />
        </div>

        {/* Agent focus */}
        <Panel
          title="Agent"
          icon={<Server />}
          actions={
            <Link to="/agents" className="inline-flex items-center gap-1 text-[13px] font-medium text-(--color-accent) hover:underline">
              All agents <ArrowRight className="size-3.5" />
            </Link>
          }
        >
          {agentsLoading ? (
            <LoadingState label="Loading agents..." />
          ) : !activeAgent ? (
            <EmptyState icon={<Server />} message="No agents yet" detail="Install the beacon agent on a host to see it here." />
          ) : (
            <div className="flex flex-col gap-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate text-base font-semibold text-(--color-text)">{activeAgent.hostname}</div>
                  <div className="mt-0.5 truncate font-mono text-xs text-(--color-text-dim)" title={activeAgent.agent_id}>
                    {shortAgentId(activeAgent.agent_id)}
                  </div>
                </div>
                <AgentStatusBadge status={activeAgent.status} />
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs text-(--color-text-muted)">
                <span>Last seen {timeAgo(activeAgent.last_seen)}</span>
                {activeAgent.is_stale && <StatusBadge status="Stale" variant="warning" />}
              </div>

              <InfoGrid
                items={[
                  { label: 'Operating system', value: activeAgent.os },
                  { label: 'Architecture', value: activeAgent.architecture },
                  { label: 'Agent version', value: activeAgent.version, mono: true },
                  { label: 'State', value: activeAgent.is_active ? 'Enabled' : 'Disabled' },
                ]}
              />

              {activeAgent.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 border-t border-(--color-border) pt-4">
                  {activeAgent.tags.slice(0, 8).map((tag) => <Tag key={tag}>{tag}</Tag>)}
                </div>
              )}
            </div>
          )}
        </Panel>

        {/* Recent signals */}
        <Panel
          className="xl:col-span-2"
          title="Recent events"
          icon={<ScrollText />}
          description={`${errorCount} errors · ${warningCount} warnings in the last ${logs.length} entries`}
          actions={
            <Link to="/logs" className="inline-flex items-center gap-1 text-[13px] font-medium text-(--color-accent) hover:underline">
              View logs <ArrowRight className="size-3.5" />
            </Link>
          }
          flush
        >
          {logsLoading ? (
            <LoadingState label="Loading logs..." />
          ) : !recentLogs.length ? (
            <EmptyState icon={<ScrollText />} message="No recent events" />
          ) : (
            <ul className="divide-y divide-(--color-border)">
              {recentLogs.map((log) => (
                <li key={log.id} className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-(--color-surface-2)/60">
                  <SeverityBadge severity={log.severity} />
                  <span className="min-w-0 flex-1 truncate text-[13px] text-(--color-text)" title={log.message}>
                    {log.message}
                  </span>
                  <span className="hidden shrink-0 text-xs text-(--color-text-dim) md:inline">
                    {LOG_SOURCE_LABEL[log.source] ?? log.source}
                  </span>
                  <span className="w-16 shrink-0 text-right text-xs text-(--color-text-muted)">{timeAgo(log.timestamp)}</span>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        {/* Fleet health */}
        <Panel
          title="Control plane"
          icon={<Activity />}
          actions={health ? <StatusBadge status={health.server_status} variant={health.server_status?.toUpperCase() === 'ONLINE' ? 'online' : 'warning'} /> : undefined}
        >
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-2 flex items-baseline justify-between text-xs text-(--color-text-muted)">
                <span>Fleet distribution</span>
                <span>{fleetTotal} total</span>
              </div>
              <div className="flex h-2 gap-px overflow-hidden rounded-full bg-(--color-surface-3)">
                <div className="bg-(--color-green)" style={{ width: `${pct(fleetOnline)}%` }} />
                <div className="bg-(--color-yellow)" style={{ width: `${pct(fleetDegraded)}%` }} />
                <div className="bg-(--color-red)" style={{ width: `${pct(fleetOffline)}%` }} />
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs">
                <Legend color="var(--color-green)" label="Online" value={fleetOnline} />
                <Legend color="var(--color-yellow)" label="Degraded" value={fleetDegraded} />
                <Legend color="var(--color-red)" label="Offline" value={fleetOffline} />
              </div>
            </div>
            <div className="border-t border-(--color-border) pt-4">
              <InfoGrid
                items={[
                  { label: 'Metrics / s', value: metricsRate !== null ? metricsRate.toFixed(1) : '—' },
                  { label: 'Logs / s', value: logsRateVal !== null ? logsRateVal.toFixed(1) : '—' },
                  { label: 'Database size', value: dbSize ?? '—' },
                  { label: 'Last snapshot', value: snapshotTs ? timeAgo(snapshotTs) : '—' },
                  { label: 'Live mode', value: wsConnected ? 'WebSocket' : 'Polling' },
                  { label: 'Your role', value: <span className="capitalize">{user?.role ?? '—'}</span> },
                ]}
              />
            </div>
          </div>
        </Panel>
      </div>
    </>
  )
}

function Legend({ color, label, value }: { color: string; label: string; value: number }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-(--color-text-muted)">
      <span className="size-2 rounded-full" style={{ background: color }} />
      {label}
      <span className="font-medium text-(--color-text)">{value}</span>
    </span>
  )
}
