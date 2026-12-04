import { useCallback, useState, useEffect, useMemo } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { clsx } from 'clsx'
import { RefreshCw, Server, Wifi, AlertTriangle, WifiOff, Database, Activity, ScrollText, Clock, HeartPulse } from 'lucide-react'
import { useFleetHealth, useAgents, useAgentHealth, usePersistedState } from '@/hooks'
import { queryKeys } from '@/hooks/queryKeys'
import { useAuthStore } from '@/store/authStore'
import { PageHeader } from '@/components/layout/AppLayout'
import {
  Button,
  AgentStatusBadge,
  LoadingState,
  ErrorState,
  EmptyState,
  StatCard,
  Panel,
  InfoGrid,
  StatusBadge,
} from '@/components/common'
import { timeAgo, formatBytes, agentStatusVariant } from '@/utils'
import type { AgentStatus } from '@/types'

// ─── Agent status dot ─────────────────────────────────────────────────────────

const dotTone = {
  online: 'bg-(--color-green)',
  warning: 'bg-(--color-yellow)',
  error: 'bg-(--color-red)',
  blue: 'bg-(--color-blue)',
  muted: 'bg-(--color-text-dim)',
}

function StatusDot({ status }: { status: string }) {
  const v = agentStatusVariant(status as AgentStatus)
  return <span className={clsx('size-2 shrink-0 rounded-full', dotTone[v])} aria-hidden="true" />
}

// ─── Agent row ────────────────────────────────────────────────────────────────

function AgentRow({
  agent,
  selected,
  onClick,
}: {
  agent: { agent_id: string; hostname: string; status: string; last_seen: string | null; is_stale?: boolean }
  selected: boolean
  onClick: () => void
}) {
  return (
    <button
      onClick={onClick}
      className={clsx(
        'relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors',
        selected ? 'bg-(--color-surface-2)' : 'hover:bg-(--color-surface-2)/60',
      )}
    >
      {selected && <span className="absolute inset-y-0 left-0 w-0.5 bg-(--color-accent)" />}
      <StatusDot status={agent.status} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-(--color-text)">{agent.hostname}</p>
        <p className="mt-0.5 text-xs text-(--color-text-dim)">
          {agent.is_stale ? (
            <span className="text-(--color-yellow)">Stale · {timeAgo(agent.last_seen)}</span>
          ) : (
            timeAgo(agent.last_seen)
          )}
        </p>
      </div>
    </button>
  )
}

// ─── Collector status chip ────────────────────────────────────────────────────

function CollectorStatus({ status }: { status: string }) {
  const normalized = (status ?? '').toString().toLowerCase()
  const map: Record<string, { label: string; variant: 'online' | 'warning' | 'error' | 'muted' }> = {
    ok:       { label: 'Healthy',  variant: 'online' },
    healthy:  { label: 'Healthy',  variant: 'online' },
    success:  { label: 'Healthy',  variant: 'online' },
    degraded: { label: 'Degraded', variant: 'warning' },
    warning:  { label: 'Degraded', variant: 'warning' },
    warn:     { label: 'Degraded', variant: 'warning' },
    failed:   { label: 'Failed',   variant: 'error' },
    failure:  { label: 'Failed',   variant: 'error' },
    error:    { label: 'Error',    variant: 'error' },
    offline:  { label: 'Offline',  variant: 'error' },
    disabled: { label: 'Disabled', variant: 'muted' },
    unknown:  { label: 'Unknown',  variant: 'muted' },
  }
  const { label, variant } = map[normalized] ?? map.unknown
  return <StatusBadge status={label} variant={variant} />
}

// ─── Agent health detail ──────────────────────────────────────────────────────

function AgentHealthDetail({ agentId, hostname }: { agentId: string; hostname: string }) {
  const { data: health, isLoading, error, refetch } = useAgentHealth(agentId)

  if (isLoading) return <LoadingState />
  if (error) return <ErrorState error="Failed to load agent health" onRetry={refetch} />
  if (!health) return null

  const collectorEntries = Object.entries(health.collectors ?? {})
  const failing = collectorEntries.filter(([, c]) => c.failure_count > 0).length

  return (
    <div className="space-y-4">
      <Panel
        title={hostname}
        icon={<Server />}
        actions={<AgentStatusBadge status={health.status} />}
      >
        <InfoGrid
          cols={4}
          items={[
            { label: 'Last seen', value: timeAgo(health.last_seen) },
            { label: 'Heartbeat', value: health.is_stale ? <span className="text-(--color-yellow)">Stale</span> : 'Current' },
            { label: 'Collectors', value: collectorEntries.length },
            { label: 'Failing collectors', value: failing ? <span className="text-(--color-red)">{failing}</span> : 'None' },
          ]}
        />
      </Panel>

      <Panel title="Collectors" icon={<HeartPulse />} description="Last run and failure count for each telemetry collector" flush>
        {collectorEntries.length === 0 ? (
          <EmptyState
            icon={<HeartPulse />}
            message="No collector data yet"
            detail="This agent has not reported collector health. It will appear here after the next heartbeat."
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="atlas-table">
              <thead>
                <tr>
                  <th>Collector</th>
                  <th>Status</th>
                  <th>Last run</th>
                  <th>Last success</th>
                  <th className="!text-right">Failures</th>
                </tr>
              </thead>
              <tbody>
                {collectorEntries.map(([name, ch]) => (
                  <tr key={name}>
                    <td className="font-medium capitalize">{name.replace(/_/g, ' ')}</td>
                    <td><CollectorStatus status={ch.status} /></td>
                    <td className="text-(--color-text-muted)">{timeAgo(ch.last_run)}</td>
                    <td className="text-(--color-text-muted)">{timeAgo(ch.last_success)}</td>
                    <td className={clsx('text-right font-semibold', ch.failure_count > 0 ? 'text-(--color-red)' : 'text-(--color-text-dim)')}>
                      {ch.failure_count > 0 ? ch.failure_count : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>
    </div>
  )
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export function HealthPage() {
  const qc = useQueryClient()
  const [refreshing, setRefreshing] = useState(false)
  const { data: health } = useFleetHealth()
  const { canAccessAgent } = useAuthStore()
  const { data: agentsData } = useAgents()
  const agents = useMemo(() => agentsData?.filter((a) => canAccessAgent(a.agent_id)) ?? [], [agentsData, canAccessAgent])
  const [selectedId, setSelectedId] = usePersistedState<string | null>('health_agent', null)

  const selectedAgent = agents?.find((a) => a.agent_id === selectedId) ?? null

  useEffect(() => {
    if (!agents.length) {
      if (selectedId) setSelectedId(null)
      return
    }
    if (!selectedId || !agents.some((a) => a.agent_id === selectedId)) {
      setSelectedId(agents[0].agent_id)
    }
  }, [agents, selectedId, setSelectedId])

  const snapshot = (health?.latest_snapshot ?? {}) as Record<string, unknown>

  const handleRefresh = useCallback(() => {
    setRefreshing(true)
    qc.invalidateQueries({ queryKey: queryKeys.fleetHealth() })
    qc.invalidateQueries({ queryKey: queryKeys.agents() })
    setTimeout(() => setRefreshing(false), 800)
  }, [qc])

  const online = health?.agents.online ?? 0
  const degraded = health?.agents.degraded ?? 0
  const offline = health?.agents.offline ?? 0
  const serverOk = (health?.server_status ?? '').toUpperCase() === 'ONLINE'

  return (
    <>
      <PageHeader
        title="Health"
        subtitle="Control plane status and collector health for every agent"
        actions={
          <Button size="sm" variant="secondary" onClick={handleRefresh}>
            <RefreshCw className={refreshing ? 'atlas-spin' : ''} /> Refresh
          </Button>
        }
      />

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard
          label="Control plane"
          value={health?.server_status ?? '—'}
          valueTone={!health ? 'neutral' : serverOk ? 'green' : 'yellow'}
          icon={<Activity />}
          tone={serverOk ? 'green' : 'yellow'}
          hint={typeof snapshot.timestamp === 'string' ? `Snapshot ${timeAgo(snapshot.timestamp)}` : undefined}
        />
        <StatCard label="Online" value={health ? online : '—'} icon={<Wifi />} tone="green" hint="Reporting normally" />
        <StatCard
          label="Degraded"
          value={health ? degraded : '—'}
          valueTone={degraded ? 'yellow' : 'neutral'}
          icon={<AlertTriangle />}
          tone={degraded ? 'yellow' : 'neutral'}
          hint="Partial collector failures"
        />
        <StatCard
          label="Offline"
          value={health ? offline : '—'}
          valueTone={offline ? 'red' : 'neutral'}
          icon={<WifiOff />}
          tone={offline ? 'red' : 'neutral'}
          hint="No recent heartbeat"
        />
      </div>

      {Object.keys(snapshot).length > 0 && (
        <div className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-(--color-border) bg-(--color-border) shadow-(--shadow-card) sm:grid-cols-3">
          <SnapshotCell icon={<Activity />} label="Metrics ingested" value={typeof snapshot.metrics_rate === 'number' ? `${snapshot.metrics_rate.toFixed(1)} / s` : '—'} />
          <SnapshotCell icon={<ScrollText />} label="Logs ingested" value={typeof snapshot.logs_rate === 'number' ? `${snapshot.logs_rate.toFixed(1)} / s` : '—'} />
          <SnapshotCell icon={<Database />} label="Database size" value={typeof snapshot.db_size_bytes === 'number' ? formatBytes(snapshot.db_size_bytes) : '—'} />
        </div>
      )}

      <div className="flex flex-col items-start gap-4 lg:flex-row">
        <section className="w-full overflow-hidden rounded-xl border border-(--color-border) bg-(--color-surface) shadow-(--shadow-card) lg:sticky lg:top-20 lg:w-72 lg:shrink-0">
          <div className="flex items-center justify-between border-b border-(--color-border) px-4 py-3">
            <h2 className="text-sm font-semibold text-(--color-text)">Agents</h2>
            <span className="text-xs text-(--color-text-muted)">{agents.length}</span>
          </div>
          {!agents.length ? (
            <EmptyState icon={<Server />} message="No agents registered" />
          ) : (
            <ul className="max-h-[calc(100vh-260px)] divide-y divide-(--color-border) overflow-y-auto">
              {agents.map((agent) => (
                <li key={agent.agent_id}>
                  <AgentRow
                    agent={agent}
                    selected={selectedId === agent.agent_id}
                    onClick={() => setSelectedId(agent.agent_id)}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="w-full min-w-0 flex-1">
          {selectedAgent ? (
            <AgentHealthDetail agentId={selectedAgent.agent_id} hostname={selectedAgent.hostname} />
          ) : (
            <div className="rounded-xl border border-dashed border-(--color-border-strong)">
              <EmptyState icon={<Clock />} message="Select an agent" detail="Collector health and details will appear here." />
            </div>
          )}
        </div>
      </div>
    </>
  )
}

function SnapshotCell({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 bg-(--color-surface) px-4 py-3">
      <span className="text-(--color-text-dim) [&_svg]:size-4">{icon}</span>
      <span className="text-[13px] text-(--color-text-muted)">{label}</span>
      <span className="ml-auto text-[13px] font-semibold text-(--color-text)">{value}</span>
    </div>
  )
}
