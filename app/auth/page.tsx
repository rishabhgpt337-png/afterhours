import type { Metadata } from 'next'
import { DEMO_PERSONAS, getSessionUser, supabaseConfig } from '@/lib/auth'
import { demo } from '@/lib/db'
import { AuthClient } from '@/components/auth/AuthClient'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Sign In',
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; auth?: string; reason?: string }>
}) {
  const params = await searchParams
  const currentUser = await getSessionUser().catch(() => null)
  const { url, key } = supabaseConfig()

  return (
    <AuthClient
      demoMode={demo}
      hasSupabase={Boolean(url && key)}
      personas={DEMO_PERSONAS}
      currentUser={currentUser}
      nextPath={params.next ?? null}
      authFailed={params.auth === 'failed'}
      authReason={params.reason ?? null}
    />
  )
}
