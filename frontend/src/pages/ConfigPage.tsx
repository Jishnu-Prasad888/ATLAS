import { useState, type FormEvent } from 'react'
import { useServerConfig, useRetentionPolicy } from '@/hooks'
import { configApi, telemetryApi } from '@/api'
import { useUiStore } from '@/store/uiStore'
import { useQueryClient } from '@tanstack/react-query'
import { queryKeys } from '@/hooks/queryKeys'
import { PageHeader } from '@/components/layout/AppLayout'
import {
  Card,
  Button,
  Input,
  ConfirmDialog,
  LoadingState,
  EmptyState,
  ErrorState,
  SectionHeader,
  IconButton,
} from '@/components/common'
import { ChevronRight, Lock, Scissors, Trash2 } from 'lucide-react'
import { validateRetentionDays, formatTimestamp } from '@/utils'
import type { RetentionPolicy, ServerConfig } from '@/types'

export function ConfigPage() {
  const addNotification = useUiStore((s) => s.addNotification)
  const qc = useQueryClient()

  const { data: configs, isLoading: configsLoading, error: configsError, refetch: refetchConfigs } = useServerConfig()
  const { data: retention, isLoading: retentionLoading } = useRetentionPolicy()

  const [showPruneConfirm, setShowPruneConfirm] = useState(false)
  const [pruning, setPruning] = useState(false)

  const handlePrune = async () => {
    setShowPruneConfirm(false)
    setPruning(true)
    try {
      const res = await telemetryApi.prune()
      const total = Object.values(res.pruned).reduce((a, b) => a + b, 0)
      addNotification({ type: 'success', title: `Pruned ${total} metric records` })
    } catch (e: unknown) {
      addNotification({ type: 'error', title: 'Prune failed', message: e instanceof Error ? e.message : undefined })
    } finally {
      setPruning(false)
    }
  }

  const [deleteKey, setDeleteKey] = useState<string | null>(null)

  const handleDeleteConfig = async (key: string) => {
    try {
      await configApi.delete(key)
      qc.invalidateQueries({ queryKey: queryKeys.config() })
      addNotification({ type: 'success', title: `Deleted key "${key}"` })
    } catch (e: unknown) {
      addNotification({ type: 'error', title: 'Failed to delete key', message: e instanceof Error ? e.message : undefined })
    }
  }

  return (
    <div className="page-stack">
      <PageHeader title="Configuration" subtitle="Server settings and telemetry retention" />

      {deleteKey && (
        <ConfirmDialog
          title="Delete config key"
          message={`Delete "${deleteKey}"? Services that read this key will fall back to their defaults.`}
          confirmLabel="Delete"
          danger
          onConfirm={() => { handleDeleteConfig(deleteKey); setDeleteKey(null) }}
          onCancel={() => setDeleteKey(null)}
        />
      )}

      {showPruneConfirm && (
        <ConfirmDialog
          title="Run data retention prune"
          message="This will delete telemetry data older than the configured retention thresholds. Continue?"
          confirmLabel="Prune"
          danger
          onConfirm={handlePrune}
          onCancel={() => setShowPruneConfirm(false)}
        />
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Retention policy */}
        <Card>
          <SectionHeader
            title="Retention policy"
            description="How long each resolution of telemetry is kept"
            action={
              <Button size="sm" variant="danger" onClick={() => setShowPruneConfirm(true)} loading={pruning}>
                <Scissors /> Prune now
              </Button>
            }
          />
          {retentionLoading ? (
            <LoadingState />
          ) : retention ? (
            <RetentionForm retention={retention} />
          ) : (
            <EmptyState message="No retention policy" />
          )}
        </Card>

        {/* Config keys */}
        <Card>
          <SectionHeader title="Server config keys" description="Click a key to inspect its value" />
          {configsLoading ? (
            <LoadingState />
          ) : configsError ? (
            <ErrorState error="Failed to load config" onRetry={refetchConfigs} />
          ) : !configs?.length ? (
            <EmptyState message="No configuration keys" />
          ) : (
            <div className="space-y-2">
              {configs.map((c) => (
                <ConfigKeyRow key={c.key} config={c} onDelete={setDeleteKey} />
              ))}
            </div>
          )}
        </Card>
      </div>
    </div>
  )
}

function RetentionForm({ retention }: { retention: RetentionPolicy }) {
  const addNotification = useUiStore((s) => s.addNotification)
  const qc = useQueryClient()
  const [rawHours, setRawHours] = useState(String(retention.raw_hours))
  const [rollup1m, setRollup1m] = useState(String(retention.rollup_1m_days))
  const [rollup1h, setRollup1h] = useState(String(retention.rollup_1h_days))
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)

  const handleSave = async (e: FormEvent) => {
    e.preventDefault()
    setErrors({})

    const fieldErrors: Record<string, string> = {}
    const rhErr = validateRetentionDays(Number(rawHours))
    if (rhErr) fieldErrors.raw_hours = rhErr
    const r1mErr = validateRetentionDays(Number(rollup1m))
    if (r1mErr) fieldErrors.rollup_1m = r1mErr
    const r1hErr = validateRetentionDays(Number(rollup1h))
    if (r1hErr) fieldErrors.rollup_1h = r1hErr

    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      return
    }

    setSaving(true)
    try {
      await configApi.setRetention({
        raw_hours: Number(rawHours),
        rollup_1m_days: Number(rollup1m),
        rollup_1h_days: Number(rollup1h),
      })
      qc.invalidateQueries({ queryKey: queryKeys.retention() })
      addNotification({ type: 'success', title: 'Retention policy saved' })
    } catch (e: unknown) {
      addNotification({ type: 'error', title: 'Failed to save retention', message: e instanceof Error ? e.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSave} className="space-y-3" noValidate>
      <Input
        label="Raw data (hours)"
        type="number"
        value={rawHours}
        onChange={(e) => setRawHours(e.target.value)}
        error={errors.raw_hours}
        hint="Raw 1-second samples kept for N hours"
        min="1"
      />
      <Input
        label="1-minute rollup (days)"
        type="number"
        value={rollup1m}
        onChange={(e) => setRollup1m(e.target.value)}
        error={errors.rollup_1m}
        hint="Per-minute aggregates kept for N days"
        min="1"
      />
      <Input
        label="1-hour rollup (days)"
        type="number"
        value={rollup1h}
        onChange={(e) => setRollup1h(e.target.value)}
        error={errors.rollup_1h}
        hint="Per-hour aggregates kept for N days"
        min="1"
      />
      <Button type="submit" variant="primary" size="sm" loading={saving}>
        Save retention
      </Button>
    </form>
  )
}

function ConfigKeyRow({ config, onDelete }: { config: ServerConfig; onDelete: (key: string) => void }) {
  const [expanded, setExpanded] = useState(false)

  return (
    <div className="overflow-hidden rounded-lg border border-(--color-border)">
      <div className="flex items-center gap-2 pr-1.5">
        <button
          className="flex min-w-0 flex-1 items-center gap-2 px-3 py-2.5 text-left transition-colors hover:bg-(--color-surface-2)/60"
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
        >
          <ChevronRight className={`size-4 shrink-0 text-(--color-text-dim) transition-transform ${expanded ? 'rotate-90' : ''}`} />
          <span className="truncate font-mono text-[13px] text-(--color-text)">{config.key}</span>
          {config.encrypted && (
            <span className="inline-flex items-center gap-1 rounded bg-(--color-surface-2) px-1.5 py-0.5 text-[11px] text-(--color-text-muted)">
              <Lock className="size-3" /> Encrypted
            </span>
          )}
          <span className="ml-auto shrink-0 text-xs text-(--color-text-dim)">by {config.updated_by}</span>
        </button>
        <IconButton
          size="sm"
          aria-label={`Delete ${config.key}`}
          title="Delete key"
          onClick={() => onDelete(config.key)}
          className="hover:!bg-(--color-red-dim) hover:!text-(--color-red)"
        >
          <Trash2 />
        </IconButton>
      </div>
      {expanded && (
        <div className="border-t border-(--color-border) bg-(--color-surface-2)/60 px-3 py-2.5">
          <pre className="whitespace-pre-wrap break-all font-mono text-xs text-(--color-text)">
            {JSON.stringify(config.value, null, 2)}
          </pre>
          <p className="mt-2 text-xs text-(--color-text-muted)">
            Updated {formatTimestamp(config.updated_at)}
          </p>
          {config.description && (
            <p className="mt-1 text-xs text-(--color-text-muted)">{config.description}</p>
          )}
        </div>
      )}
    </div>
  )
}
