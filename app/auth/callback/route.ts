import { NextResponse } from 'next/server'
import { createSupabaseServerClient, syncSupabaseUserProfile } from '@/lib/auth'
import { database } from '@/lib/db'
import { requestOrigin } from '@/lib/utils'

function safeNextPath(raw: string | null): string {
  if (raw && raw.startsWith('/') && !raw.startsWith('//')) {
    return raw
  }
  return '/account/tickets'
}

export async function GET(req: Request) {
  const url = new URL(req.url)
  const code = url.searchParams.get('code')
  const tokenHash = url.searchParams.get('token_hash')
  const oauthError = url.searchParams.get('error_description') || url.searchParams.get('error')
  const type = url.searchParams.get('type') as
    | 'email'
    | 'magiclink'
    | 'signup'
    | 'recovery'
    | 'invite'
    | 'email_change'
    | 'sms'
    | 'phone_change'
    | null
  const nextPath = safeNextPath(url.searchParams.get('next'))

  let failed = true
  let failureReason = oauthError || ''

  if (!oauthError) {
    try {
      const auth = await createSupabaseServerClient()
      if (code) {
        const { data, error } = await auth.auth.exchangeCodeForSession(code)
        failed = Boolean(error)
        if (error) failureReason = error.message
        if (!error && data?.user) {
          const db = await database()
          await syncSupabaseUserProfile(db, data.user)
        }
      } else if (tokenHash && type) {
        const { data, error } = await auth.auth.verifyOtp({
          token_hash: tokenHash,
          type: type === 'sms' || type === 'phone_change' ? 'email' : type,
        })
        failed = Boolean(error)
        if (error) failureReason = error.message
        if (!error && data?.user) {
          const db = await database()
          await syncSupabaseUserProfile(db, data.user)
        }
      }
    } catch (err) {
      failed = true
      failureReason = err instanceof Error ? err.message : 'Verification failed.'
    }
  }

  const origin = requestOrigin(req)
  if (failed) {
    const errUrl = new URL('/auth', origin)
    errUrl.searchParams.set('auth', 'failed')
    if (failureReason) errUrl.searchParams.set('reason', failureReason.slice(0, 180))
    if (nextPath !== '/account/tickets') errUrl.searchParams.set('next', nextPath)
    return NextResponse.redirect(errUrl)
  }

  return NextResponse.redirect(new URL(nextPath, origin))
}
