import { NextResponse } from 'next/server'
import { createSupabaseServerClient } from '@/lib/auth'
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
  const type = url.searchParams.get('type') as
    | 'email'
    | 'magiclink'
    | 'signup'
    | 'recovery'
    | 'invite'
    | 'email_change'
    | null
  const nextPath = safeNextPath(url.searchParams.get('next'))

  let failed = true
  try {
    const auth = await createSupabaseServerClient()
    if (code) {
      const { error } = await auth.auth.exchangeCodeForSession(code)
      failed = Boolean(error)
    } else if (tokenHash && type) {
      const { error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type })
      failed = Boolean(error)
    }
  } catch {
    failed = true
  }

  const origin = requestOrigin(req)
  if (failed) {
    const errUrl = new URL('/auth', origin)
    errUrl.searchParams.set('auth', 'failed')
    if (nextPath !== '/account/tickets') errUrl.searchParams.set('next', nextPath)
    return NextResponse.redirect(errUrl)
  }

  return NextResponse.redirect(new URL(nextPath, origin))
}
