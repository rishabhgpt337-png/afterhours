'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { CheckCircle2, Clock, ShieldCheck } from 'lucide-react'
import { DashboardShell } from '@/components/layout/DashboardShell'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import { MUMBAI_AREAS, type Club, type Profile } from '@/lib/types'
import { cn } from '@/lib/utils'
import { getClubNavItems } from './ClubOverviewClient'

const CLUB_PLANS = [
  {
    id: 'basic',
    name: 'Basic Venue',
    price: '₹2,000',
    feeNote: '12% ticketing commission',
    features: ['Verified venue listing', 'Up to 4 VIP table configurations', 'QR door scanner app'],
  },
  {
    id: 'pro',
    name: 'Pro Superclub',
    price: '₹5,000',
    feeNote: '10-12% ticketing commission',
    features: ['Unlimited VIP tables & deposits', 'Promoter tracking & discount codes', 'Full Recharts analytics'],
    recommended: true,
  },
] as const

export interface ClubOnboardingClientProps {
  user: Profile | null
  demoMode: boolean
  existingClub: Club | null
}

export function ClubOnboardingClient({
  user,
  demoMode,
  existingClub,
}: ClubOnboardingClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [name, setName] = useState(existingClub?.name || '')
  const [area, setArea] = useState(existingClub?.area || 'Bandra West')
  const [address, setAddress] = useState(existingClub?.address || '')
  const [description, setDescription] = useState(existingClub?.description || '')
  const [instagram, setInstagram] = useState(existingClub?.socials?.instagram || '')
  const [cover, setCover] = useState(
    existingClub?.cover ||
      'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80'
  )
  const [razorpayAccountId, setRazorpayAccountId] = useState(user?.razorpay_account_id || '')
  const [subscriptionTier, setSubscriptionTier] = useState<'basic' | 'pro'>(
    existingClub?.subscription_tier === 'basic' ? 'basic' : 'pro'
  )
  const [saving, setSaving] = useState(false)

  const submitOnboarding = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch('/api/club', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'onboarding-submit',
          clubId: existingClub?.id,
          name,
          area,
          address,
          description,
          instagram,
          cover,
          razorpayAccountId,
          subscriptionTier,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Could not submit onboarding.')
      toast({
        title: existingClub ? 'Venue profile updated' : 'Club onboarding submitted',
        description: demoMode
          ? 'Venue verified and subscription active in Demo Mode.'
          : 'KYC submitted for Afterhours review.',
        variant: 'success',
      })
      router.push('/club')
      router.refresh()
    } catch (err) {
      toast({ title: 'Submission failed', description: (err as Error).message, variant: 'destructive' })
    } finally {
      setSaving(false)
    }
  }

  const verified = existingClub?.verification_status === 'verified'
  const subActive = existingClub?.subscription_status === 'active'
  const kycDone = Boolean(razorpayAccountId.trim())

  return (
    <DashboardShell
      workspace="club"
      title="Venue & KYC Onboarding"
      subtitle="Verify your Mumbai club, link Razorpay Route settlement, and choose your monthly plan."
      navItems={getClubNavItems(0)}
      user={user ? { name: user.display_name, avatar: user.avatar, role: user.role } : null}
      demoMode={demoMode}
    >
      <div className="grid gap-6">
        {/* Verification Status Tracker */}
        <div className="grid gap-3 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5 sm:grid-cols-3">
          <div className="flex items-center gap-3">
            {existingClub ? (
              <CheckCircle2 aria-hidden="true" className="size-5 text-[var(--success)]" />
            ) : (
              <Clock aria-hidden="true" className="size-5 text-[var(--fg-muted)]" />
            )}
            <div>
              <p className="text-sm font-medium text-[var(--fg)]">1. Venue Details</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {existingClub ? existingClub.name : 'Pending submission'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {kycDone && verified ? (
              <CheckCircle2 aria-hidden="true" className="size-5 text-[var(--success)]" />
            ) : (
              <ShieldCheck aria-hidden="true" className="size-5 text-[var(--warning)]" />
            )}
            <div>
              <p className="text-sm font-medium text-[var(--fg)]">2. Razorpay Route KYC</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {razorpayAccountId ? razorpayAccountId : 'Link acc_... ID'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {subActive ? (
              <CheckCircle2 aria-hidden="true" className="size-5 text-[var(--success)]" />
            ) : (
              <Clock aria-hidden="true" className="size-5 text-[var(--fg-muted)]" />
            )}
            <div>
              <p className="text-sm font-medium text-[var(--fg)]">3. SaaS Plan</p>
              <p className="text-xs text-[var(--fg-muted)]">
                {subActive ? `${existingClub?.subscription_tier.toUpperCase()} active` : 'Select plan below'}
              </p>
            </div>
          </div>
        </div>

        <form onSubmit={submitOnboarding} className="grid gap-6 lg:grid-cols-[1.35fr_1fr]">
          <div className="grid gap-4 rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Venue &amp; Settlement Profile
            </h2>

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Club / Venue name"
                required
                placeholder="e.g. Kitty Su Mumbai"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
              <Select
                label="Mumbai area"
                required
                value={area}
                onChange={(e) => setArea(e.target.value)}
                options={MUMBAI_AREAS.map((a) => ({ value: a, label: a }))}
              />
            </div>

            <Input
              label="Full street address"
              required
              placeholder="Building, road, locality, Mumbai PIN"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />

            <Textarea
              label="Club description"
              required
              placeholder="Sound system, room capacity, signature nights, dress code..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <div className="grid gap-4 sm:grid-cols-2">
              <Input
                label="Instagram handle"
                placeholder="@kittysumumbai"
                value={instagram}
                onChange={(e) => setInstagram(e.target.value)}
              />
              <Input
                label="Razorpay Route Account ID"
                placeholder="acc_DemoClubVikram01"
                helper="Required for automated bank settlement splits"
                className="font-mono"
                value={razorpayAccountId}
                onChange={(e) => setRazorpayAccountId(e.target.value)}
              />
            </div>

            <Input
              label="Cover photo URL"
              required
              value={cover}
              onChange={(e) => setCover(e.target.value)}
            />
          </div>

          {/* Subscription Plan */}
          <div className="grid gap-4 self-start rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Club Subscription Plan
            </h2>

            <div className="grid gap-3">
              {CLUB_PLANS.map((plan) => {
                const selected = subscriptionTier === plan.id
                return (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => setSubscriptionTier(plan.id)}
                    className={cn(
                      'grid gap-2 rounded-[var(--radius-sm)] border p-4 text-left transition-colors',
                      selected
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg)] hover:border-[var(--border-bright)]'
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-semibold text-[var(--fg)]">
                        {plan.name}
                      </span>
                      <div className="flex items-center gap-2">
                        {'recommended' in plan && plan.recommended ? (
                          <Badge variant="accent">Pro</Badge>
                        ) : null}
                        <span className="num font-display text-base font-semibold text-[var(--fg)]">
                          {plan.price}/mo
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-[var(--fg-muted)]">{plan.feeNote}</p>
                    <ul className="grid gap-1 pt-1 text-xs text-[var(--fg-muted)]">
                      {plan.features.map((f) => (
                        <li key={f}>· {f}</li>
                      ))}
                    </ul>
                  </button>
                )
              })}
            </div>

            <Button type="submit" variant="inverted" fullWidth loading={saving}>
              {existingClub ? 'Save Venue & Plan' : 'Submit Verification & Activate'}
            </Button>
          </div>
        </form>
      </div>
    </DashboardShell>
  )
}
