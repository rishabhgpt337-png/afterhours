'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Search, ShieldCheck, ShieldOff, UserCheck, UserX } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select } from '@/components/ui/select'
import { useToast } from '@/components/ui/toast'
import { USER_ROLES, formatISTDate, type UserRole } from '@/lib/types'
import { postAdminAction } from './admin-client-api'
import type { AdminUserRow } from './admin-types'

const PAGE_SIZE = 20

const ROLE_LABELS: Record<UserRole, string> = {
  attendee: 'Attendee',
  host: 'House Host',
  club_owner: 'Club Owner',
  promoter: 'Promoter',
  staff: 'Door Staff',
  admin: 'Admin',
}

export function AdminUsersClient({
  users,
  currentAdminId,
}: {
  users: AdminUserRow[]
  currentAdminId: string
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [roleFilter, setRoleFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const [page, setPage] = useState(1)
  const [busyId, setBusyId] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false
      if (statusFilter === 'verified' && (!u.is_verified || u.suspended)) return false
      if (statusFilter === 'pending' && u.verification_status !== 'pending') return false
      if (statusFilter === 'suspended' && !u.suspended) return false
      if (!q) return true
      return (
        u.display_name.toLowerCase().includes(q) ||
        (u.username || '').toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q)
      )
    })
  }, [users, query, roleFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages)
  const pageRows = filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE)

  async function runUserAction(
    userId: string,
    operation: 'verify' | 'unverify' | 'suspend' | 'unsuspend' | 'change_role',
    role?: UserRole
  ) {
    setBusyId(userId)
    try {
      await postAdminAction({ action: 'user-action', userId, operation, role })
      toast({
        title: 'Profile updated',
        description: `Applied ${operation.replace('_', ' ')} for ${userId}.`,
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({
        title: 'User action failed',
        description: err instanceof Error ? err.message : 'Unable to update user.',
        variant: 'destructive',
      })
    } finally {
      setBusyId(null)
    }
  }

  const startIdx = filtered.length === 0 ? 0 : (safePage - 1) * PAGE_SIZE + 1
  const endIdx = Math.min(filtered.length, safePage * PAGE_SIZE)

  return (
    <div className="space-y-4">
      {/* Filter Toolbar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="w-full sm:w-72">
            <Input
              aria-label="Search users"
              placeholder="Search name, @username, phone, ID"
              value={query}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className="w-40">
            <Select
              aria-label="Filter by role"
              value={roleFilter}
              onChange={(e) => {
                setRoleFilter(e.target.value)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All roles' },
                ...USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] })),
              ]}
            />
          </div>
          <div className="w-40">
            <Select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value)
                setPage(1)
              }}
              options={[
                { value: 'all', label: 'All statuses' },
                { value: 'verified', label: 'Verified' },
                { value: 'pending', label: 'Pending KYC' },
                { value: 'suspended', label: 'Suspended' },
              ]}
            />
          </div>
        </div>
        <p className="num text-xs text-[var(--fg-muted)]">
          Showing {startIdx}–{endIdx} of {filtered.length} profiles
        </p>
      </div>

      {/* Dense Users Table */}
      <Panel className="overflow-hidden p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[var(--border)] text-xs text-[var(--fg-muted)]">
                <th className="px-5 py-3 font-medium">Member</th>
                <th className="px-4 py-3 font-medium">Role</th>
                <th className="px-4 py-3 font-medium">Status</th>
                <th className="px-4 py-3 text-right font-medium">Events</th>
                <th className="px-4 py-3 text-right font-medium">Orders</th>
                <th className="px-4 py-3 font-medium">Joined</th>
                <th className="px-5 py-3 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)]">
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-10 text-center text-sm text-[var(--fg-muted)]">
                    No profiles match the active filters.
                  </td>
                </tr>
              ) : (
                pageRows.map((u) => {
                  const isSelf = u.id === currentAdminId
                  const busy = busyId === u.id
                  return (
                    <tr key={u.id}>
                      <td className="px-5 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar src={u.avatar} name={u.display_name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate font-medium text-[var(--fg)]">
                              {u.display_name}
                              {isSelf ? (
                                <span className="ml-1.5 text-xs text-[var(--fg-muted)]">(You)</span>
                              ) : null}
                            </p>
                            <p className="truncate font-mono text-xs text-[var(--fg-muted)]">
                              {u.username ? `@${u.username}` : u.id} · {u.city}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <select
                          aria-label={`Role for ${u.display_name}`}
                          value={u.role}
                          disabled={busy || isSelf}
                          onChange={(e) =>
                            runUserAction(u.id, 'change_role', e.target.value as UserRole)
                          }
                          className="min-h-[34px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg)] px-2.5 text-xs text-[var(--fg)] disabled:opacity-50"
                        >
                          {USER_ROLES.map((r) => (
                            <option key={r} value={r}>
                              {ROLE_LABELS[r]}
                            </option>
                          ))}
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        {u.suspended ? (
                          <Badge variant="destructive">Suspended</Badge>
                        ) : u.is_verified ? (
                          <Badge variant="success">Verified</Badge>
                        ) : u.verification_status === 'pending' ? (
                          <Badge variant="warning">Pending KYC</Badge>
                        ) : (
                          <Badge variant="default">Unverified</Badge>
                        )}
                      </td>
                      <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                        {u.events_count}
                      </td>
                      <td className="num px-4 py-3 text-right font-mono text-xs text-[var(--fg)]">
                        {u.orders_count}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {formatISTDate(u.created_at, { short: true })}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {u.is_verified ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="min-h-[34px] px-2.5"
                              disabled={busy}
                              onClick={() => runUserAction(u.id, 'unverify')}
                              title="Revoke verified badge"
                            >
                              <ShieldOff className="size-3.5" />
                              Unverify
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-h-[34px] px-2.5"
                              disabled={busy}
                              onClick={() => runUserAction(u.id, 'verify')}
                              title="Mark profile verified"
                            >
                              <ShieldCheck className="size-3.5" />
                              Verify
                            </Button>
                          )}

                          {u.suspended ? (
                            <Button
                              size="sm"
                              variant="outline"
                              className="min-h-[34px] px-2.5"
                              disabled={busy}
                              onClick={() => runUserAction(u.id, 'unsuspend')}
                            >
                              <UserCheck className="size-3.5" />
                              Reinstate
                            </Button>
                          ) : (
                            <Button
                              size="sm"
                              variant="destructive"
                              className="min-h-[34px] px-2.5"
                              disabled={busy || isSelf}
                              onClick={() => runUserAction(u.id, 'suspend')}
                            >
                              <UserX className="size-3.5" />
                              Suspend
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />
    </div>
  )
}
