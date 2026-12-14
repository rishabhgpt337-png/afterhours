'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MoreHorizontal, Search, ShieldCheck, ShieldOff, UserCheck, UserX } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Pagination } from '@/components/ui/pagination'
import { Select } from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  const [activeUser, setActiveUser] = useState<AdminUserRow | null>(null)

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
      setActiveUser(null)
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
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid flex-1 gap-2.5 sm:flex sm:flex-wrap sm:items-center">
          <div className="w-full sm:w-72">
            <Input
              aria-label="Search users"
              placeholder="Search name, @username, phone"
              value={query}
              leadingIcon={<Search className="size-4" />}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(1)
              }}
            />
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex">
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
          Showing {startIdx}–{endIdx} of {filtered.length}
        </p>
      </div>

      {pageRows.length === 0 ? (
        <div className="rounded-[var(--radius-card)] border border-dashed border-[var(--border-bright)] p-8 text-center text-sm text-[var(--fg-muted)]">
          No profiles match the active filters.
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {pageRows.map((u) => {
            const isSelf = u.id === currentAdminId
            return (
              <div
                key={u.id}
                className="flex items-center justify-between gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar src={u.avatar} name={u.display_name} size="md" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate font-bold text-[var(--fg)]">
                        {u.display_name}
                        {isSelf ? <span className="ml-1 text-xs text-[var(--acid)]">(You)</span> : null}
                      </p>
                      {u.suspended ? (
                        <Badge variant="destructive">Suspended</Badge>
                      ) : u.is_verified ? (
                        <Badge variant="success">Verified</Badge>
                      ) : u.verification_status === 'pending' ? (
                        <Badge variant="warning">Pending</Badge>
                      ) : (
                        <Badge variant="default">Unverified</Badge>
                      )}
                    </div>
                    <p className="truncate font-mono text-xs text-[var(--fg-muted)]">
                      {ROLE_LABELS[u.role]} · {u.username ? `@${u.username}` : u.id}
                    </p>
                    <p className="num mt-0.5 text-xs text-[var(--fg-muted)]">
                      {u.events_count} events · {u.orders_count} orders · {formatISTDate(u.created_at, { short: true })}
                    </p>
                  </div>
                </div>

                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setActiveUser(u)}
                  aria-label={`Manage ${u.display_name}`}
                >
                  <MoreHorizontal className="size-4" />
                  <span className="hidden sm:inline">Actions</span>
                </Button>
              </div>
            )
          })}
        </div>
      )}

      <Pagination page={safePage} totalPages={totalPages} onPageChange={setPage} />

      {/* Actions Bottom Sheet */}
      <Sheet open={Boolean(activeUser)} onOpenChange={(open) => !open && setActiveUser(null)}>
        <SheetContent side="bottom">
          {activeUser ? (
            <>
              <SheetHeader>
                <SheetTitle>{activeUser.display_name}</SheetTitle>
                <SheetDescription>
                  {activeUser.username ? `@${activeUser.username}` : activeUser.id} · {activeUser.city}
                </SheetDescription>
              </SheetHeader>

              <div className="grid gap-4">
                <Select
                  label="Member Role"
                  value={activeUser.role}
                  disabled={busyId === activeUser.id || activeUser.id === currentAdminId}
                  onChange={(e) =>
                    void runUserAction(activeUser.id, 'change_role', e.target.value as UserRole)
                  }
                  options={USER_ROLES.map((r) => ({ value: r, label: ROLE_LABELS[r] }))}
                />

                <div className="grid gap-2 sm:grid-cols-2">
                  {activeUser.is_verified ? (
                    <Button
                      variant="outline"
                      fullWidth
                      loading={busyId === activeUser.id}
                      onClick={() => void runUserAction(activeUser.id, 'unverify')}
                    >
                      <ShieldOff className="size-4" />
                      Revoke Verified
                    </Button>
                  ) : (
                    <Button
                      variant="primary"
                      fullWidth
                      loading={busyId === activeUser.id}
                      onClick={() => void runUserAction(activeUser.id, 'verify')}
                    >
                      <ShieldCheck className="size-4" />
                      Verify Profile
                    </Button>
                  )}

                  {activeUser.suspended ? (
                    <Button
                      variant="inverted"
                      fullWidth
                      loading={busyId === activeUser.id}
                      onClick={() => void runUserAction(activeUser.id, 'unsuspend')}
                    >
                      <UserCheck className="size-4" />
                      Reinstate User
                    </Button>
                  ) : (
                    <Button
                      variant="destructive"
                      fullWidth
                      disabled={activeUser.id === currentAdminId}
                      loading={busyId === activeUser.id}
                      onClick={() => void runUserAction(activeUser.id, 'suspend')}
                    >
                      <UserX className="size-4" />
                      Suspend User
                    </Button>
                  )}
                </div>
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>
    </div>
  )
}
