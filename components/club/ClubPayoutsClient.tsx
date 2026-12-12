'use client'

import { useState } from 'react'
import { Plus, UserMinus } from 'lucide-react'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { StatCard, StatStrip } from '@/components/ui/stat-card'
import { useToast } from '@/components/ui/toast'
import {
  formatISTDate,
  moneyAlways,
  type Club,
  type ClubStaff,
  type DiscountCode,
  type Payout,
  type Profile,
} from '@/lib/types'
import { getClubNavItems } from './ClubOverviewClient'

export interface ClubPayoutsClientProps {
  user: Profile
  demoMode: boolean
  clubs: Club[]
  payouts: Array<Payout & { club_name: string | null; event_title: string | null }>
  staff: Array<ClubStaff & { club_name: string }>
  discountCodes: DiscountCode[]
}

export function ClubPayoutsClient({
  user,
  demoMode,
  clubs,
  payouts,
  staff: initialStaff,
  discountCodes: initialCodes,
}: ClubPayoutsClientProps) {
  const { toast } = useToast()
  const [staff, setStaff] = useState(initialStaff)
  const [discountCodes, setDiscountCodes] = useState(initialCodes)

  const [inviteClubId, setInviteClubId] = useState(clubs[0]?.id || '')
  const [inviteHandle, setInviteHandle] = useState('')
  const [inviteRole, setInviteRole] = useState<'scanner' | 'manager' | 'promoter_manager'>('scanner')
  const [busyId, setBusyId] = useState<string | null>(null)

  const [newCode, setNewCode] = useState('')
  const [newCodeType, setNewCodeType] = useState<'percent' | 'flat'>('percent')
  const [newCodeVal, setNewCodeVal] = useState(10)

  const processedPaise = payouts
    .filter((p) => p.status === 'processed')
    .reduce((s, p) => s + p.amount_paise, 0)
  const onHoldPaise = payouts
    .filter((p) => p.status === 'on_hold')
    .reduce((s, p) => s + p.amount_paise, 0)
  const pendingPaise = payouts
    .filter((p) => p.status === 'pending')
    .reduce((s, p) => s + p.amount_paise, 0)
  const avgCommissionPct =
    clubs.length > 0
      ? (clubs.reduce((s, c) => s + c.commission_bps, 0) / clubs.length / 100).toFixed(1)
      : '12.0'

  const handleInviteStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteClubId || !inviteHandle.trim()) return
    setBusyId('invite-staff')
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'invite-staff',
          clubId: inviteClubId,
          inviteEmailOrUsername: inviteHandle,
          role: inviteRole,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Invite failed.')
      toast({ title: 'Staff invite sent', variant: 'success' })
      setInviteHandle('')
      const refreshed = await fetch('/api/club')
      if (refreshed.ok) {
        const d = (await refreshed.json()) as { staff: Array<ClubStaff & { club_name: string }> }
        setStaff(d.staff)
      }
    } catch (err) {
      toast({ title: 'Failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleRevokeStaff = async (staffId: string, clubId: string) => {
    setBusyId(staffId)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'revoke-staff', staffId, clubId }),
      })
      if (!res.ok) throw new Error('Could not revoke access.')
      setStaff((prev) => prev.map((s) => (s.id === staffId ? { ...s, status: 'revoked' } : s)))
      toast({ title: 'Staff access revoked', variant: 'default' })
    } catch (err) {
      toast({ title: 'Failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  const handleCreateCode = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!inviteClubId || !newCode.trim()) return
    setBusyId('create-code')
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'save-discount-code',
          clubId: inviteClubId,
          code: newCode,
          discount_type: newCodeType,
          discount_value: newCodeType === 'flat' ? Math.round(newCodeVal * 100) : newCodeVal,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not create code.')
      toast({ title: `Code ${newCode.toUpperCase()} created`, variant: 'success' })
      setNewCode('')
      const refreshed = await fetch('/api/club')
      if (refreshed.ok) {
        const d = (await refreshed.json()) as { discountCodes: DiscountCode[] }
        setDiscountCodes(d.discountCodes)
      }
    } catch (err) {
      toast({ title: 'Failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setBusyId(null)
    }
  }

  return (
    <DashboardShell
      workspace="club"
      title="Payouts, Staff & Codes"
      subtitle={`Razorpay Route account: ${user.razorpay_account_id || 'Pending KYC'}`}
      navItems={getClubNavItems(0)}
      user={{ name: user.display_name, avatar: user.avatar, role: user.role }}
      demoMode={demoMode}
    >
      <div className="grid gap-6">
        <StatStrip columns={4}>
          <StatCard label="Settled payouts" value={moneyAlways(processedPaise)} lead />
          <StatCard label="On hold (24h post-event)" value={moneyAlways(onHoldPaise)} />
          <StatCard label="Pending transfer" value={moneyAlways(pendingPaise)} />
          <StatCard label="Club commission rate" value={`${avgCommissionPct}%`} />
        </StatStrip>

        {/* Payout Ledger */}
        <section className="rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)]">
          <div className="border-b border-[var(--border)] px-5 py-4">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Settlement Ledger
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-5 py-2.5 font-normal">Event / Venue</th>
                  <th className="px-4 py-2.5 font-normal">Status</th>
                  <th className="px-4 py-2.5 font-normal">Transfer ID</th>
                  <th className="px-4 py-2.5 font-normal">Hold Release (IST)</th>
                  <th className="num px-5 py-2.5 font-normal">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {payouts.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-5 py-8 text-center text-xs text-[var(--fg-muted)]">
                      No settlements recorded yet.
                    </td>
                  </tr>
                ) : (
                  payouts.map((py) => (
                    <tr key={py.id} className="hover:bg-[var(--bg-raised)]/40">
                      <td className="px-5 py-3">
                        <p className="font-medium text-[var(--fg)]">
                          {py.event_title || py.club_name || 'Club Settlement'}
                        </p>
                        <p className="font-mono text-xs text-[var(--fg-muted)]">{py.id}</p>
                      </td>
                      <td className="px-4 py-3">
                        <Badge
                          variant={
                            py.status === 'processed'
                              ? 'success'
                              : py.status === 'reversed' || py.status === 'failed'
                                ? 'destructive'
                                : 'warning'
                          }
                        >
                          {py.status}
                        </Badge>
                      </td>
                      <td className="px-4 py-3 font-mono text-xs text-[var(--fg-muted)]">
                        {py.transfer_id || '—'}
                      </td>
                      <td className="px-4 py-3 text-xs text-[var(--fg-muted)] whitespace-nowrap">
                        {py.hold_until ? formatISTDate(py.hold_until) : '—'}
                      </td>
                      <td className="num px-5 py-3 font-medium text-[var(--fg)]">
                        {moneyAlways(py.amount_paise)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Staff Invite & Access Management */}
        <section className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Club Staff &amp; Gate Scanners
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Invite door scanners, club managers, and promoter managers.
            </p>
          </div>

          <form onSubmit={handleInviteStaff} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <Select
              label="Venue"
              value={inviteClubId}
              onChange={(e) => setInviteClubId(e.target.value)}
              options={clubs.map((c) => ({ value: c.id, label: c.name }))}
            />
            <Input
              label="Username or email"
              placeholder="@nikhil_door"
              value={inviteHandle}
              onChange={(e) => setInviteHandle(e.target.value)}
            />
            <Select
              label="Role"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as 'scanner' | 'manager' | 'promoter_manager')
              }
              options={[
                { value: 'scanner', label: 'Scanner' },
                { value: 'manager', label: 'Manager' },
                { value: 'promoter_manager', label: 'Promoter Manager' },
              ]}
            />
            <Button type="submit" variant="inverted" loading={busyId === 'invite-staff'}>
              <Plus aria-hidden="true" className="size-3.5" />
              Invite staff
            </Button>
          </form>

          <div className="overflow-x-auto border-t border-[var(--border)] pt-3">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-4 py-2 font-normal">Member</th>
                  <th className="px-4 py-2 font-normal">Venue</th>
                  <th className="px-4 py-2 font-normal">Role</th>
                  <th className="px-4 py-2 font-normal">Status</th>
                  <th className="px-4 py-2 text-right font-normal">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {staff.map((s) => (
                  <tr key={s.id}>
                    <td className="px-4 py-2.5">
                      <p className="font-medium text-[var(--fg)]">
                        {s.display_name || s.invite_email || 'Pending invite'}
                      </p>
                      <p className="text-xs text-[var(--fg-muted)]">
                        {s.username ? `@${s.username}` : s.invite_email || ''}
                      </p>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-[var(--fg-muted)]">{s.club_name}</td>
                    <td className="px-4 py-2.5 text-xs text-[var(--fg)]">{s.role}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={s.status === 'active' ? 'success' : s.status === 'revoked' ? 'destructive' : 'warning'}>
                        {s.status}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {s.status !== 'revoked' ? (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busyId === s.id}
                          onClick={() => void handleRevokeStaff(s.id, s.club_id)}
                        >
                          <UserMinus aria-hidden="true" className="size-3.5" />
                          Revoke
                        </Button>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* Club Discount Codes */}
        <section className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
          <h2 className="font-display text-base font-semibold text-[var(--fg)]">
            Venue Discount Codes ({discountCodes.length})
          </h2>

          <form onSubmit={handleCreateCode} className="grid gap-3 sm:grid-cols-4 sm:items-end">
            <Input
              label="Code"
              placeholder="AERVIP20"
              className="font-mono uppercase"
              value={newCode}
              onChange={(e) => setNewCode(e.target.value.toUpperCase())}
            />
            <Select
              label="Discount type"
              value={newCodeType}
              onChange={(e) => setNewCodeType(e.target.value as 'percent' | 'flat')}
              options={[
                { value: 'percent', label: 'Percentage (%)' },
                { value: 'flat', label: 'Flat INR (₹)' },
              ]}
            />
            <Input
              label={newCodeType === 'percent' ? 'Percent' : 'Amount (INR)'}
              type="number"
              min={1}
              value={newCodeVal}
              onChange={(e) => setNewCodeVal(Number(e.target.value) || 1)}
            />
            <Button type="submit" variant="inverted" loading={busyId === 'create-code'}>
              Create code
            </Button>
          </form>

          <div className="overflow-x-auto border-t border-[var(--border)] pt-3">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-[var(--border)] text-left text-xs font-normal text-[var(--fg-muted)]">
                  <th className="px-4 py-2 font-normal">Code</th>
                  <th className="px-4 py-2 font-normal">Value</th>
                  <th className="num px-4 py-2 font-normal">Redemptions</th>
                  <th className="px-4 py-2 font-normal">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border)]">
                {discountCodes.map((dc) => (
                  <tr key={dc.id}>
                    <td className="px-4 py-2.5 font-mono text-xs font-semibold text-[var(--fg)]">
                      {dc.code}
                    </td>
                    <td className="num px-4 py-2.5 text-xs text-[var(--fg)]">
                      {dc.discount_type === 'percent'
                        ? `${dc.discount_value}%`
                        : moneyAlways(dc.discount_value)}
                    </td>
                    <td className="num px-4 py-2.5 text-xs text-[var(--fg-muted)]">
                      {dc.used_count} / {dc.max_uses ?? '∞'}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={dc.active ? 'success' : 'default'}>
                        {dc.active ? 'active' : 'paused'}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </DashboardShell>
  )
}
