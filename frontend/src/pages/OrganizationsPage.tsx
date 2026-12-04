import { useMemo, useState } from 'react'
import { PageHeader } from '@/components/layout/AppLayout'
import { Card, EmptyState, ErrorState, LoadingState, Button, Input, Tag, SectionHeader, Panel, IconButton, ConfirmDialog } from '@/components/common'
import { Building2, Pencil, Trash2 } from 'lucide-react'
import { useOrganizations, useOrganizationMutations, useAgents } from '@/hooks'
import { formatDate } from '@/utils'
import type { Organization } from '@/types'

export function OrganizationsPage() {
  const { data, isLoading, error, refetch } = useOrganizations()
  const { create, update, remove } = useOrganizationMutations()
  const agents = useAgents()

  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [agentIdsInput, setAgentIdsInput] = useState('')
  const [agentSelections, setAgentSelections] = useState<Set<string>>(new Set())

  const submitting = create.isPending

  const handleCreate = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const agent_ids = [
      ...new Set([
        ...agentSelections,
        ...agentIdsInput
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      ]),
    ]
    create.mutate(
      { name: trimmed, description, agent_ids },
      { onSuccess: () => { setName(''); setDescription(''); setAgentIdsInput(''); setAgentSelections(new Set()) } },
    )
  }

  const orgs = useMemo(() => data ?? [], [data])

  return (
    <div className="page-stack">
      <PageHeader title="Organizations" subtitle={`${orgs.length} organization${orgs.length === 1 ? '' : 's'} · group agents to scope access`} />

      <Card className="space-y-4">
        <SectionHeader title="Create organization" description="Group agents and assign them quickly" />
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} disabled={submitting} />
          <Input label="Description" value={description} onChange={(e) => setDescription(e.target.value)} disabled={submitting} />
          <Input label="Agent IDs (comma separated)" value={agentIdsInput} onChange={(e) => setAgentIdsInput(e.target.value)} disabled={submitting} />
        </div>
        <div className="space-y-2">
          <label className="text-[13px] font-medium text-(--color-text)">Select agents</label>
          <select
            multiple
            size={Math.min(8, Math.max(3, (agents.data ?? []).length))}
            className="w-full rounded-lg border border-(--color-border) bg-(--color-surface) p-2 text-[13px] text-(--color-text) focus:border-(--color-accent) focus:outline-none"
            disabled={submitting || (agents.data ?? []).length === 0}
            value={[...agentSelections]}
            onChange={(e) => {
              const next = new Set<string>()
              Array.from(e.target.selectedOptions).forEach((opt) => next.add(opt.value))
              setAgentSelections(next)
            }}
          >
            {(agents.data ?? []).map((a) => (
              <option key={a.agent_id} value={a.agent_id}>
                {a.agent_id} — {a.hostname}
              </option>
            ))}
            {(!agents.data || agents.data.length === 0) && <option disabled>No agents available</option>}
          </select>
          <p className="text-[11px] text-(--color-text-muted)">Use Ctrl/Cmd + click to multi-select; manual IDs still accepted.</p>
        </div>
        <Button size="sm" variant="primary" onClick={handleCreate} loading={submitting} disabled={!name.trim()}>
          Save organization
        </Button>
      </Card>

      <Panel title="All organizations" icon={<Building2 />} flush>
        {isLoading ? (
          <LoadingState />
        ) : error ? (
          <div className="p-4"><ErrorState error="Failed to load organizations" onRetry={refetch} /></div>
        ) : !orgs.length ? (
          <EmptyState icon={<Building2 />} message="No organizations yet" detail="Create one above to group agents and scope user access." />
        ) : (
          <table className="atlas-table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Agents</th>
                <th>Updated</th>
                <th className="!text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {orgs.map((org) => (
                <OrganizationRow
                  key={org.id}
                  org={org}
                  onUpdate={(data) => update.mutate({ id: org.id, data })}
                  onDelete={() => remove.mutate(org.id)}
                  updating={update.isPending}
                  deleting={remove.isPending}
                  agents={agents.data ?? []}
                />
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  )
}

function OrganizationRow({ org, onUpdate, onDelete, updating, deleting, agents }: { org: Organization; onUpdate: (data: { name?: string; description?: string; agent_ids?: string[] }) => void; onDelete: () => void; updating: boolean; deleting: boolean; agents: { agent_id: string; hostname: string }[] }) {
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [name, setName] = useState(org.name)
  const [description, setDescription] = useState(org.description ?? '')
  const [agentInput, setAgentInput] = useState(org.agent_ids.join(', '))
  const [agentSelections, setAgentSelections] = useState<Set<string>>(new Set(org.agent_ids))

  const save = () => {
    const trimmed = name.trim()
    if (!trimmed) return
    const combined = new Set([
      ...agentSelections,
      ...agentInput.split(',').map((a) => a.trim()).filter(Boolean),
    ])
    onUpdate({ name: trimmed, description, agent_ids: [...combined] })
    setEditing(false)
  }

  return (
    <tr>
      <td className="text-(--color-text)">
        {editing ? (
          <Input value={name} onChange={(e) => setName(e.target.value)} disabled={updating || deleting} />
        ) : (
          <div className="min-w-0">
            <div className="font-medium">{org.name}</div>
            {org.description && <div className="truncate text-xs text-(--color-text-muted)">{org.description}</div>}
          </div>
        )}
      </td>
      <td className="text-xs text-(--color-text-muted)">
        {editing ? (
          <div className="space-y-2">
            <Input value={agentInput} onChange={(e) => setAgentInput(e.target.value)} disabled={updating || deleting} />
            <select
              multiple
              size={Math.min(8, Math.max(3, agents.length))}
              className="w-full rounded-lg border border-(--color-border) bg-(--color-surface) p-2 text-[13px] text-(--color-text) focus:border-(--color-accent) focus:outline-none"
              disabled={updating || deleting || agents.length === 0}
              value={[...agentSelections]}
              onChange={(e) => {
                const next = new Set<string>()
                Array.from(e.target.selectedOptions).forEach((opt) => next.add(opt.value))
                setAgentSelections(next)
              }}
            >
              {agents.map((a) => (
                <option key={a.agent_id} value={a.agent_id}>
                  {a.agent_id} — {a.hostname}
                </option>
              ))}
              {agents.length === 0 && <option disabled>No agents available</option>}
            </select>
            <p className="text-[11px] text-(--color-text-muted)">Use Ctrl/Cmd + click to multi-select; manual IDs are merged.</p>
          </div>
        ) : (
          org.agent_ids.length ? (
            <div className="flex max-w-md flex-wrap gap-1">
              {org.agent_ids.slice(0, 6).map((id) => (
                <span key={id} title={id}><Tag>{agents.find((a) => a.agent_id === id)?.hostname ?? `${id.slice(0, 12)}…`}</Tag></span>
              ))}
              {org.agent_ids.length > 6 && <Tag>+{org.agent_ids.length - 6}</Tag>}
            </div>
          ) : <span className="text-(--color-text-dim)">No agents</span>
        )}
      </td>
      <td className="text-(--color-text-muted) text-xs">{org.updated_at ? formatDate(org.updated_at) : '—'}</td>
      <td>
        <div className="flex justify-end gap-2">
          {editing ? (
            <>
              <Button size="sm" variant="primary" onClick={save} disabled={!name.trim()} loading={updating}>Save</Button>
              <Button size="sm" variant="ghost" onClick={() => { setEditing(false); setName(org.name); setDescription(org.description ?? ''); setAgentInput(org.agent_ids.join(', ')); setAgentSelections(new Set(org.agent_ids)) }} disabled={updating}>Cancel</Button>
            </>
          ) : (
            <>
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)} disabled={updating || deleting}><Pencil /> Edit</Button>
              <IconButton size="sm" aria-label={`Delete ${org.name}`} title="Delete organization" onClick={() => setConfirmDelete(true)} disabled={updating || deleting} className="hover:!bg-(--color-red-dim) hover:!text-(--color-red)"><Trash2 /></IconButton>
              {confirmDelete && (
                <ConfirmDialog
                  title="Delete organization"
                  message={`Delete "${org.name}"? Users scoped to it will lose access to its agents.`}
                  confirmLabel="Delete"
                  danger
                  onConfirm={() => { setConfirmDelete(false); onDelete() }}
                  onCancel={() => setConfirmDelete(false)}
                />
              )}
            </>
          )}
        </div>
      </td>
    </tr>
  )
}
