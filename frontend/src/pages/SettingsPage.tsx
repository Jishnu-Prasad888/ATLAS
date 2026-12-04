import { useState, type FormEvent } from 'react'
import { authApi } from '@/api'
import { ApiError } from '@/api'
import { useAuthStore } from '@/store/authStore'
import { useUiStore } from '@/store/uiStore'
import { PageHeader } from '@/components/layout/AppLayout'
import {
  Card,
  Button,
  Input,
  SectionHeader,
  KvRow,
} from '@/components/common'
import { AlertTriangle, KeyRound, Moon, Sun } from 'lucide-react'
import { validatePassword, mapServerErrors } from '@/utils'
import { useCopyToClipboard } from '@/hooks'
import { env } from '@/config/env'

export function SettingsPage() {
  const { user } = useAuthStore()
  const addNotification = useUiStore((s) => s.addNotification)
  const theme = useUiStore((s) => s.theme)
  const setTheme = useUiStore((s) => s.setTheme)
  const [recoveryKey, setRecoveryKey] = useState<string | null>(null)
  const [generatingKey, setGeneratingKey] = useState(false)
  const { copied, copy } = useCopyToClipboard()
  const [confirmed, setConfirmed] = useState(false)

  const handleGenerateKey = async () => {
    setGeneratingKey(true)
    try {
      const res = await authApi.generateRecoveryKey()
      setRecoveryKey(res.recovery_key)
      setConfirmed(false)
    } catch (e: unknown) {
      addNotification({ type: 'error', title: 'Failed to generate key', message: e instanceof Error ? e.message : undefined })
    } finally {
      setGeneratingKey(false)
    }
  }

  return (
    <div className="page-stack">
      <PageHeader title="Settings" subtitle="Your account, appearance and security" />

      <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-2">
        <div className="space-y-4">
          <Card>
            <SectionHeader title="Account" />
            <div className="flex items-center gap-3">
              <span className="grid size-11 place-items-center rounded-full bg-(--color-accent-dim) text-sm font-semibold text-(--color-accent)">
                {(user?.username ?? '?').slice(0, 2).toUpperCase()}
              </span>
              <div>
                <div className="text-sm font-semibold text-(--color-text)">{user?.username ?? '--'}</div>
                <div className="text-[13px] capitalize text-(--color-text-muted)">{user?.role ?? '--'}</div>
              </div>
            </div>
          </Card>

          <Card>
            <SectionHeader title="Appearance" description="Choose how ATLAS looks on this device" />
            <div className="grid grid-cols-2 gap-3">
              {(['dark', 'light'] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  aria-pressed={theme === t}
                  className={`group overflow-hidden rounded-lg border text-left transition-colors ${theme === t ? 'border-(--color-accent) ring-2 ring-(--color-accent)/20' : 'border-(--color-border) hover:border-(--color-border-strong)'}`}
                >
                  <div className={`flex h-20 gap-1.5 p-2 ${t === 'dark' ? 'bg-[#0b0c0e]' : 'bg-[#f5f6f8]'}`}>
                    <div className={`w-1/4 rounded ${t === 'dark' ? 'bg-[#121418]' : 'bg-white'}`} />
                    <div className="flex flex-1 flex-col gap-1.5">
                      <div className={`h-3 w-2/3 rounded ${t === 'dark' ? 'bg-[#1f232a]' : 'bg-[#e2e5e9]'}`} />
                      <div className={`flex-1 rounded ${t === 'dark' ? 'bg-[#121418]' : 'bg-white'}`} />
                    </div>
                  </div>
                  <div className="flex items-center gap-2 px-3 py-2 text-[13px] font-medium text-(--color-text)">
                    {t === 'dark' ? <Moon className="size-3.5" /> : <Sun className="size-3.5" />}
                    {t === 'dark' ? 'Dark' : 'Light'}
                  </div>
                </button>
              ))}
            </div>
          </Card>

          <Card>
            <SectionHeader title="Connection" description="Set at build time through environment variables" />
            <KvRow label="API base" value={<span className="font-mono text-xs">{env.restBase || 'Same origin (proxy)'}</span>} />
            <KvRow label="WebSocket" value={<span className="break-all font-mono text-xs">{env.wsUrl}</span>} />
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <SectionHeader title="Change password" />
            <PasswordChangeForm />
          </Card>

          <Card>
            <SectionHeader title="Recovery key" description="Reset your password without an administrator. A new key replaces the old one." />

            {recoveryKey ? (
              <div className="space-y-3">
                <div className="flex items-start gap-2 rounded-lg border border-(--color-yellow)/35 bg-(--color-yellow-dim) px-3 py-2.5 text-[13px] text-(--color-text)">
                  <AlertTriangle className="mt-0.5 size-4 shrink-0 text-(--color-yellow)" />
                  Save this key now. It will not be shown again.
                </div>
                <div className="rounded-lg border border-(--color-border) bg-(--color-surface-2) p-3">
                  <p className="select-all break-all text-center font-mono text-sm tracking-wider text-(--color-text)">
                    {recoveryKey}
                  </p>
                </div>
                <Button variant="secondary" size="sm" className="w-full" onClick={() => copy(recoveryKey)}>
                  {copied ? 'Copied' : 'Copy to clipboard'}
                </Button>
                <label className="flex cursor-pointer items-start gap-2">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-0.5 accent-(--color-accent)"
                  />
                  <span className="text-[13px] text-(--color-text-muted)">I have saved this key in a secure location.</span>
                </label>
                {confirmed && (
                  <Button variant="primary" size="sm" className="w-full" onClick={() => setRecoveryKey(null)}>
                    Done
                  </Button>
                )}
              </div>
            ) : (
              <Button variant="secondary" size="sm" onClick={handleGenerateKey} loading={generatingKey}>
                <KeyRound /> Generate recovery key
              </Button>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function PasswordChangeForm() {
  const addNotification = useUiStore((s) => s.addNotification)
  const [oldPassword, setOldPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [loading, setLoading] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setErrors({})

    const fieldErrors: Record<string, string> = {}
    if (!oldPassword) fieldErrors.old_password = 'Current password is required.'
    const pwErr = validatePassword(newPassword)
    if (pwErr) fieldErrors.new_password = pwErr
    if (newPassword !== confirmPassword) fieldErrors.confirm = 'Passwords do not match.'

    if (Object.keys(fieldErrors).length > 0) {
      setErrors(fieldErrors)
      return
    }

    setLoading(true)
    try {
      await authApi.changePassword(oldPassword, newPassword)
      addNotification({ type: 'success', title: 'Password changed successfully' })
      setOldPassword('')
      setNewPassword('')
      setConfirmPassword('')
    } catch (err) {
      if (err instanceof ApiError && err.body) {
        setErrors(mapServerErrors(err.body as Record<string, string | string[]>))
      } else {
        setErrors({ _global: err instanceof Error ? err.message : 'Failed to change password' })
      }
    } finally {
      setLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3" noValidate>
      {errors._global && (
        <p className="text-xs text-(--color-red)">{errors._global}</p>
      )}
      <Input
        label="Current password"
        type="password"
        value={oldPassword}
        onChange={(e) => setOldPassword(e.target.value)}
        error={errors.old_password}
        autoComplete="current-password"
        disabled={loading}
      />
      <Input
        label="New password"
        type="password"
        value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)}
        error={errors.new_password}
        hint="Minimum 12 characters"
        autoComplete="new-password"
        disabled={loading}
      />
      <Input
        label="Confirm new password"
        type="password"
        value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)}
        error={errors.confirm}
        autoComplete="new-password"
        disabled={loading}
      />
      <Button type="submit" variant="primary" size="sm" loading={loading}>
        Update password
      </Button>
    </form>
  )
}
