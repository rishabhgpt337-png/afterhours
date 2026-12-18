import { createHmac, randomInt, randomUUID, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { z } from 'zod'
import {
  createSupabaseServerClient,
  DEMO_COOKIE_NAME,
  DEMO_PERSONAS,
  getSessionUser,
  requireUser,
  supabaseConfig,
  syncSupabaseUserProfile,
} from '@/lib/auth'
import { database, demo, one } from '@/lib/db'
import { AppError, audit } from '@/lib/payments'
import { originCheck, requestOrigin } from '@/lib/utils'
import type { Profile } from '@/lib/types'

const idSchema = z.string().trim().min(1).max(120)

const updateProfileSchema = z.object({
  display_name: z.string().trim().min(2, 'Display name must be at least 2 characters.').max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/, 'Username must be 3-30 lowercase letters, numbers, or underscores.')
    .optional()
    .or(z.literal(''))
    .nullable(),
  phone: z.string().trim().max(24).optional().or(z.literal('')).nullable(),
  city: z.string().trim().min(2).max(40).default('Mumbai'),
  bio: z.string().trim().max(400).default(''),
  instagram: z.string().trim().max(60).default(''),
  avatar: z
    .union([
      z.literal(''),
      z.null(),
      z.string().trim().url('Avatar must be a valid URL.').regex(/^https?:\/\//i, 'Avatar URL must start with http:// or https://'),
    ])
    .optional(),
})

const toggleFavoriteSchema = z.object({
  eventId: idSchema.optional(),
  id: idSchema.optional(),
  enabled: z.boolean().optional(),
})

const toggleFollowSchema = z
  .object({
    targetProfileId: idSchema.optional(),
    clubId: idSchema.optional(),
    enabled: z.boolean().optional(),
  })
  .refine((v) => Boolean(v.targetProfileId || v.clubId), {
    message: 'Specify a host or club to follow.',
  })

const submitReviewSchema = z
  .object({
    eventId: idSchema.optional(),
    clubId: idSchema.optional(),
    rating: z.number().int().min(1).max(5),
    comment: z.string().trim().max(600).default(''),
  })
  .refine((v) => Boolean(v.eventId || v.clubId), {
    message: 'Specify an event or club to review.',
  })

const submitReportSchema = z
  .object({
    eventId: idSchema.optional(),
    clubId: idSchema.optional(),
    targetUserId: idSchema.optional(),
    reason: z.string().trim().min(3, 'Enter a reason (at least 3 characters).').max(120),
    details: z.string().trim().max(1000).default(''),
  })
  .refine((v) => Boolean(v.eventId || v.clubId || v.targetUserId), {
    message: 'Specify an event, club, or user to report.',
  })

async function enforceRateLimit(userId: string) {
  const db = await database()
  const row = await one<{ hits: number }>(
    db,
    `INSERT INTO rate_limits (bucket, window_id)
     VALUES ($1, $2)
     ON CONFLICT (bucket, window_id) DO UPDATE SET hits = rate_limits.hits + 1
     RETURNING hits`,
    `account:${userId}`,
    Math.floor(Date.now() / 60000)
  )
  if ((row?.hits ?? 0) > 60) {
    throw new AppError('Too many requests. Try again in a minute.', 429)
  }
}

export async function GET() {
  try {
    const user = await getSessionUser()
    if (!user) {
      return Response.json(
        { error: 'Sign in to view your account.', demo, user: null },
        { status: 401, headers: { 'Cache-Control': 'private, no-store' } }
      )
    }

    const db = await database()
    const [notifications, favorites, followedHosts, followedClubs] = await Promise.all([
      db.query(
        `SELECT * FROM notifications WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`,
        [user.id]
      ),
      db.query(
        `SELECT f.event_id, f.created_at, e.title, e.slug, e.starts_at, e.venue_name, e.area, e.city, e.cover, e.is_private
         FROM favorites f
         JOIN events e ON e.id = f.event_id
         WHERE f.user_id = $1 AND e.status <> 'removed'
         ORDER BY f.created_at DESC`,
        [user.id]
      ),
      db.query(
        `SELECT f.id AS follow_id, f.target_profile_id, p.display_name, p.username, p.avatar, p.bio, p.is_verified, p.role
         FROM follows f
         JOIN profiles p ON p.id = f.target_profile_id
         WHERE f.user_id = $1 AND f.target_profile_id IS NOT NULL
         ORDER BY f.created_at DESC`,
        [user.id]
      ),
      db.query(
        `SELECT f.id AS follow_id, f.club_id, c.name, c.slug, c.area, c.city, c.cover, c.verification_status
         FROM follows f
         JOIN clubs c ON c.id = f.club_id
         WHERE f.user_id = $1 AND f.club_id IS NOT NULL
         ORDER BY f.created_at DESC`,
        [user.id]
      ),
    ])

    return Response.json(
      {
        user,
        demo,
        notifications,
        favorites,
        follows: { hosts: followedHosts, clubs: followedClubs },
      },
      { headers: { 'Cache-Control': 'private, no-store' } }
    )
  } catch (error) {
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: 'Could not load account details.' }, { status: 500 })
  }
}

export async function POST(req: Request) {
  try {
    if (!originCheck(req)) {
      throw new AppError('Invalid origin.', 403)
    }

    const url = new URL(req.url)
    const queryType = url.searchParams.get('type')
    const rawBody = (await req.json().catch(() => ({}))) as Record<string, unknown>
    const action = String(rawBody.action || rawBody.type || queryType || '').trim()

    if (!action) {
      throw new AppError('Missing account action.', 400)
    }

    // Demo persona switching / one-click demo login
    if (action === 'switch-demo-role' || action === 'demo-login') {
      if (!demo) {
        throw new AppError('Demo persona switching is disabled in production mode.', 403)
      }

      const requestedRole = typeof rawBody.role === 'string' ? rawBody.role.trim() : ''
      const requestedId =
        typeof rawBody.personaId === 'string'
          ? rawBody.personaId.trim()
          : typeof rawBody.id === 'string'
            ? rawBody.id.trim()
            : ''

      const persona =
        DEMO_PERSONAS.find((p) => p.id === requestedId) ||
        DEMO_PERSONAS.find((p) => p.role === requestedRole) ||
        DEMO_PERSONAS[0]

      const db = await database()
      const profile = await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', persona.id)
      if (!profile) {
        throw new AppError('Demo persona profile not found.', 404)
      }

      const jar = await cookies()
      jar.set(DEMO_COOKIE_NAME, persona.id, {
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
        sameSite: 'lax',
        httpOnly: false,
      })

      return Response.json({ ok: true, demo: true, persona, user: profile })
    }

    // Supabase Auth + Demo Phone/Email/Google Verification actions
    if (
      ['email', 'otp', 'phone', 'phone-otp', 'google', 'google-demo', 'logout'].includes(action)
    ) {
      const { url: sbUrl, key: sbKey } = supabaseConfig()
      const hasSupabase = Boolean(sbUrl && sbKey)
      const origin = requestOrigin(req)
      const nextParam =
        typeof rawBody.next === 'string' && rawBody.next.startsWith('/') && !rawBody.next.startsWith('//')
          ? rawBody.next
          : ''
      const callbackUrl = new URL('/auth/callback', origin)
      if (nextParam) callbackUrl.searchParams.set('next', nextParam)

      const normalizePhone = (raw: string): string => {
        const cleaned = raw.replace(/[\s()-]/g, '')
        if (/^[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned}`
        if (/^0[6-9]\d{9}$/.test(cleaned)) return `+91${cleaned.slice(1)}`
        if (/^91[6-9]\d{9}$/.test(cleaned)) return `+${cleaned}`
        if (/^\+[1-9]\d{7,14}$/.test(cleaned)) return cleaned
        throw new AppError('Enter a valid 10-digit Indian mobile number or E.164 number.', 400)
      }

      const otpSecret =
        process.env.TICKET_SECRET || process.env.AUTH_SECRET || 'afterhours-demo-otp-secret'
      const signOtpCookie = (target: string, code: string, expMs: number) => {
        const payload = `${target}|${code}|${expMs}`
        const sig = createHmac('sha256', otpSecret).update(payload).digest('hex')
        return `${payload}|${sig}`
      }
      const verifyOtpCookie = (cookieVal: string | undefined, target: string, code: string) => {
        if (!cookieVal) return false
        const parts = cookieVal.split('|')
        if (parts.length !== 4) return false
        const [cTarget, cCode, cExpStr, cSig] = parts
        const expMs = Number(cExpStr)
        if (!Number.isFinite(expMs) || Date.now() > expMs) return false
        if (cTarget !== target) return false
        const expectedSig = createHmac('sha256', otpSecret)
          .update(`${cTarget}|${cCode}|${cExpStr}`)
          .digest('hex')
        const a = Buffer.from(cSig, 'hex')
        const b = Buffer.from(expectedSig, 'hex')
        if (a.length !== b.length || !timingSafeEqual(a, b)) return false
        const ca = Buffer.from(cCode)
        const cb = Buffer.from(code)
        return ca.length === cb.length && timingSafeEqual(ca, cb)
      }

      if (action === 'logout') {
        if (hasSupabase) {
          try {
            const client = await createSupabaseServerClient()
            await client.auth.signOut()
          } catch {
            // ignore
          }
        }
        const jar = await cookies()
        jar.delete(DEMO_COOKIE_NAME)
        return Response.json({ ok: true, demo })
      }

      if (action === 'google') {
        if (hasSupabase) {
          const client = await createSupabaseServerClient()
          const { data, error } = await client.auth.signInWithOAuth({
            provider: 'google',
            options: {
              redirectTo: callbackUrl.href,
              queryParams: { access_type: 'offline', prompt: 'consent' },
            },
          })
          if (error) throw new AppError(error.message, 400)
          return Response.json({ ok: true, url: data.url })
        }
        if (!demo) {
          throw new AppError('Configure Supabase Google OAuth credentials to sign in.', 503)
        }
        return Response.json({
          ok: true,
          demoGoogleAvailable: true,
          message: 'Select or enter a Google account for Demo Mode verification.',
        })
      }

      if (action === 'google-demo') {
        if (!demo) {
          throw new AppError('Demo Google verification is disabled in production mode.', 403)
        }
        const googleSchema = z.object({
          email: z.string().trim().email('Enter a valid Gmail / Google email.'),
          name: z.string().trim().min(2).max(60).optional(),
        })
        const { email: gEmail, name: gName } = googleSchema.parse(rawBody)
        const db = await database()
        const safeHandle = gEmail
          .split('@')[0]
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '_')
          .slice(0, 24)
        const profileId = `google-demo-${safeHandle || 'guest'}`
        const displayName = gName || gEmail.split('@')[0]

        await db.query(
          `INSERT INTO profiles (id, role, username, display_name, is_verified, verification_status)
           VALUES ($1, 'attendee', $2, $3, true, 'verified')
           ON CONFLICT (id) DO UPDATE SET
             display_name = EXCLUDED.display_name,
             is_verified = true,
             verification_status = 'verified'`,
          [profileId, `${safeHandle}_${profileId.slice(-4)}`.slice(0, 28), displayName]
        )
        const profile = await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', profileId)
        const jar = await cookies()
        jar.set(DEMO_COOKIE_NAME, profileId, {
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
          sameSite: 'lax',
          httpOnly: false,
        })
        return Response.json({ ok: true, demo: true, verified: true, user: profile })
      }

      if (action === 'phone') {
        const rawPhone = typeof rawBody.phone === 'string' ? rawBody.phone.trim() : ''
        const e164Phone = normalizePhone(rawPhone)

        if (hasSupabase && !demo) {
          const jar = await cookies()
          jar.delete('ah_demo_otp')
          const client = await createSupabaseServerClient()
          const { error } = await client.auth.signInWithOtp({ phone: e164Phone })
          if (error) throw new AppError(error.message, 400)
          return Response.json({
            ok: true,
            phone: e164Phone,
            message: `6-digit SMS code sent to ${e164Phone}.`,
          })
        }

        if (hasSupabase && demo) {
          // Try live Supabase SMS first if configured; fall back to signed demo OTP if SMS provider is unset
          try {
            const client = await createSupabaseServerClient()
            const { error } = await client.auth.signInWithOtp({ phone: e164Phone })
            if (!error) {
              const jar = await cookies()
              jar.delete('ah_demo_otp')
              return Response.json({
                ok: true,
                phone: e164Phone,
                message: `6-digit SMS code sent to ${e164Phone}.`,
              })
            }
          } catch {
            // Fall back to demo OTP below
          }
        }

        if (!demo) {
          throw new AppError('Configure Supabase Phone SMS Auth to verify mobile numbers.', 503)
        }

        const code = String(randomInt(100000, 999999))
        const jar = await cookies()
        jar.set('ah_demo_otp', signOtpCookie(e164Phone, code, Date.now() + 10 * 60_000), {
          path: '/',
          maxAge: 600,
          httpOnly: true,
          sameSite: 'lax',
        })
        return Response.json({
          ok: true,
          demo: true,
          phone: e164Phone,
          demoOtp: code,
          message: `Demo SMS code for ${e164Phone}: ${code}`,
        })
      }

      if (action === 'phone-otp') {
        const rawPhone = typeof rawBody.phone === 'string' ? rawBody.phone.trim() : ''
        const e164Phone = normalizePhone(rawPhone)
        const otpToken = z
          .string()
          .trim()
          .regex(/^\d{6,8}$/, 'Enter the 6-digit SMS verification code.')
          .parse(rawBody.token)

        const jar = await cookies()
        const demoCookie = jar.get('ah_demo_otp')?.value

        if (hasSupabase && (!demo || !demoCookie)) {
          jar.delete('ah_demo_otp')
          const client = await createSupabaseServerClient()
          const { data, error } = await client.auth.verifyOtp({
            phone: e164Phone,
            token: otpToken,
            type: 'sms',
          })
          if (error) throw new AppError(error.message, 400)
          if (data?.user) {
            const db = await database()
            await syncSupabaseUserProfile(db, data.user)
          }
          return Response.json({ ok: true, verified: true, phone: e164Phone })
        }

        if (!demo) {
          throw new AppError('Phone OTP verification requires live SMS configuration.', 503)
        }

        if (!verifyOtpCookie(demoCookie, e164Phone, otpToken)) {
          throw new AppError('Invalid or expired 6-digit SMS code.', 400)
        }
        jar.delete('ah_demo_otp')

        const db = await database()
        const existing = await one<Profile>(db, 'SELECT * FROM profiles WHERE phone = $1 LIMIT 1', e164Phone)
        let targetId = existing?.id
        if (targetId) {
          await db.query(
            `UPDATE profiles
             SET is_verified = true, verification_status = 'verified'
             WHERE id = $1`,
            [targetId]
          )
        } else {
          const digits = e164Phone.replace(/\D/g, '')
          targetId = `phone-${digits}`
          await db.query(
            `INSERT INTO profiles (id, role, username, display_name, phone, is_verified, verification_status)
             VALUES ($1, 'attendee', $2, $3, $4, true, 'verified')
             ON CONFLICT (id) DO UPDATE SET
               phone = EXCLUDED.phone,
               is_verified = true,
               verification_status = 'verified'`,
            [targetId, `bom_${digits.slice(-6)}`, `Mumbai Guest ${digits.slice(-4)}`, e164Phone]
          )
        }

        const profile = await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', targetId)
        jar.set(DEMO_COOKIE_NAME, targetId, {
          path: '/',
          maxAge: 60 * 60 * 24 * 7,
          sameSite: 'lax',
          httpOnly: false,
        })
        return Response.json({ ok: true, demo: true, verified: true, phone: e164Phone, user: profile })
      }

      const parsedAuth = z
        .object({
          email: z.email('Enter a valid email address.'),
          token: z.string().optional(),
        })
        .parse(rawBody)

      if (action === 'email') {
        if (hasSupabase && !demo) {
          const jar = await cookies()
          jar.delete('ah_demo_otp')
          const client = await createSupabaseServerClient()
          const { error } = await client.auth.signInWithOtp({
            email: parsedAuth.email,
            options: { emailRedirectTo: callbackUrl.href },
          })
          if (error) throw new AppError(error.message, 400)
          return Response.json({
            ok: true,
            message: 'Check your email for the 6-digit code or magic link.',
          })
        }

        if (hasSupabase && demo) {
          try {
            const client = await createSupabaseServerClient()
            const { error } = await client.auth.signInWithOtp({
              email: parsedAuth.email,
              options: { emailRedirectTo: callbackUrl.href },
            })
            if (!error) {
              const jar = await cookies()
              jar.delete('ah_demo_otp')
              return Response.json({
                ok: true,
                message: 'Check your email for the 6-digit code or magic link.',
              })
            }
          } catch {
            // Fall back to demo OTP
          }
        }

        if (!demo) {
          throw new AppError('Configure Supabase Auth environment variables to sign in.', 503)
        }

        const code = String(randomInt(100000, 999999))
        const jar = await cookies()
        jar.set('ah_demo_otp', signOtpCookie(parsedAuth.email.toLowerCase(), code, Date.now() + 10 * 60_000), {
          path: '/',
          maxAge: 600,
          httpOnly: true,
          sameSite: 'lax',
        })
        return Response.json({
          ok: true,
          demo: true,
          demoOtp: code,
          message: `Demo verification code for ${parsedAuth.email}: ${code}`,
        })
      }

      const otpToken = z
        .string()
        .trim()
        .regex(/^\d{6,8}$/, 'Enter the 6-digit verification code.')
        .parse(parsedAuth.token)
      const jar = await cookies()
      const demoCookie = jar.get('ah_demo_otp')?.value

      if (hasSupabase && (!demo || !demoCookie)) {
        jar.delete('ah_demo_otp')
        const client = await createSupabaseServerClient()
        const { data, error } = await client.auth.verifyOtp({
          email: parsedAuth.email,
          token: otpToken,
          type: 'email',
        })
        if (error) throw new AppError(error.message, 400)
        if (data?.user) {
          const db = await database()
          await syncSupabaseUserProfile(db, data.user)
        }
        return Response.json({ ok: true, verified: true })
      }

      if (!demo) {
        throw new AppError('Configure Supabase Auth environment variables to verify OTP.', 503)
      }

      if (!verifyOtpCookie(demoCookie, parsedAuth.email.toLowerCase(), otpToken)) {
        throw new AppError('Invalid or expired 6-digit email code.', 400)
      }
      jar.delete('ah_demo_otp')

      const db = await database()
      const handle = parsedAuth.email
        .split('@')[0]
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, '_')
        .slice(0, 22)
      const profileId = `email-${handle || 'guest'}`
      await db.query(
        `INSERT INTO profiles (id, role, username, display_name, is_verified, verification_status)
         VALUES ($1, 'attendee', $2, $3, true, 'verified')
         ON CONFLICT (id) DO UPDATE SET
           is_verified = true,
           verification_status = 'verified'`,
        [profileId, `${handle || 'guest'}_${profileId.slice(-4)}`.slice(0, 28), parsedAuth.email.split('@')[0]]
      )
      const profile = await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', profileId)
      jar.set(DEMO_COOKIE_NAME, profileId, {
        path: '/',
        maxAge: 60 * 60 * 24 * 7,
        sameSite: 'lax',
        httpOnly: false,
      })
      return Response.json({ ok: true, demo: true, verified: true, user: profile })
    }

    // Authenticated mutations
    const user = await requireUser()
    await enforceRateLimit(user.id)
    const db = await database()

    switch (action) {
      case 'update-profile': {
        const data = updateProfileSchema.parse(rawBody)
        const normalizedUsername = data.username ? data.username.trim().toLowerCase() : null
        if (normalizedUsername) {
          const conflict = await one<{ id: string }>(
            db,
            'SELECT id FROM profiles WHERE LOWER(username) = LOWER($1) AND id <> $2',
            normalizedUsername,
            user.id
          )
          if (conflict) {
            throw new AppError('That username is already taken.', 409)
          }
        }

        const updated = await one<Profile>(
          db,
          `UPDATE profiles
           SET display_name = $1,
               username = $2,
               phone = $3,
               city = $4,
               bio = $5,
               instagram = $6,
               avatar = $7
           WHERE id = $8
           RETURNING *`,
          data.display_name,
          normalizedUsername,
          data.phone || null,
          data.city,
          data.bio,
          data.instagram,
          data.avatar || null,
          user.id
        )

        await audit(db, user.id, 'profile.updated', user.id, 'profile')
        return Response.json({ ok: true, profile: updated })
      }

      case 'toggle-favorite': {
        const data = toggleFavoriteSchema.parse(rawBody)
        const eventId = data.eventId || data.id
        if (!eventId) throw new AppError('Event ID is required.', 400)

        const evt = await one<{ id: string }>(
          db,
          `SELECT id FROM events WHERE id = $1 AND status IN ('published', 'completed')`,
          eventId
        )
        if (!evt) throw new AppError('Event not found.', 404)

        const existing = await one<{ event_id: string }>(
          db,
          'SELECT event_id FROM favorites WHERE user_id = $1 AND event_id = $2',
          user.id,
          eventId
        )
        const nextValue = typeof data.enabled === 'boolean' ? data.enabled : !existing

        if (nextValue) {
          await db.query(
            'INSERT INTO favorites (user_id, event_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
            [user.id, eventId]
          )
        } else {
          await db.query('DELETE FROM favorites WHERE user_id = $1 AND event_id = $2', [
            user.id,
            eventId,
          ])
        }

        const countRow = await one<{ count: number }>(
          db,
          'SELECT count(*)::int AS count FROM favorites WHERE event_id = $1',
          eventId
        )

        return Response.json({
          ok: true,
          favorited: nextValue,
          interestedCount: countRow?.count ?? 0,
        })
      }

      case 'toggle-follow': {
        const data = toggleFollowSchema.parse(rawBody)
        if (data.targetProfileId) {
          if (data.targetProfileId === user.id) {
            throw new AppError('You cannot follow yourself.', 400)
          }
          const target = await one<{ id: string }>(
            db,
            'SELECT id FROM profiles WHERE id = $1 AND NOT suspended',
            data.targetProfileId
          )
          if (!target) throw new AppError('Organizer not found.', 404)

          const existing = await one<{ id: string }>(
            db,
            'SELECT id FROM follows WHERE user_id = $1 AND target_profile_id = $2',
            user.id,
            data.targetProfileId
          )
          const nextValue = typeof data.enabled === 'boolean' ? data.enabled : !existing
          if (nextValue) {
            await db.query(
              `INSERT INTO follows (id, user_id, target_profile_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (user_id, target_profile_id) WHERE target_profile_id IS NOT NULL DO NOTHING`,
              [`fol-${randomUUID().slice(0, 12)}`, user.id, data.targetProfileId]
            )
          } else {
            await db.query(
              'DELETE FROM follows WHERE user_id = $1 AND target_profile_id = $2',
              [user.id, data.targetProfileId]
            )
          }
          return Response.json({ ok: true, following: nextValue })
        }

        if (data.clubId) {
          const club = await one<{ id: string }>(db, 'SELECT id FROM clubs WHERE id = $1', data.clubId)
          if (!club) throw new AppError('Club not found.', 404)

          const existing = await one<{ id: string }>(
            db,
            'SELECT id FROM follows WHERE user_id = $1 AND club_id = $2',
            user.id,
            data.clubId
          )
          const nextValue = typeof data.enabled === 'boolean' ? data.enabled : !existing
          if (nextValue) {
            await db.query(
              `INSERT INTO follows (id, user_id, club_id)
               VALUES ($1, $2, $3)
               ON CONFLICT (user_id, club_id) WHERE club_id IS NOT NULL DO NOTHING`,
              [`fol-${randomUUID().slice(0, 12)}`, user.id, data.clubId]
            )
          } else {
            await db.query('DELETE FROM follows WHERE user_id = $1 AND club_id = $2', [
              user.id,
              data.clubId,
            ])
          }
          return Response.json({ ok: true, following: nextValue })
        }

        throw new AppError('Specify a host or club to follow.', 400)
      }

      case 'submit-review': {
        const data = submitReviewSchema.parse(rawBody)
        if (data.eventId) {
          const eligible = await one<{ id: string; club_id: string | null }>(
            db,
            `SELECT e.id, e.club_id
             FROM events e
             WHERE e.id = $1
               AND e.starts_at < now()
               AND EXISTS (
                 SELECT 1 FROM tickets t
                 JOIN orders o ON o.id = t.order_id
                 WHERE o.user_id = $2
                   AND t.event_id = e.id
                   AND t.status = 'checked_in'
               )`,
            data.eventId,
            user.id
          )
          if (!eligible) {
            throw new AppError(
              'Only checked-in attendees can submit a review after the event starts.',
              403
            )
          }

          await db.query(
            `INSERT INTO reviews (id, user_id, event_id, club_id, rating, comment)
             VALUES ($1, $2, $3, $4, $5, $6)
             ON CONFLICT (user_id, event_id) WHERE event_id IS NOT NULL
             DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
            [
              `rev-${randomUUID().slice(0, 12)}`,
              user.id,
              eligible.id,
              eligible.club_id,
              data.rating,
              data.comment,
            ]
          )
          return Response.json({ ok: true })
        }

        if (data.clubId) {
          const eligible = await one<{ id: string }>(
            db,
            `SELECT c.id
             FROM clubs c
             WHERE c.id = $1
               AND EXISTS (
                 SELECT 1 FROM orders o
                 LEFT JOIN tickets t ON t.order_id = o.id
                 WHERE o.user_id = $2
                   AND o.club_id = c.id
                   AND (t.status = 'checked_in' OR (o.order_type = 'vip_table' AND o.status = 'confirmed'))
               )`,
            data.clubId,
            user.id
          )
          if (!eligible) {
            throw new AppError('Only checked-in club guests can leave a venue review.', 403)
          }

          await db.query(
            `INSERT INTO reviews (id, user_id, club_id, rating, comment)
             VALUES ($1, $2, $3, $4, $5)
             ON CONFLICT (user_id, club_id) WHERE club_id IS NOT NULL
             DO UPDATE SET rating = EXCLUDED.rating, comment = EXCLUDED.comment`,
            [`rev-${randomUUID().slice(0, 12)}`, user.id, eligible.id, data.rating, data.comment]
          )
          return Response.json({ ok: true })
        }

        throw new AppError('Specify an event or club to review.', 400)
      }

      case 'submit-report': {
        const data = submitReportSchema.parse(rawBody)
        const reportId = `rep-${randomUUID().slice(0, 12)}`
        await db.query(
          `INSERT INTO reports (id, reporter_id, event_id, club_id, target_user_id, reason, details, status)
           VALUES ($1, $2, $3, $4, $5, $6, $7, 'open')`,
          [
            reportId,
            user.id,
            data.eventId || null,
            data.clubId || null,
            data.targetUserId || null,
            data.reason,
            data.details,
          ]
        )
        await audit(db, user.id, 'report.submitted', reportId, 'report')
        return Response.json({ ok: true, reportId })
      }

      case 'mark-notifications-read': {
        const data = z.object({ id: idSchema.optional() }).parse(rawBody)
        if (data.id) {
          await db.query(
            'UPDATE notifications SET read_at = now() WHERE id = $1 AND user_id = $2 AND read_at IS NULL',
            [data.id, user.id]
          )
        } else {
          await db.query(
            'UPDATE notifications SET read_at = now() WHERE user_id = $1 AND read_at IS NULL',
            [user.id]
          )
        }
        return Response.json({ ok: true })
      }

      default:
        throw new AppError(`Unknown account action "${action}".`, 404)
    }
  } catch (error) {
    if (error instanceof z.ZodError) {
      return Response.json({ error: error.issues[0]?.message || 'Invalid input.' }, { status: 400 })
    }
    if (error instanceof AppError) {
      return Response.json({ error: error.message }, { status: error.status })
    }
    console.error(error)
    return Response.json({ error: 'Account request failed. Please try again.' }, { status: 500 })
  }
}
