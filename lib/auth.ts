import { createServerClient } from '@supabase/ssr'
import { assurance, localAge, validPhone, verifiedEmail, yearsOld } from './age'
import { cookies } from 'next/headers'
import { database, databaseConfigured, demo, one, type DB } from './db'
import type { DemoPersona, Profile, UserRole } from './types'

export const DEMO_COOKIE_NAME = 'ah_demo_user'

export const DEMO_PERSONAS: DemoPersona[] = [
  {
    id: 'demo-attendee',
    role: 'attendee',
    label: 'Attendee',
    displayName: 'Aarav Mehta',
    username: 'aarav_m',
    subtitle: 'Discover events, book tickets & VIP tables',
  },
  {
    id: 'demo-host',
    role: 'host',
    label: 'House Host',
    displayName: 'Ananya Verma',
    username: 'ananya_hosts',
    subtitle: 'Manage Pali Hill house party & guest approvals',
  },
  {
    id: 'demo-club-owner',
    role: 'club_owner',
    label: 'Club Owner',
    displayName: 'Vikramaditya Oberoi',
    username: 'vikram_kittysu',
    subtitle: 'Kitty Su & Aer · Tables, staff & payouts',
  },
  {
    id: 'demo-promoter',
    role: 'promoter',
    label: 'Promoter',
    displayName: 'Kabir Malhotra',
    username: 'kabir_nights',
    subtitle: 'Referral code KABIR20 · Commissions',
  },
  {
    id: 'demo-staff',
    role: 'staff',
    label: 'Door Staff',
    displayName: 'Rohan Sawant',
    username: 'rohan_scanner',
    subtitle: 'QR gate scanner & guest check-in',
  },
  {
    id: 'demo-admin',
    role: 'admin',
    label: 'Admin',
    displayName: 'Siddharth Rao',
    username: 'sid_admin',
    subtitle: 'Platform config, verifications & reports',
  },
]

export class AuthError extends Error {
  constructor(
    message: string,
    public status: number = 401
  ) {
    super(message)
  }
}

export function previewEmails(){
  return (process.env.PREVIEW_ALLOWED_EMAILS || '').split(',').map(s=>s.trim().toLowerCase()).filter(s=>/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s))
}

export function permittedEmail(email?:string|null){
  if(process.env.VERCEL_ENV!=='preview')return true
  return !!email && previewEmails().includes(email.toLowerCase())
}

export function supabaseConfig() {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL || '')
    .trim()
    .replace(/\/$/, '')
  const key = (
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    ''
  ).trim()
  if ((process.env.VERCEL_ENV==='preview' && (!previewEmails().length || process.env.PREVIEW_ISOLATED!=='true')) ||
      !databaseConfigured() || !url.startsWith('https://') || !key ||
      !process.env.APP_URL || (process.env.NODE_ENV==='production' && !process.env.APP_URL.startsWith('https://'))) {
    return {url:'',key:''}
  }
  return { url, key }
}

export async function createSupabaseServerClient() {
  const { url, key } = supabaseConfig()
  if (!url || !key) {
    throw new Error('Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY.')
  }
  const jar = await cookies()
  return createServerClient(url, key, {
    cookieOptions:{path:'/',httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production'},
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (items) => {
        try {
          for (const { name, value, options } of items) {
            jar.set(name, value, options)
          }
        } catch {
          // Read-only cookies during Server Component rendering
        }
      },
    },
  })
}

export const supabase = createSupabaseServerClient

/** Sync a Supabase Auth user into the local/Postgres profiles table. */
export async function syncSupabaseUserProfile(
  db: DB,
  user: {
    id: string
    email?: string | null
    phone?: string | null
    email_confirmed_at?: string | null
    phone_confirmed_at?: string | null
    app_metadata?: Record<string, unknown>
    user_metadata?: Record<string, unknown>
  }
): Promise<Profile | null> {
  const meta = user.user_metadata ?? {}
  const displayName =
    (typeof meta.full_name === 'string' && meta.full_name) ||
    (typeof meta.name === 'string' && meta.name) ||
    'Guest'
  const avatar =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    null
  const phone = null
  const isVerified = verifiedEmail(user)
  if(!isVerified)return null
  await db.query(
    `INSERT INTO profiles (id, display_name, avatar, phone, is_verified, verification_status)
     VALUES ($1, $2, $3, $4, $5, $6)
     ON CONFLICT (id) DO UPDATE SET
       display_name = COALESCE(NULLIF(profiles.display_name, ''), EXCLUDED.display_name),
       avatar = COALESCE(profiles.avatar, EXCLUDED.avatar),
       phone = COALESCE(NULLIF(profiles.phone, ''), EXCLUDED.phone),
       is_verified = profiles.is_verified OR EXCLUDED.is_verified,
       verification_status = CASE
         WHEN profiles.verification_status = 'verified' OR EXCLUDED.is_verified THEN 'verified'
         ELSE profiles.verification_status
       END`,
    [
      user.id,
      displayName,
      avatar,
      phone,
      isVerified,
      isVerified ? 'verified' : 'unverified',
    ]
  )

  return (await one<Profile>(db, 'SELECT * FROM profiles WHERE id = $1', user.id)) ?? null
}

export async function confirmedIdentity() {
  if(demo)return null
  const {url,key}=supabaseConfig()
  if(!url||!key)return null
  const client=await createSupabaseServerClient()
  const {data:{user},error}=await client.auth.getUser()
  if(error||!user||!verifiedEmail(user)||!permittedEmail(user.email))return null
  const db=await database()
  return await one<Profile>(db,'SELECT * FROM profiles WHERE id=$1',user.id) ?? await syncSupabaseUserProfile(db,user)
}

export async function getSessionUser():Promise<Profile|null>{
  if(!demo&&!databaseConfigured())return null
  const db=await database()
  if(demo){
    if(((await localAge(db))?.age_years??0)<18)return null
    const id=process.env.NODE_TEST_CONTEXT?'demo-attendee':(await cookies()).get(DEMO_COOKIE_NAME)?.value||'demo-attendee'
    if(!DEMO_PERSONAS.some(p=>p.id===id))return null
    return await one<Profile>(db,'SELECT * FROM profiles WHERE id=$1 AND NOT suspended',id)??null
  }
  const user=await confirmedIdentity()
  if(!user||user.suspended)return null
  const a=await assurance(db,user.id)
  return a&&validPhone(a.phone_e164)&&yearsOld(a.dob)>=18&&(a.band??0)>=18?user:null
}

/** Compatibility alias returning Profile | undefined. */
export async function viewer(): Promise<Profile | undefined> {
  return (await getSessionUser()) ?? undefined
}

/** Require an authenticated, non-suspended user. */
export async function requireUser(): Promise<Profile> {
  const user = await getSessionUser()
  if (!user) throw new AuthError('Sign in to continue.', 401)
  if (user.suspended) throw new AuthError('Your account has been suspended.', 403)
  return user
}

/** Require the current user to hold one of the permitted roles. */
export async function requireRole(roles: UserRole | UserRole[]): Promise<Profile> {
  const user = await requireUser()
  const allowed = Array.isArray(roles) ? roles : [roles]
  if (!allowed.includes(user.role)) {
    throw new AuthError('You do not have permission to perform this action.', 403)
  }
  return user
}

/** Check if a user is authorized to manage or scan tickets for an event. */
export async function isEventOrganizerOrStaff(
  db: DB,
  eventId: string,
  userId: string
): Promise<boolean> {
  const row = await one<{ allowed: boolean }>(
    db,
    `SELECT EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = $2 AND p.role = 'admin' AND NOT p.suspended
    ) OR EXISTS (
      SELECT 1 FROM events e
      LEFT JOIN clubs c ON c.id = e.club_id
      LEFT JOIN club_staff cs ON cs.club_id = e.club_id AND cs.user_id = $2 AND cs.status = 'active'
      WHERE e.id = $1
        AND (e.organizer_id = $2 OR c.owner_id = $2 OR cs.id IS NOT NULL)
    ) AS allowed`,
    eventId,
    userId
  )
  return Boolean(row?.allowed)
}

/** Check if a user owns or manages a club. */
export async function isClubManagerOrOwner(
  db: DB,
  clubId: string,
  userId: string
): Promise<boolean> {
  const row = await one<{ allowed: boolean }>(
    db,
    `SELECT EXISTS (
      SELECT 1 FROM profiles p WHERE p.id = $2 AND p.role = 'admin' AND NOT p.suspended
    ) OR EXISTS (
      SELECT 1 FROM clubs c
      LEFT JOIN club_staff cs ON cs.club_id = c.id AND cs.user_id = $2 AND cs.status = 'active' AND cs.role IN ('manager', 'promoter_manager')
      WHERE c.id = $1 AND (c.owner_id = $2 OR cs.id IS NOT NULL)
    ) AS allowed`,
    clubId,
    userId
  )
  return Boolean(row?.allowed)
}
