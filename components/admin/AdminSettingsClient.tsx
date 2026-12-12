'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Panel } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { formatISTDate, moneyAlways, type PlatformConfig } from '@/lib/types'
import { postAdminAction } from './admin-client-api'

const settingsSchema = z.object({
  default_commission_bps: z.number().int().min(0).max(5000),
  club_commission_bps: z.number().int().min(0).max(5000),
  gateway_fee_bps: z.number().int().min(0).max(2000),
  promoter_default_bps: z.number().int().min(0).max(5000),
  club_basic_fee_paise: z.number().int().min(0).max(10_000_000),
  club_pro_fee_paise: z.number().int().min(0).max(20_000_000),
  club_enterprise_fee_paise: z.number().int().min(0).max(50_000_000),
  payout_hold_hours: z.number().int().min(0).max(720),
})

type SettingsFormValues = z.infer<typeof settingsSchema>

function previewBreakdown(unitPaise: number, commissionBps: number, gatewayBps: number, promoterBps: number) {
  const safeComm = Number.isFinite(commissionBps) ? Math.max(0, commissionBps) : 0
  const safeGw = Number.isFinite(gatewayBps) ? Math.max(0, gatewayBps) : 0
  const safeProm = Number.isFinite(promoterBps) ? Math.max(0, promoterBps) : 0
  const platformFeePaise = Math.round((unitPaise * safeComm) / 10000)
  const gatewayFeePaise = Math.round((unitPaise * safeGw) / 10000)
  const totalPaise = unitPaise + gatewayFeePaise
  const organizerNetPaise = Math.max(0, unitPaise - platformFeePaise)
  const promoterEstPaise = Math.round((unitPaise * safeProm) / 10000)
  return {
    unitPaise,
    platformFeePaise,
    gatewayFeePaise,
    totalPaise,
    organizerNetPaise,
    promoterEstPaise,
  }
}

export function AdminSettingsClient({ config }: { config: PlatformConfig }) {
  const router = useRouter()
  const { toast } = useToast()
  const [savedAt, setSavedAt] = useState<string | null>(null)

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      default_commission_bps: config.default_commission_bps,
      club_commission_bps: config.club_commission_bps,
      gateway_fee_bps: config.gateway_fee_bps,
      promoter_default_bps: config.promoter_default_bps,
      club_basic_fee_paise: config.club_basic_fee_paise,
      club_pro_fee_paise: config.club_pro_fee_paise,
      club_enterprise_fee_paise: config.club_enterprise_fee_paise,
      payout_hold_hours: config.payout_hold_hours,
    },
  })

  const values = watch()
  const ticketPreview = previewBreakdown(
    150000,
    values.default_commission_bps,
    values.gateway_fee_bps,
    values.promoter_default_bps
  )
  const vipPreview = previewBreakdown(
    2500000,
    values.club_commission_bps,
    values.gateway_fee_bps,
    values.promoter_default_bps
  )

  async function onSubmit(data: SettingsFormValues) {
    try {
      const res = await postAdminAction<{ config?: PlatformConfig }>({
        action: 'update-config',
        ...data,
      })
      if (res.config) {
        reset({
          default_commission_bps: res.config.default_commission_bps,
          club_commission_bps: res.config.club_commission_bps,
          gateway_fee_bps: res.config.gateway_fee_bps,
          promoter_default_bps: res.config.promoter_default_bps,
          club_basic_fee_paise: res.config.club_basic_fee_paise,
          club_pro_fee_paise: res.config.club_pro_fee_paise,
          club_enterprise_fee_paise: res.config.club_enterprise_fee_paise,
          payout_hold_hours: res.config.payout_hold_hours,
        })
      }
      setSavedAt(new Date().toISOString())
      toast({
        title: 'Platform pricing saved',
        description: 'New fee and payout rates are now active at checkout.',
        variant: 'success',
      })
      router.refresh()
    } catch (err) {
      toast({
        title: 'Failed to save config',
        description: err instanceof Error ? err.message : 'Unable to save platform settings.',
        variant: 'destructive',
      })
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6 lg:col-span-2">
        <Panel className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-4">
            <div>
              <h2 className="text-base font-semibold text-[var(--fg)]">
                Commission &amp; gateway rates
              </h2>
              <p className="text-xs text-[var(--fg-muted)]">
                Stored in integer basis points (100 bps = 1.00%). Applied immediately to new orders.
              </p>
            </div>
            <span className="text-xs text-[var(--fg-muted)]">
              Updated {formatISTDate(savedAt || config.updated_at)}
            </span>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Host commission (bps)"
              type="number"
              min={0}
              max={5000}
              helper={`Currently ${((values.default_commission_bps || 0) / 100).toFixed(2)}% on indie / house events`}
              error={errors.default_commission_bps?.message}
              className="num font-mono"
              {...register('default_commission_bps', { valueAsNumber: true })}
            />
            <Input
              label="Club default commission (bps)"
              type="number"
              min={0}
              max={5000}
              helper={`Currently ${((values.club_commission_bps || 0) / 100).toFixed(2)}% when club has no custom override`}
              error={errors.club_commission_bps?.message}
              className="num font-mono"
              {...register('club_commission_bps', { valueAsNumber: true })}
            />
            <Input
              label="Gateway pass-through (bps)"
              type="number"
              min={0}
              max={2000}
              helper={`Currently ${((values.gateway_fee_bps || 0) / 100).toFixed(2)}% added at buyer checkout`}
              error={errors.gateway_fee_bps?.message}
              className="num font-mono"
              {...register('gateway_fee_bps', { valueAsNumber: true })}
            />
            <Input
              label="Promoter default commission (bps)"
              type="number"
              min={0}
              max={5000}
              helper={`Currently ${((values.promoter_default_bps || 0) / 100).toFixed(2)}% on referred sales`}
              error={errors.promoter_default_bps?.message}
              className="num font-mono"
              {...register('promoter_default_bps', { valueAsNumber: true })}
            />
          </div>
        </Panel>

        <Panel className="space-y-5">
          <div className="border-b border-[var(--border)] pb-4">
            <h2 className="text-base font-semibold text-[var(--fg)]">
              Club SaaS tiers &amp; payout hold
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Subscription amounts in integer paise (₹1 = 100 paise) and Razorpay Route escrow hold hours.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Club Basic monthly (paise)"
              type="number"
              min={0}
              helper={`${moneyAlways(values.club_basic_fee_paise || 0)} / month`}
              error={errors.club_basic_fee_paise?.message}
              className="num font-mono"
              {...register('club_basic_fee_paise', { valueAsNumber: true })}
            />
            <Input
              label="Club Pro monthly (paise)"
              type="number"
              min={0}
              helper={`${moneyAlways(values.club_pro_fee_paise || 0)} / month`}
              error={errors.club_pro_fee_paise?.message}
              className="num font-mono"
              {...register('club_pro_fee_paise', { valueAsNumber: true })}
            />
            <Input
              label="Club Enterprise monthly (paise)"
              type="number"
              min={0}
              helper={`${moneyAlways(values.club_enterprise_fee_paise || 0)} / month`}
              error={errors.club_enterprise_fee_paise?.message}
              className="num font-mono"
              {...register('club_enterprise_fee_paise', { valueAsNumber: true })}
            />
            <Input
              label="Payout hold window (hours)"
              type="number"
              min={0}
              max={720}
              helper="Hours after event start before Route payouts unlock"
              error={errors.payout_hold_hours?.message}
              className="num font-mono"
              {...register('payout_hold_hours', { valueAsNumber: true })}
            />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[var(--border)] pt-4">
            <Button
              type="button"
              variant="outline"
              disabled={!isDirty || isSubmitting}
              onClick={() => reset()}
            >
              Reset
            </Button>
            <Button type="submit" variant="inverted" loading={isSubmitting}>
              Save configuration
            </Button>
          </div>
        </Panel>
      </form>

      {/* Live Preview Calculation */}
      <div className="space-y-4">
        <Panel className="space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[var(--fg)]">Live fee preview</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              Real-time server checkout math under your current draft rates
            </p>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[var(--fg)]">₹1,500 House / Indie Ticket</span>
              <span className="num font-mono text-xs text-[var(--fg-muted)]">
                {((values.default_commission_bps || 0) / 100).toFixed(2)}% fee
              </span>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Face value</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(ticketPreview.unitPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Gateway pass-through</dt>
                <dd className="num font-mono text-[var(--fg-muted)]">+{moneyAlways(ticketPreview.gatewayFeePaise)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2 font-medium">
                <dt className="text-[var(--fg)]">Buyer pays</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(ticketPreview.totalPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Afterhours commission</dt>
                <dd className="num font-mono text-[var(--accent)]">{moneyAlways(ticketPreview.platformFeePaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Host net payout</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(ticketPreview.organizerNetPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Est. promoter referral</dt>
                <dd className="num font-mono text-[var(--fg-muted)]">{moneyAlways(ticketPreview.promoterEstPaise)}</dd>
              </div>
            </dl>
          </div>

          <div className="rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--bg)] p-4">
            <div className="flex items-baseline justify-between">
              <span className="text-xs font-medium text-[var(--fg)]">₹25,000 Club VIP Table</span>
              <span className="num font-mono text-xs text-[var(--fg-muted)]">
                {((values.club_commission_bps || 0) / 100).toFixed(2)}% fee
              </span>
            </div>
            <dl className="mt-3 space-y-2 text-xs">
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Deposit / Min spend</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(vipPreview.unitPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Gateway pass-through</dt>
                <dd className="num font-mono text-[var(--fg-muted)]">+{moneyAlways(vipPreview.gatewayFeePaise)}</dd>
              </div>
              <div className="flex justify-between border-t border-[var(--border)] pt-2 font-medium">
                <dt className="text-[var(--fg)]">Buyer pays</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(vipPreview.totalPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Afterhours commission</dt>
                <dd className="num font-mono text-[var(--accent)]">{moneyAlways(vipPreview.platformFeePaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Club net payout</dt>
                <dd className="num font-mono text-[var(--fg)]">{moneyAlways(vipPreview.organizerNetPaise)}</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-[var(--fg-muted)]">Hold release</dt>
                <dd className="num font-mono text-[var(--fg-muted)]">{values.payout_hold_hours || 0}h post-event</dd>
              </div>
            </dl>
          </div>
        </Panel>
      </div>
    </div>
  )
}
