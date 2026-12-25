import {getCountries,getCountryCallingCode} from 'libphonenumber-js/min'
import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { AuthClient } from '@/components/auth/AuthClient'
import { reviewReference } from '@/lib/review-reference'
import { confirmedIdentity, supabaseConfig } from '@/lib/auth'
import { loginState, safeNext } from '@/lib/login'

const regions = new Intl.DisplayNames(['en'], { type: 'region' })
const countries = getCountries().map(code => ({
  code, name: regions.of(code) || code, dial: getCountryCallingCode(code),
})).sort((a,b) => a.name.localeCompare(b.name, 'en'))

export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: 'Sign in',
  robots: { index: false, follow: false },
}

export default async function AuthPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; auth?: string }>
}) {
  const params = await searchParams
  const next = safeNext(typeof params.next === 'string' ? params.next : undefined)
  const state = await loginState()
  if (state === 'ready') redirect(next)
  const applicant = state === 'pending' ? await confirmedIdentity() : null
  const { url, key } = supabaseConfig()

  return (
    <>
      <link rel="preload" as="image" media="(orientation:portrait)" href="/launch.webp" fetchPriority="high" />
      <link rel="preload" as="image" media="(orientation:landscape)" href="/launch-wide.webp" fetchPriority="high" />
      <AuthClient
        countries={countries}
        state={state}
        reference={applicant && !applicant.suspended ? reviewReference(applicant.id) : undefined}
        next={next}
        hasSupabase={Boolean(url && key)}
        failed={params.auth === 'failed'}
      />
    </>
  )
}
