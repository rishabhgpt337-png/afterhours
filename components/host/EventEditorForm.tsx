'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { zodResolver } from '@hookform/resolvers/zod'
import { useFieldArray, useForm } from 'react-hook-form'
import { z } from 'zod'
import { ArrowLeft, ArrowRight, Check, Plus, Trash2, Upload } from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/components/ui/toast'
import {
  EVENT_CATEGORIES,
  EVENT_CATEGORY_LABELS,
  MUMBAI_AREAS,
  MUSIC_GENRES,
  type EventCategory,
  type MusicGenre,
} from '@/lib/types'
import { cn } from '@/lib/utils'

const CURATED_COVERS = [
  {
    label: 'Laser Club Floor',
    url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80',
  },
  {
    label: 'VIP Booth Lights',
    url: 'https://images.unsplash.com/photo-1566737236500-c8ac43014a67?auto=format&fit=crop&w=1400&q=80',
  },
  {
    label: 'Rooftop Sundowner',
    url: 'https://images.unsplash.com/photo-1572116469696-31de0f17cc34?auto=format&fit=crop&w=1400&q=80',
  },
  {
    label: 'Pali Hill Terrace',
    url: 'https://images.unsplash.com/photo-1517457373958-b7bdd4587205?auto=format&fit=crop&w=1400&q=80',
  },
  {
    label: 'Warehouse Techno',
    url: 'https://images.unsplash.com/photo-1545128485-c400e7702796?auto=format&fit=crop&w=1400&q=80',
  },
  {
    label: 'Vinyl House Session',
    url: 'https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=1400&q=80',
  },
] as const

const formSchema = z.object({
  club_id: z.string(),
  title: z.string().trim().min(3, 'Enter an event title (at least 3 chars)').max(120),
  category: z.enum(EVENT_CATEGORIES),
  music_genres: z.array(z.enum(MUSIC_GENRES)).min(1, 'Pick at least one music genre'),
  description: z.string().trim().min(10, 'Describe the vibe, lineup, and dress code').max(4000),
  start_date: z.string().min(1, 'Start date required'),
  start_time: z.string().min(1, 'Start time required'),
  end_date: z.string(),
  end_time: z.string(),
  venue_name: z.string().trim().min(2, 'Venue name required').max(120),
  venue_address: z.string().trim().min(5, 'Full street address required').max(300),
  area: z.string().trim().min(2, 'Mumbai area required'),
  max_capacity: z.number().int().min(1, 'Minimum capacity is 1').max(20_000),
  age_restriction: z.union([z.literal(18), z.literal(21)]),
  is_private: z.boolean(),
  private_invite_code: z.string().max(32),
  approval_required: z.boolean(),
  refund_policy_bps: z.number().int().min(0).max(10000),
  refund_deadline_hours: z.number().int().min(0).max(720),
  cover: z.string().trim().min(5, 'Cover image URL required'),
  tiers: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string().trim().min(1, 'Tier name required').max(60),
        price_inr: z.number().min(0, 'Price cannot be negative').max(100_000),
        quantity: z.number().int().min(1, 'At least 1 pass').max(10_000),
        max_per_order: z.number().int().min(1).max(20),
        is_vip: z.boolean(),
        perks_text: z.string().max(300),
      })
    )
    .min(1, 'Add at least one ticket tier'),
})

export type EventEditorFormValues = z.infer<typeof formSchema>

function toISTDateParts(iso?: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '' }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: '', time: '' }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(d)
  const get = (t: string) => parts.find((p) => p.type === t)?.value || ''
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
  }
}

function defaultFutureDateParts(daysAhead = 3, time = '21:30') {
  const d = new Date(Date.now() + daysAhead * 86400_000)
  return { ...toISTDateParts(d.toISOString()), time }
}

export interface EventEditorInitialData {
  id?: string
  club_id?: string | null
  title?: string
  category?: EventCategory
  music_genres?: string[]
  description?: string
  starts_at?: string
  ends_at?: string | null
  venue_name?: string
  venue_address?: string
  area?: string
  max_capacity?: number
  age_restriction?: 0 | 18 | 21
  is_private?: boolean
  private_invite_code?: string | null
  approval_required?: boolean
  refund_policy_bps?: number
  refund_deadline_hours?: number
  cover?: string
  tiers?: Array<{
    id?: string
    name: string
    price_paise: number
    quantity: number
    max_per_order: number
    is_vip: boolean
    perks: string[]
  }>
}

export interface EventEditorFormProps {
  initial?: EventEditorInitialData
  clubs?: Array<{ id: string; name: string; area: string; address: string }>
  redirectBase?: '/host' | '/club'
  onSaved?: (result: { id: string; slug: string }) => void
}

const STEPS = [
  { id: 0, label: '1. Vibe & Cover' },
  { id: 1, label: '2. Spot & Time' },
  { id: 2, label: '3. Tiers & Rules' },
] as const

export function EventEditorForm({
  initial,
  clubs = [],
  redirectBase = '/host',
  onSaved,
}: EventEditorFormProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [permits,setPermits]=useState(false)
  const [step, setStep] = useState(0)
  const [uploadingCover, setUploadingCover] = useState(false)

  const startParts = initial?.starts_at
    ? toISTDateParts(initial.starts_at)
    : defaultFutureDateParts(3, '21:30')
  const endParts = initial?.ends_at
    ? toISTDateParts(initial.ends_at)
    : defaultFutureDateParts(4, '02:30')

  const validGenres = (initial?.music_genres ?? ['House']).filter((g): g is MusicGenre =>
    (MUSIC_GENRES as readonly string[]).includes(g)
  )

  const form = useForm<EventEditorFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      club_id: initial?.club_id ?? '',
      title: initial?.title ?? '',
      category: initial?.category ?? 'house_party',
      music_genres: validGenres.length > 0 ? validGenres : ['House'],
      description: initial?.description ?? '',
      start_date: startParts.date,
      start_time: startParts.time,
      end_date: endParts.date,
      end_time: endParts.time,
      venue_name: initial?.venue_name ?? '',
      venue_address: initial?.venue_address ?? '',
      area: initial?.area ?? 'Bandra West',
      max_capacity: initial?.max_capacity ?? 80,
      age_restriction: initial?.age_restriction === 18 ? 18 : 21,
      is_private: initial?.is_private ?? false,
      private_invite_code: initial?.private_invite_code ?? '',
      approval_required: initial?.approval_required ?? false,
      refund_policy_bps: initial?.refund_policy_bps ?? 10000,
      refund_deadline_hours: initial?.refund_deadline_hours ?? 24,
      cover: initial?.cover ?? CURATED_COVERS[0].url,
      tiers:
        initial?.tiers && initial.tiers.length > 0
          ? initial.tiers.map((t) => ({
              id: t.id,
              name: t.name,
              price_inr: Math.round(t.price_paise / 100),
              quantity: t.quantity,
              max_per_order: t.max_per_order,
              is_vip: t.is_vip,
              perks_text: t.perks.join(', '),
            }))
          : [
              {
                name: 'Early Bird',
                price_inr: 999,
                quantity: 40,
                max_per_order: 4,
                is_vip: false,
                perks_text: 'Entry before 11:30 PM',
              },
              {
                name: 'VIP Pass',
                price_inr: 2499,
                quantity: 20,
                max_per_order: 4,
                is_vip: true,
                perks_text: 'Express entry, 1 craft cocktail',
              },
            ],
    },
  })

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'tiers',
  })

  const selectedGenres = form.watch('music_genres')
  const isPrivate = form.watch('is_private')
  const approvalRequired = form.watch('approval_required')
  const coverUrl = form.watch('cover')

  const toggleGenre = (genre: MusicGenre) => {
    const exists = selectedGenres.includes(genre)
    const next = exists
      ? selectedGenres.filter((g) => g !== genre)
      : [...selectedGenres, genre]
    form.setValue('music_genres', next, { shouldValidate: true })
  }

  const handleCoverUpload = async (file: File | null) => {
    if (!file) return
    setUploadingCover(true)
    try {
      const fd = new FormData()
      fd.append('cover', file)
      const res = await fetch('/api/host', { method: 'POST', body: fd })
      const data = (await res.json()) as { url?: string; error?: string }
      if (!res.ok || !data.url) throw new Error(data.error || 'Cover upload failed.')
      form.setValue('cover', data.url, { shouldValidate: true })
      toast({ title: 'Cover uploaded', variant: 'success' })
    } catch (err) {
      toast({
        title: 'Upload failed',
        description: (err as Error).message,
        variant: 'destructive',
      })
    } finally {
      setUploadingCover(false)
    }
  }

  async function goToStep(nextStep: number) {
    triggerHaptic('tap')
    if (nextStep > step) {
      const fieldsToCheck: Array<keyof EventEditorFormValues> =
        step === 0
          ? ['title', 'category', 'music_genres', 'description', 'cover']
          : ['start_date', 'start_time', 'venue_name', 'venue_address', 'area', 'max_capacity']
      const ok = await form.trigger(fieldsToCheck)
      if (!ok) return
    }
    setStep(nextStep)
  }

  const onSubmit = async (values: EventEditorFormValues) => {
    triggerHaptic('tap')
    try {
      const startsAt = `${values.start_date}T${values.start_time}:00+05:30`
      const endsAt =
        values.end_date && values.end_time
          ? `${values.end_date}T${values.end_time}:00+05:30`
          : null

      const payload = {
        action: 'save-event',
        permit_acknowledged: permits,
        id: initial?.id,
        club_id: values.club_id || null,
        title: values.title,
        category: values.category,
        music_genres: values.music_genres,
        description: values.description,
        starts_at: startsAt,
        ends_at: endsAt,
        venue_name: values.venue_name,
        venue_address: values.venue_address,
        area: values.area,
        max_capacity: values.max_capacity,
        age_restriction: values.age_restriction,
        is_private: values.is_private,
        private_invite_code: values.is_private ? values.private_invite_code || null : null,
        approval_required: values.approval_required,
        refund_policy_bps: values.refund_policy_bps,
        refund_deadline_hours: values.refund_deadline_hours,
        cover: values.cover,
        tiers: values.tiers.map((t) => ({
          id: t.id,
          name: t.name,
          price_paise: Math.round(t.price_inr * 100),
          quantity: t.quantity,
          max_per_order: t.max_per_order,
          is_vip: t.is_vip,
          perks: t.perks_text
            .split(',')
            .map((p) => p.trim())
            .filter(Boolean),
        })),
      }

      const res = await fetch('/api/host', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as { id?: string; slug?: string; error?: string; review?:boolean }
      if (!res.ok || !data.id) throw new Error(data.error || 'Could not save event.')

      triggerHaptic('success')
      toast({
        title: data.review ? 'Draft saved. Submit verification next.' : 'Event saved',
        description: values.title,
        variant: 'success',
      })

      if(data.review){router.push('/host/safety');return}
      if (onSaved) {
        onSaved({ id: data.id, slug: data.slug || data.id })
      } else {
        router.push(`${redirectBase}/events/${data.id}`)
        router.refresh()
      }
    } catch (err) {
      triggerHaptic('error')
      toast({
        title: 'Save failed',
        description: (err as Error).message,
        variant: 'destructive',
      })
    }
  }

  return (
    <form onSubmit={form.handleSubmit(onSubmit)} className="grid gap-6">
      {/* Step-flow Bar */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {STEPS.map((s) => {
          const active = step === s.id
          const done = step > s.id
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => void goToStep(s.id)}
              className={cn(
                'flex min-h-[48px] items-center justify-center gap-1.5 rounded-[var(--radius-card)] border-2 px-2 text-center font-mono text-xs font-bold uppercase transition-colors',
                active
                  ? 'border-[var(--ink)] bg-[var(--orange)] text-[var(--ink)] shadow-[3px_3px_0_#000]'
                  : done
                    ? 'border-[var(--acid)] bg-[var(--acid)]/15 text-[var(--acid)]'
                    : 'border-[var(--border-bright)] bg-[var(--bg-elevated)] text-[var(--fg-muted)]'
              )}
            >
              {done ? <Check aria-hidden="true" className="size-3.5 shrink-0" /> : null}
              <span className="truncate">{s.label}</span>
            </button>
          )
        })}
      </div>

      {/* Step 1: Basics & Cover */}
      <section className={cn('grid gap-4 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5', step !== 0 && 'hidden')}>
        <div className="border-b border-[var(--line)] pb-3">
          <h2 className="font-poster text-2xl text-[var(--fg)]">1. VIBE &amp; COVER</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Headline, sound genres, lineup copy, and flyer artwork.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Event title"
            required
            placeholder="e.g. Pali Hill Vinyl & Mezcal Vol. 3"
            error={form.formState.errors.title?.message}
            {...form.register('title')}
          />

          <Select
            label="Category"
            required
            error={form.formState.errors.category?.message}
            options={EVENT_CATEGORIES.map((c) => ({
              value: c,
              label: EVENT_CATEGORY_LABELS[c],
            }))}
            {...form.register('category')}
          />
        </div>

        {clubs.length > 0 ? (
          <Select
            label="Associated club (optional)"
            value={form.watch('club_id')}
            onChange={(e) => {
              const cid = e.target.value
              form.setValue('club_id', cid)
              const club = clubs.find((c) => c.id === cid)
              if (club) {
                form.setValue('venue_name', club.name)
                form.setValue('venue_address', club.address)
                form.setValue('area', club.area)
              }
            }}
            options={[
              { value: '', label: 'Independent host venue' },
              ...clubs.map((c) => ({ value: c.id, label: `${c.name} (${c.area})` })),
            ]}
          />
        ) : null}

        <div className="grid gap-2">
          <span className="text-sm font-semibold text-[var(--fg)]">Music genres</span>
          <div className="flex flex-wrap gap-2">
            {MUSIC_GENRES.map((genre) => {
              const active = selectedGenres.includes(genre)
              return (
                <button
                  key={genre}
                  type="button"
                  onClick={() => toggleGenre(genre)}
                  aria-pressed={active}
                  className={cn(
                    'min-h-[44px] rounded-[var(--radius-card)] border px-3 text-xs font-bold uppercase transition-colors',
                    active
                      ? 'border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]'
                      : 'border-[var(--border-bright)] bg-[var(--bg)] text-[var(--fg-muted)] hover:text-[var(--fg)]'
                  )}
                >
                  {genre}
                </button>
              )
            })}
          </div>
          {form.formState.errors.music_genres?.message ? (
            <p className="text-sm text-[#FF8CA0]">{form.formState.errors.music_genres.message}</p>
          ) : null}
        </div>

        <Textarea
          label="Description & Lineup"
          required
          placeholder="DJs, sound system, vibe, door timing, and dress code..."
          error={form.formState.errors.description?.message}
          {...form.register('description')}
        />

        <div className="grid gap-3 border-t border-[var(--line)] pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold text-[var(--fg)]">Flyer Artwork</span>
            <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] px-3 text-xs font-bold text-[var(--fg)] uppercase">
              <Upload aria-hidden="true" className="size-4" />
              <span>{uploadingCover ? 'Uploading...' : 'Upload Photo'}</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                disabled={uploadingCover}
                onChange={(e) => void handleCoverUpload(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
            {CURATED_COVERS.map((preset) => {
              const selected = coverUrl === preset.url
              return (
                <button
                  key={preset.url}
                  type="button"
                  onClick={() => form.setValue('cover', preset.url, { shouldValidate: true })}
                  className={cn(
                    'overflow-hidden rounded-[var(--radius-card)] border-2 text-left transition-colors',
                    selected
                      ? 'border-[var(--orange)]'
                      : 'border-[var(--border)] hover:border-[var(--border-bright)]'
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={preset.url}
                    alt={preset.label}
                    className="aspect-[16/10] w-full object-cover"
                  />
                  <span className="block truncate px-2 py-1.5 text-[11px] font-semibold text-[var(--fg-muted)]">
                    {preset.label}
                  </span>
                </button>
              )
            })}
          </div>

          <Input
            label="Cover image URL"
            required
            error={form.formState.errors.cover?.message}
            {...form.register('cover')}
          />
        </div>
      </section>

      {/* Step 2: Time & Venue */}
      <section className={cn('grid gap-4 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5', step !== 1 && 'hidden')}>
        <div className="border-b border-[var(--line)] pb-3">
          <h2 className="font-poster text-2xl text-[var(--fg)]">2. SPOT &amp; TIME (IST)</h2>
          <p className="text-xs text-[var(--fg-muted)]">
            Private event street addresses stay locked until a guest is approved and confirmed.
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Input
            label="Start date (IST)"
            type="date"
            required
            error={form.formState.errors.start_date?.message}
            {...form.register('start_date')}
          />
          <Input
            label="Start time (IST)"
            type="time"
            required
            error={form.formState.errors.start_time?.message}
            {...form.register('start_time')}
          />
          <Input label="End date (IST)" type="date" {...form.register('end_date')} />
          <Input label="End time (IST)" type="time" {...form.register('end_time')} />
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <Input
            label="Venue name"
            required
            placeholder="e.g. Private Penthouse, Pali Hill"
            error={form.formState.errors.venue_name?.message}
            {...form.register('venue_name')}
          />
          <Select
            label="Mumbai area"
            required
            options={MUMBAI_AREAS.map((a) => ({ value: a, label: a }))}
            {...form.register('area')}
          />
          <Input
            label="Max capacity"
            type="number"
            min={1}
            required
            error={form.formState.errors.max_capacity?.message}
            {...form.register('max_capacity', { valueAsNumber: true })}
          />
        </div>

        <Input
          label="Full street address"
          required
          placeholder="Flat / floor, building, lane, landmark, Mumbai PIN"
          helper="Hidden publicly whenever Private Event is enabled."
          error={form.formState.errors.venue_address?.message}
          {...form.register('venue_address')}
        />

        <div className="grid gap-3 border-t border-[var(--line)] pt-3 sm:grid-cols-2">
          <Checkbox
            label="Private / Invite-only event"
            description="Masks street address until confirmed."
            checked={isPrivate}
            onChange={(e) => form.setValue('is_private', e.target.checked)}
          />
          <Checkbox
            label="Host approval required"
            description="Approve guests manually before they pay."
            checked={approvalRequired}
            onChange={(e) => form.setValue('approval_required', e.target.checked)}
          />
        </div>

        {isPrivate ? (
          <Input
            label="Private invite code (optional)"
            placeholder="e.g. PALI2026"
            className="font-mono uppercase"
            {...form.register('private_invite_code')}
          />
        ) : null}
      </section>

      {/* Step 3: Tiers & Rules */}
      <section className={cn('grid gap-4 rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5', step !== 2 && 'hidden')}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--line)] pb-3">
          <div>
            <h2 className="font-poster text-2xl text-[var(--fg)]">3. TIERS &amp; RULES</h2>
            <p className="text-xs text-[var(--fg-muted)]">
              INR pass pricing (₹0 for free RSVP), age gate, and refund policy.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {(['Regular', 'Couple', 'Group of 4'] as const).map((preset) => (
              <Button
                key={preset}
                size="sm"
                variant="outline"
                onClick={() =>
                  append({
                    name: preset,
                    price_inr: preset === 'Couple' ? 2499 : preset === 'Group of 4' ? 4999 : 1499,
                    quantity: 30,
                    max_per_order: 4,
                    is_vip: false,
                    perks_text: preset === 'Couple' ? '2 entries together' : '',
                  })
                }
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {preset}
              </Button>
            ))}
          </div>
        </div>

        <div className="grid gap-4">
          {fields.map((field, index) => (
            <div
              key={field.id}
              className="grid gap-3 rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs font-bold text-[var(--acid)] uppercase">
                  Tier {index + 1}
                </span>
                {fields.length > 1 ? (
                  <button
                    type="button"
                    onClick={() => remove(index)}
                    aria-label={`Remove tier ${index + 1}`}
                    className="inline-flex min-h-[40px] items-center gap-1 px-2 text-xs font-semibold text-[#FF8CA0]"
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    Remove
                  </button>
                ) : null}
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Input
                  label="Tier name"
                  required
                  error={form.formState.errors.tiers?.[index]?.name?.message}
                  {...form.register(`tiers.${index}.name`)}
                />
                <Input
                  label="Price (INR)"
                  type="number"
                  min={0}
                  required
                  error={form.formState.errors.tiers?.[index]?.price_inr?.message}
                  {...form.register(`tiers.${index}.price_inr`, { valueAsNumber: true })}
                />
                <Input
                  label="Quantity"
                  type="number"
                  min={1}
                  required
                  error={form.formState.errors.tiers?.[index]?.quantity?.message}
                  {...form.register(`tiers.${index}.quantity`, { valueAsNumber: true })}
                />
                <Input
                  label="Max per order"
                  type="number"
                  min={1}
                  max={20}
                  required
                  {...form.register(`tiers.${index}.max_per_order`, { valueAsNumber: true })}
                />
              </div>

              <div className="grid gap-3 sm:grid-cols-[1fr_auto] sm:items-end">
                <Input
                  label="Perks (comma-separated)"
                  placeholder="Express lane, 1 welcome drink"
                  {...form.register(`tiers.${index}.perks_text`)}
                />
                <Checkbox
                  label="VIP Tier"
                  checked={form.watch(`tiers.${index}.is_vip`)}
                  onChange={(e) => form.setValue(`tiers.${index}.is_vip`, e.target.checked)}
                />
              </div>
            </div>
          ))}
        </div>

        <div className="grid gap-4 border-t border-[var(--line)] pt-4 sm:grid-cols-3">
          <Select
            label="Age restriction"
            value={String(form.watch('age_restriction'))}
            onChange={(e) =>
              form.setValue('age_restriction', Number(e.target.value) as 18 | 21)
            }
            options={[
              { value: '21', label: '21+ (Clubs & Bars)' },
              { value: '18', label: '18+ (Fests & Mixers)' },
            ]}
          />
          <Select
            label="Refund policy"
            value={String(form.watch('refund_policy_bps'))}
            onChange={(e) => form.setValue('refund_policy_bps', Number(e.target.value))}
            options={[
              { value: '10000', label: '100% refundable before cutoff' },
              { value: '5000', label: '50% refundable before cutoff' },
              { value: '0', label: 'Non-refundable' },
            ]}
          />
          <Input
            label="Refund cutoff (hours before start)"
            type="number"
            min={0}
            max={720}
            {...form.register('refund_deadline_hours', { valueAsNumber: true })}
          />
        </div>
      </section>

      {step===2 && <Checkbox label="I have venue permission and required permits, and will enforce the posted age limit."
        description="Paid events require an end time, independent approval and full refunds for organizer cancellations."
        checked={permits} onChange={e=>setPermits(e.target.checked)}/>}
      {/* Thumb-zone Step Navigation */}
      <div className="flex items-center justify-between gap-3">
        {step > 0 ? (
          <Button variant="outline" size="lg" onClick={() => void goToStep(step - 1)}>
            <ArrowLeft aria-hidden="true" className="size-4" />
            <span>Back</span>
          </Button>
        ) : (
          <Button variant="outline" size="lg" onClick={() => router.back()}>
            Cancel
          </Button>
        )}

        {step < 2 ? (
          <Button
            variant="primary"
            size="lg"
            onClick={() => void goToStep(step + 1)}
            className="min-w-[160px]"
          >
            <span>Next Step</span>
            <ArrowRight aria-hidden="true" className="size-4" />
          </Button>
        ) : (
          <Button
            type="submit"
            disabled={!permits}
            variant="primary"
            size="lg"
            loading={form.formState.isSubmitting}
            className="min-w-[180px]"
          >
            <span>Save event</span>
            <Check aria-hidden="true" className="size-4" />
          </Button>
        )}
      </div>
    </form>
  )
}
