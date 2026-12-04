import { PageHeader } from '@/components/layout/AppLayout'
import { Card, EmptyState } from '@/components/common'
import { useAuthStore } from '@/store/authStore'

export function ReportsPage() {
  const { user } = useAuthStore()
  const role = user?.role ?? 'viewer'

  return (
    <div className="page-stack">
      <PageHeader
        title="Reports"
        subtitle="Read-only access to assigned resources"
      />

      <Card className="space-y-2">
        <p className="text-sm text-(--color-text) leading-relaxed">
          Reports are scoped to the organizations and agents assigned to your account. Exports and administrative
          controls are hidden for {role === 'guest' ? 'guest' : 'non-administrator'} roles.
        </p>
        <EmptyState message="No reports yet" detail="Reporting data will appear here once it is available from the server." />
      </Card>
    </div>
  )
}
