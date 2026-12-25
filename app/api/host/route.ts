import { assertPaidEventApproved, cancelSafely } from '@/lib/host-safety'
import { assertBuyerAge } from '@/lib/age'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { z } from 'zod'
import {
  AuthError,
  DEMO_COOKIE_NAME,
  isEventOrganizerOrStaff,
  requireUser,
  supabaseConfig,
} from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { getHostOverviewData, getManagedEventDetail } from '@/lib/dashboard-data'
import { AppError, audit } from '@/lib/payments'
import { EVENT_CATEGORIES, MUSIC_GENRES } from '@/lib/types'
import { originCheck, slugify } from '@/lib/utils'

const tierInputSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Tier name is required').max(60),
  price_paise: z.number().int().min(0).max(10_000_000),
  quantity: z.number().int().min(1).max(10_000),
  max_per_order: z.number().int().min(1).max(20),
  is_vip: z.boolean(),
  perks: z.array(z.string().trim().min(1).max(100)).max(8),
})

const saveEventSchema = z.object({
  id: z.string().optional(),
  club_id: z.string().nullable().optional(),
  title: z.string().trim().min(3, 'Title must be at least 3 characters').max(120),
  category: z.enum(EVENT_CATEGORIES),
  music_genres: z.array(z.enum(MUSIC_GENRES)).min(1, 'Select at least one genre').max(6),
  description: z.string().trim().min(10, 'Description must be at least 10 characters').max(4000),
  starts_at: z.string().min(1),
  ends_at: z.string().nullable().optional(),
  venue_name: z.string().trim().min(2, 'Venue name is required').max(120),
  venue_address: z.string().trim().min(5, 'Full street address is required').max(300),
  area: z.string().trim().min(2).max(80),
  max_capacity: z.number().int().min(1).max(20_000),
  age_restriction: z.union([z.literal(18), z.literal(21)]),
  permit_acknowledged: z.literal(true),
  is_private: z.boolean(),
  private_invite_code: z.string().trim().max(32).nullable().optional(),
  approval_required: z.boolean(),
  refund_policy_bps: z.number().int().min(0).max(10000),
  refund_deadline_hours: z.number().int().min(0).max(720),
  cover: z
    .string()
    .trim()
    .min(5)
    .max(1500)
    .refine(
      (v) => /^https?:\/\//i.test(v) || v.startsWith('/') || (demo && /^data:image\/(jpeg|png|webp);base64,/i.test(v)),
      'Invalid cover image URL.'
    ),
  tiers: z.array(tierInputSchema).min(1, 'Add at least one ticket tier').max(10),
})

const HOST_TIERS = {
  starter: { label: 'Starter', amount_paise: 10000 },
  pro: { label: 'Pro', amount_paise: 30000 },
  collective: { label: 'Collective', amount_paise: 50000 },
} as const

export async function GET(req: Request) {
  try {
    const user = await requireUser()
    const url = new URL(req.url)
    const eventId = url.searchParams.get('eventId')
    if (eventId) {
      const detail = await getManagedEventDetail(eventId, user.id, user.role === 'admin')
      if (!detail) return Response.json({ error: 'Event not found or unauthorized.' }, { status: 404 })
      return Response.json(detail)
    }
    const data = await getHostOverviewData(user.id)
    return Response.json(data)
  } catch (err) {
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('GET /api/host failed:', err)
    return Response.json({ error: 'Failed to load host studio.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      throw new AppError('Invalid request origin.', 403)
    }

    const contentType = req.headers.get('content-type') || ''
    const user = await requireUser()
    const db = await database()

    if (contentType.includes('multipart/form-data')) {
      if (!['host', 'club_owner', 'admin'].includes(user.role)) {
        throw new AppError('Host or club owner access required.', 403)
      }
      const limit = await one<{ hits: number }>(
        db,
        `INSERT INTO rate_limits (bucket, window_id) VALUES ($1, $2)
         ON CONFLICT (bucket, window_id) DO UPDATE SET hits = rate_limits.hits + 1
         RETURNING hits`,
        `host-cover:${user.id}`,
        Math.floor(Date.now() / 60000)
      )
      if ((limit?.hits ?? 0) > 15) {
        throw new AppError('Too many upload requests. Try again in a minute.', 429)
      }
      const form = await req.formData()
      const file = form.get('cover')
      if (
        !(file instanceof File) ||
        file.size > 3_000_000 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      ) {
        throw new AppError('Upload a JPEG, PNG, or WebP cover image under 3 MB.', 400)
      }
      const bytes = Buffer.from(await file.arrayBuffer())
      const png = bytes.subarray(0, 8).toString('hex') === '89504e470d0a1a0a'
      const jpeg = bytes.subarray(0, 3).toString('hex') === 'ffd8ff'
      const webp = bytes.subarray(0, 4).toString() === 'RIFF' && bytes.subarray(8, 12).toString() === 'WEBP'
      if (!((file.type === 'image/png' && png) || (file.type === 'image/jpeg' && jpeg) || (file.type === 'image/webp' && webp))) {
        throw new AppError('Image content does not match its file extension.', 400)
      }

      const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || '').trim()
      const { url: supabaseUrl } = supabaseConfig()
      if (serviceKey && supabaseUrl) {
        const storage = createClient(supabaseUrl, serviceKey).storage.from('event-covers')
        const ext = file.type.split('/')[1] || 'jpg'
        const key = `${user.id}/${randomUUID()}.${ext}`
        const { error } = await storage.upload(key, bytes, { contentType: file.type })
        if (error) throw new AppError('Supabase Storage upload failed.', 502)
        return Response.json({ url: storage.getPublicUrl(key).data.publicUrl, source: 'supabase' })
      }

      if (demo) {
        if (bytes.byteLength <= 750_000) {
          const base64 = bytes.toString('base64')
          return Response.json({
            url: `data:${file.type};base64,${base64}`,
            source: 'demo-inline',
          })
        }
        return Response.json({
          url: 'https://images.unsplash.com/photo-1514525253161-7a46d19cd819?auto=format&fit=crop&w=1400&q=80',
          source: 'demo-fallback',
        })
      }
      throw new AppError('Configure Supabase Storage to upload cover images.', 503)
    }

    const body = (await req.json()) as Record<string, unknown>
    const actionName = String(body.action || '')

    if (actionName === 'switch-host-demo') {
      if (!demo) throw new AppError('Demo persona switching is disabled outside Demo Mode.', 403)
      const res = Response.json({ ok: true, role: 'host', personaId: 'demo-host' })
      res.headers.append(
        'Set-Cookie',
        `${DEMO_COOKIE_NAME}=demo-host; Path=/; Max-Age=604800; SameSite=Lax`
      )
      return res
    }

    if (actionName === 'subscribe-host') {
      if (!demo) throw new AppError('Live host subscriptions are unavailable.',503)
      const parsed = z
        .object({ tier: z.enum(['starter', 'pro', 'collective']) })
        .parse(body)
      const plan = HOST_TIERS[parsed.tier]
      await db.transaction(async (tx) => {
        if (user.role === 'attendee') {
          await tx.query(
            `UPDATE profiles SET role = 'host' WHERE id = $1`,
            [user.id]
          )
        }
        await audit(tx, user.id, 'host.subscribed', parsed.tier, 'subscription', {
          amount_paise: plan.amount_paise,
          label: plan.label,
        })
      })
      return Response.json({
        ok: true,
        tier: parsed.tier,
        amount_paise: plan.amount_paise,
        message: `Host ${plan.label} plan activated.`,
      })
    }

    if (
      !['host', 'club_owner', 'admin'].includes(user.role) &&
      actionName !== 'approve-guest' &&
      actionName !== 'decline-guest'
    ) {
      throw new AppError('Host or club owner access required.', 403)
    }

    if (actionName === 'save-event') {
      const input = saveEventSchema.parse(body)
      const startsAt = new Date(input.starts_at)
      if (Number.isNaN(startsAt.getTime())) {
        throw new AppError('Choose a valid start date and time.', 400)
      }
      if (!input.id && startsAt <= new Date()) {
        throw new AppError('Start date and time must be in the future.', 400)
      }
      const endsAt = input.ends_at ? new Date(input.ends_at) : null
      if (endsAt && (Number.isNaN(endsAt.getTime()) || endsAt <= startsAt)) {
        throw new AppError('End time must be after start time.', 400)
      }
      const paid = input.tiers.some(t=>t.price_paise>0)
      if (paid && !endsAt) throw new AppError('Paid events require an end time.',400)
      const totalTierQty = input.tiers.reduce((sum, t) => sum + t.quantity, 0)
      if (totalTierQty > input.max_capacity * 2) {
        throw new AppError('Total tier allocation is way above event capacity.', 400)
      }
      if (input.tiers.some((t) => t.quantity > input.max_capacity)) {
        throw new AppError('A single ticket tier cannot exceed max capacity.', 400)
      }

      const inviteCode = input.is_private
        ? (input.private_invite_code?.trim().toUpperCase() ||
          `AH${randomUUID().slice(0, 6).toUpperCase()}`)
        : null

      const result = await db.transaction(async (tx) => {
        if (input.club_id) {
          const clubOk = await one<{ id: string }>(
            tx,
            `SELECT c.id FROM clubs c
             LEFT JOIN club_staff cs ON cs.club_id = c.id AND cs.user_id = $2 AND cs.status = 'active'
             WHERE c.id = $1 AND (c.owner_id = $2 OR cs.id IS NOT NULL OR $3 = 'admin')`,
            input.club_id,
            user.id,
            user.role
          )
          if (!clubOk) throw new AppError('You cannot publish events under this club.', 403)
        }

        if (input.id) {
          const allowed = await isEventOrganizerOrStaff(tx, input.id, user.id)
          if (!allowed) throw new AppError('You do not have permission to edit this event.', 403)

          const existing = await one<{ id: string; slug: string }>(
            tx,
            'SELECT id, slug FROM events WHERE id = $1 AND starts_at > now() AND status IN (\'draft\',\'published\') FOR UPDATE',
            input.id
          )
          if (!existing) throw new AppError('Only upcoming events can be edited.',409)
          if (await one(tx,`SELECT id FROM orders WHERE event_id=$1 AND status IN ('confirmed','approved','pending','creating','requested') LIMIT 1`,existing.id))
            throw new AppError('Bookings exist. Contact support before changing the listing.',409)
          await tx.query('DELETE FROM paid_event_reviews WHERE event_id=$1',[existing.id])

          await tx.query(
            `UPDATE events SET
              club_id = $1, title = $2, description = $3, cover = $4,
              starts_at = $5, ends_at = $6, venue_name = $7, venue_address = $8,
              area = $9, category = $10,
              music_genres = ARRAY(SELECT jsonb_array_elements_text($11::jsonb)),
              age_restriction = $12, is_private = $13, private_invite_code = $14,
              approval_required = $15, max_capacity = $16,
              refund_policy_bps = $17, refund_deadline_hours = $18
             WHERE id = $19`,
            [
              input.club_id ?? null,
              input.title,
              input.description,
              input.cover,
              startsAt.toISOString(),
              endsAt ? endsAt.toISOString() : null,
              input.venue_name,
              input.venue_address,
              input.area,
              input.category,
              JSON.stringify(input.music_genres),
              input.age_restriction,
              input.is_private,
              inviteCode,
              input.approval_required,
              input.max_capacity,
              input.refund_policy_bps,
              input.refund_deadline_hours,
              existing.id,
            ]
          )

          const existingTiers = await tx.query<{ id: string; sold_count: number }>(
            'SELECT id, sold_count FROM ticket_tiers WHERE event_id = $1',
            [existing.id]
          )
          const incomingIds = new Set(input.tiers.map((t) => t.id).filter(Boolean))
          for (const oldTier of existingTiers) {
            if (!incomingIds.has(oldTier.id) && oldTier.sold_count === 0) {
              await tx.query('DELETE FROM ticket_tiers WHERE id = $1', [oldTier.id])
            }
          }

          for (const tier of input.tiers) {
            if (tier.id) {
              const old = existingTiers.find((t) => t.id === tier.id)
              if (old && tier.quantity < old.sold_count) {
                throw new AppError(
                  `Tier "${tier.name}" quantity cannot be below ${old.sold_count} sold tickets.`,
                  400
                )
              }
              await tx.query(
                `UPDATE ticket_tiers SET
                  name = $1, price_paise = $2, quantity = $3, max_per_order = $4,
                  is_vip = $5, perks = ARRAY(SELECT jsonb_array_elements_text($6::jsonb))
                 WHERE id = $7 AND event_id = $8`,
                [
                  tier.name,
                  tier.price_paise,
                  tier.quantity,
                  tier.max_per_order,
                  tier.is_vip,
                  JSON.stringify(tier.perks),
                  tier.id,
                  existing.id,
                ]
              )
            } else {
              await tx.query(
                `INSERT INTO ticket_tiers (id, event_id, name, price_paise, quantity, max_per_order, is_vip, perks)
                 VALUES ($1, $2, $3, $4, $5, $6, $7, ARRAY(SELECT jsonb_array_elements_text($8::jsonb)))`,
                [
                  `tier-${randomUUID().slice(0, 10)}`,
                  existing.id,
                  tier.name,
                  tier.price_paise,
                  tier.quantity,
                  tier.max_per_order,
                  tier.is_vip,
                  JSON.stringify(tier.perks),
                ]
              )
            }
          }

          const review=paid||Boolean(await one(tx,`SELECT id FROM vip_tables WHERE event_id=$1 AND (deposit_paise>0 OR min_spend_paise>0)`,existing.id))
          await tx.query("UPDATE events SET status=$2 WHERE id=$1",[existing.id,review?'draft':'published'])
          await audit(tx, user.id, 'event.updated', existing.id, 'event',{review,permits:true})
          return { id: existing.id, slug: existing.slug, review }
        }

        const eventId = `evt-${randomUUID().slice(0, 10)}`
        const baseSlug = slugify(input.title) || 'mumbai-event'
        const slug = `${baseSlug}-${randomUUID().slice(0, 5)}`

        await tx.query(
          `INSERT INTO events (
            id, organizer_id, club_id, title, slug, description, cover,
            starts_at, ends_at, venue_name, venue_address, area, city,
            category, music_genres, tags, age_restriction,
            is_private, private_invite_code, approval_required,
            max_capacity, status, refund_policy_bps, refund_deadline_hours
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12, 'Mumbai',
            $13, ARRAY(SELECT jsonb_array_elements_text($14::jsonb)), ARRAY[]::text[], $15,
            $16, $17, $18,
            $19, $22, $20, $21
          )`,
          [
            eventId,
            user.id,
            input.club_id ?? null,
            input.title,
            slug,
            input.description,
            input.cover,
            startsAt.toISOString(),
            endsAt ? endsAt.toISOString() : null,
            input.venue_name,
            input.venue_address,
            input.area,
            input.category,
            JSON.stringify(input.music_genres),
            input.age_restriction,
            input.is_private,
            inviteCode,
            input.approval_required,
            input.max_capacity,
            input.refund_policy_bps,
            input.refund_deadline_hours,
            paid ? 'draft' : 'published',
          ]
        )

        for (const tier of input.tiers) {
          await tx.query(
            `INSERT INTO ticket_tiers (id, event_id, name, price_paise, quantity, max_per_order, is_vip, perks)
             VALUES ($1, $2, $3, $4, $5, $6, $7, ARRAY(SELECT jsonb_array_elements_text($8::jsonb)))`,
            [
              `tier-${randomUUID().slice(0, 10)}`,
              eventId,
              tier.name,
              tier.price_paise,
              tier.quantity,
              tier.max_per_order,
              tier.is_vip,
              JSON.stringify(tier.perks),
            ]
          )
        }

        await audit(tx, user.id, paid ? 'event.drafted' : 'event.published', eventId, 'event', {
          permits:true,
          is_private: input.is_private,
          area: input.area,
        })
        return { id: eventId, slug, review:paid }
      })

      return Response.json({ ok: true, ...result })
    }

    if (actionName === 'cancel-event') {
      const { eventId } = z.object({ eventId: z.string().min(1) }).parse(body)
      const allowed = await isEventOrganizerOrStaff(db, eventId, user.id)
      if (!allowed) throw new AppError('Unauthorized to cancel this event.', 403)

      await db.transaction(tx=>cancelSafely(tx,eventId,user.id,'cancelled'))

      return Response.json({ ok: true, message: 'Event cancelled and unredeemed tickets voided.' })
    }

    if (actionName === 'save-tier') {
      const parsed = z
        .object({ eventId: z.string().min(1), tier: tierInputSchema })
        .parse(body)
      const allowed = await isEventOrganizerOrStaff(db, parsed.eventId, user.id)
      if (!allowed) throw new AppError('Unauthorized to modify tiers for this event.', 403)

      const review=await db.transaction(async tx=>{
        const event = await one<{ends_at:string|null}>(tx,`SELECT ends_at FROM events WHERE id=$1 AND status IN ('draft','published') AND starts_at>now() FOR UPDATE`,parsed.eventId)
        if(!event) throw new AppError('Only upcoming events can be edited.',409)
        if(await one(tx,`SELECT id FROM orders WHERE event_id=$1 AND status IN ('confirmed','approved','pending','creating','requested') LIMIT 1`,parsed.eventId))
          throw new AppError('Bookings exist. Contact support before changing ticket tiers.',409)
        const { tier } = parsed
        if (tier.id) {
          const existing = await one<{ sold_count: number }>(
            tx,
            'SELECT sold_count FROM ticket_tiers WHERE id = $1 AND event_id = $2',
            tier.id,
            parsed.eventId
          )
          if (!existing) throw new AppError('Ticket tier not found.', 404)
          if (tier.quantity < existing.sold_count) {
            throw new AppError(`Quantity cannot be less than ${existing.sold_count} sold.`, 400)
          }
          await tx.query(
            `UPDATE ticket_tiers SET
              name = $1, price_paise = $2, quantity = $3, max_per_order = $4,
              is_vip = $5, perks = ARRAY(SELECT jsonb_array_elements_text($6::jsonb))
             WHERE id = $7 AND event_id = $8`,
            [
              tier.name,
              tier.price_paise,
              tier.quantity,
              tier.max_per_order,
              tier.is_vip,
              JSON.stringify(tier.perks),
              tier.id,
              parsed.eventId,
            ]
          )
        } else {
          await tx.query(
            `INSERT INTO ticket_tiers (id, event_id, name, price_paise, quantity, max_per_order, is_vip, perks)
             VALUES ($1, $2, $3, $4, $5, $6, $7, ARRAY(SELECT jsonb_array_elements_text($8::jsonb)))`,
            [
              `tier-${randomUUID().slice(0, 10)}`,
              parsed.eventId,
              tier.name,
              tier.price_paise,
              tier.quantity,
              tier.max_per_order,
              tier.is_vip,
              JSON.stringify(tier.perks),
            ]
          )
        }
        const paid=Boolean(await one(tx,`SELECT id FROM ticket_tiers WHERE event_id=$1 AND price_paise>0
          UNION ALL SELECT id FROM vip_tables WHERE event_id=$1 AND (deposit_paise>0 OR min_spend_paise>0)`,parsed.eventId))
        if(paid&&!event.ends_at)throw new AppError('Set an end time before enabling paid tiers.',409)
        if(paid || await one(tx,'SELECT event_id FROM paid_event_reviews WHERE event_id=$1',parsed.eventId)){
          await tx.query("UPDATE events SET status=$2 WHERE id=$1",[parsed.eventId,paid?'draft':'published'])
          await tx.query("DELETE FROM paid_event_reviews WHERE event_id=$1",[parsed.eventId])
        }
        await audit(tx, user.id, 'tier.saved', parsed.eventId, 'event', { name: tier.name })
        return paid
      })
      return Response.json({ ok: true, review })
    }

    if (actionName === 'approve-guest' || actionName === 'decline-guest') {
      const { orderId } = z.object({ orderId: z.string().min(1) }).parse(body)
      const approve = actionName === 'approve-guest'

      const updated = await db.transaction(async (tx) => {
        const ord = await one<{
          id: string
          user_id: string
          event_id: string
          tier_id: string | null
          quantity: number
          total_paise: number
          status: string
          event_title: string
          event_slug: string
        }>(
          tx,
          `SELECT o.id, o.user_id, o.event_id, o.tier_id, o.quantity, o.total_paise, o.status,
                  e.title AS event_title, e.slug AS event_slug
           FROM orders o
           JOIN events e ON e.id = o.event_id
           WHERE o.id = $1 FOR UPDATE OF o`,
          orderId
        )
        if (!ord || !ord.event_id) throw new AppError('Guest request not found.', 404)
        const allowed = await isEventOrganizerOrStaff(tx, ord.event_id, user.id)
        if (!allowed) throw new AppError('You cannot manage requests for this event.', 403)
        if (ord.status !== 'requested') {
          throw new AppError(`Request is already ${ord.status}.`, 409)
        }

        if (approve) {
          if (!await one(tx,`SELECT id FROM events WHERE id=$1 AND status='published' AND starts_at>now() FOR SHARE`,ord.event_id))
            throw new AppError('Event is closed.',409)
          try { await assertBuyerAge(tx,ord.user_id,ord.event_id) }
          catch { throw new AppError('Guest age verification required.',403) }
          if(ord.total_paise>0) await assertPaidEventApproved(tx,ord.event_id)
        }
        const nextStatus = approve ? (ord.total_paise === 0 ? 'confirmed' : 'approved') : 'declined'
        await tx.query(
          `UPDATE orders SET status = $1, paid_at = CASE WHEN $1 = 'confirmed' THEN now() ELSE paid_at END WHERE id = $2`,
          [nextStatus, ord.id]
        )

        if (nextStatus === 'confirmed') {
          const guest = await one<{ display_name: string; phone: string | null }>(
            tx,
            'SELECT display_name, phone FROM profiles WHERE id = $1',
            ord.user_id
          )
          const { signTicketPayload } = await import('@/lib/qr')
          for (let i = 0; i < ord.quantity; i++) {
            const ticketId = `tkt-${randomUUID().slice(0, 12)}`
            const qrCode = signTicketPayload(ticketId, ord.event_id)
            const guestLabel =
              ord.quantity > 1 && i > 0
                ? `${guest?.display_name || 'Guest'} (Guest ${i})`
                : guest?.display_name || 'Guest'
            await tx.query(
              `INSERT INTO tickets (id, order_id, event_id, tier_id, attendee_name, attendee_phone, qr_code, status)
               VALUES ($1, $2, $3, $4, $5, $6, $7, 'valid')`,
              [ticketId, ord.id, ord.event_id, ord.tier_id, guestLabel, guest?.phone ?? null, qrCode]
            )
          }
          if (ord.tier_id) {
            const reserved=await one(tx,
              'UPDATE ticket_tiers SET sold_count = sold_count + $1 WHERE id = $2 AND event_id=$3 AND sold_count+$1<=quantity RETURNING id',
              ord.quantity, ord.tier_id, ord.event_id
            )
            if(!reserved) throw new AppError('This tier has insufficient capacity.',409)
          }
        }

        await tx.query(
          `INSERT INTO notifications (id, user_id, title, body, kind, link)
           VALUES ($1, $2, $3, $4, 'approval', $5)`,
          [
            `notif-${randomUUID().slice(0, 12)}`,
            ord.user_id,
            approve ? `Approved for ${ord.event_title}` : `Request declined for ${ord.event_title}`,
            approve
              ? nextStatus === 'confirmed'
                ? 'Your free pass is confirmed and ready in My Tickets.'
                : 'Your spot was approved and private venue details are unlocked. Complete checkout to receive your QR pass.'
              : 'The host was unable to accommodate this request.',
            approve
              ? nextStatus === 'confirmed'
                ? '/account/tickets'
                : `/events/${ord.event_slug}`
              : '/events',
          ]
        )

        await audit(tx, user.id, approve ? 'guest.approved' : 'guest.declined', ord.id, 'order')
        return { orderId: ord.id, status: nextStatus }
      })

      return Response.json({ ok: true, ...updated })
    }

    if (actionName === 'invite-cohost') {
      const parsed = z
        .object({
          eventId: z.string().min(1),
          handleOrEmail: z.string().trim().min(2).max(120),
          note: z.string().trim().max(300).optional(),
        })
        .parse(body)
      const allowed = await isEventOrganizerOrStaff(db, parsed.eventId, user.id)
      if (!allowed) throw new AppError('Unauthorized to invite co-hosts.', 403)

      const cleanHandle = parsed.handleOrEmail.replace(/^@/, '').toLowerCase()
      const target = await one<{ id: string; display_name: string }>(
        db,
        `SELECT id, display_name FROM profiles WHERE LOWER(username) = $1 LIMIT 1`,
        cleanHandle
      )
      if (target) {
        await db.query(
          `INSERT INTO notifications (id, user_id, title, body, kind, link)
           VALUES ($1, $2, 'Co-host invitation', $3, 'system', $4)`,
          [
            `notif-${randomUUID().slice(0, 12)}`,
            target.id,
            `${user.display_name} invited you to co-host event ${parsed.eventId}.${parsed.note ? ` Note: ${parsed.note}` : ''}`,
            `/host/events/${parsed.eventId}`,
          ]
        )
      }
      await audit(db, user.id, 'event.cohost_invited', parsed.eventId, 'event', {
        invitee: parsed.handleOrEmail,
        note: parsed.note ?? '',
      })
      return Response.json({
        ok: true,
        matchedUser: target?.display_name ?? null,
        message: target
          ? `Co-host invite sent to ${target.display_name}.`
          : `Co-host invite logged for ${parsed.handleOrEmail}.`,
      })
    }

    throw new AppError('Unsupported host action.', 400)
  } catch (err) {
    if (err instanceof z.ZodError) {
      return Response.json({ error: err.issues[0]?.message || 'Invalid input.' }, { status: 400 })
    }
    if (err instanceof AuthError || err instanceof AppError) {
      return Response.json({ error: err.message }, { status: err.status })
    }
    console.error('POST /api/host failed:', err)
    return Response.json({ error: 'Host action failed.' }, { status: 500 })
  }
}
