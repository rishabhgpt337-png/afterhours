'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Mail,
  Phone,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
import type { DemoPersona, Profile, UserRole } from '@/lib/types'
import { Button, Input, Panel } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'
import { StickerBadge, TapeStrip } from '@/components/shared/FlyerPrimitives'

const ROLE_HOME: Record<UserRole, string> = {
  attendee: '/events',
  host: '/host',
  club_owner: '/club',
  promoter: '/promoter',
  staff: '/host',
  admin: '/admin',
}

interface AuthClientProps {
  demoMode: boolean
  hasSupabase: boolean
  personas: DemoPersona[]
  currentUser: Profile | null
  nextPath: string | null
  authFailed: boolean
}

export function AuthClient({
  demoMode,
  hasSupabase,
  personas,
  currentUser,
  nextPath,
  authFailed,
}: AuthClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [authTab, setAuthTab] = useState<'email' | 'phone'>('email')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(
    authFailed ? 'Sign-in link expired or could not be verified. Please try again.' : null
  )

  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : null

  async function handleSendEmail(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (authTab === 'phone') {
      if (!phone.trim() || phone.trim().length < 10) {
        setFormError('Enter your 10-digit Indian mobile number.')
        return
      }
      setFormError('Phone SMS OTP requires live Supabase SMS configuration. Use Email OTP or Demo Flyer Logins below.')
      return
    }
    if (!email.trim()) {
      setFormError('Enter your email address.')
      return
    }
    setLoadingAction('email')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'email', email: email.trim(), next: safeNext }),
      })
      const data = (await res.json()) as { error?: string; message?: string }
      if (!res.ok) throw new Error(data.error || 'Could not send verification code.')
      setOtpSent(true)
      toast({
        title: 'Verification code sent',
        description: data.message || 'Check your inbox for a 6-digit code.',
        variant: 'success',
      })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not send sign-in email.')
    } finally {
      setLoadingAction(null)
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault()
    setFormError(null)
    if (!/^\d{6,8}$/.test(otp.trim())) {
      setFormError('Enter the 6-digit code from your email.')
      return
    }
    setLoadingAction('otp')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'otp', email: email.trim(), token: otp.trim() }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Verification failed.')
      triggerHaptic('success')
      toast({ title: 'Signed in', description: 'Welcome to afterhours.', variant: 'success' })
      router.push(safeNext || '/account/tickets')
      router.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid verification code.')
    } finally {
      setLoadingAction(null)
    }
  }

  async function handleGoogleLogin() {
    setFormError(null)
    setLoadingAction('google')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'google', next: safeNext }),
      })
      const data = (await res.json()) as { error?: string; url?: string }
      if (!res.ok || !data.url) throw new Error(data.error || 'Google OAuth is unavailable.')
      window.location.href = data.url
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Google sign-in failed.')
      setLoadingAction(null)
    }
  }

  async function handleDemoLogin(persona: DemoPersona) {
    triggerHaptic('tap')
    setFormError(null)
    setLoadingAction(persona.id)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'demo-login', personaId: persona.id }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Demo sign-in failed.')

      triggerHaptic('success')
      toast({
        title: `Signed in as ${persona.displayName}`,
        description: `${persona.label} active`,
        variant: 'success',
      })
      const destination = safeNext || ROLE_HOME[persona.role] || '/events'
      router.push(destination)
      router.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not switch demo persona.')
    } finally {
      setLoadingAction(null)
    }
  }

  return (
    <main className="mx-auto w-full max-w-lg px-4 py-6 pb-20 sm:py-10">
      <div className="mb-6 space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <StickerBadge tone="acid" tilt="-1deg">
            afterhours BOM
          </StickerBadge>
          {demoMode ? (
            <StickerBadge tone="orange" tilt="1deg">
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              DEMO MODE
            </StickerBadge>
          ) : null}
        </div>
        <h1 className="font-poster text-4xl text-[var(--fg)] sm:text-5xl">
          SIGN IN FOR PASSES
        </h1>
        <p className="text-base text-[var(--fg-muted)]">
          QR tickets, private house party coordinates, and host tools.
        </p>

        {currentUser ? (
          <div className="inline-flex items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--acid)]/50 bg-[var(--acid)]/10 px-3 py-1.5 text-xs font-bold text-[var(--acid)]">
            <UserCheck aria-hidden="true" className="size-4" />
            <span>Active: {currentUser.display_name}</span>
          </div>
        ) : null}
      </div>

      {formError ? (
        <Panel className="mb-5 flex items-start gap-3 border-[#FF3355] bg-[#FF3355]/10">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#FF3355]" />
          <p className="text-sm text-[var(--fg)]">{formError}</p>
        </Panel>
      ) : null}

      <div className="grid gap-7">
        {/* Single-column OTP + Phone + Google */}
        <section className="rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5 shadow-[5px_5px_0_#000]">
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-1">
            <button
              type="button"
              onClick={() => {
                setAuthTab('email')
                setFormError(null)
              }}
              className={cn(
                'min-h-[44px] rounded-[4px] font-mono text-xs font-bold uppercase transition-colors',
                authTab === 'email'
                  ? 'bg-[var(--orange)] text-[var(--ink)]'
                  : 'text-[var(--fg-muted)]'
              )}
            >
              Email OTP
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('phone')
                setFormError(null)
              }}
              className={cn(
                'min-h-[44px] rounded-[4px] font-mono text-xs font-bold uppercase transition-colors',
                authTab === 'phone'
                  ? 'bg-[var(--orange)] text-[var(--ink)]'
                  : 'text-[var(--fg-muted)]'
              )}
            >
              Phone (+91)
            </button>
          </div>

          <form onSubmit={otpSent ? handleVerifyOtp : handleSendEmail} className="grid gap-4">
            {authTab === 'email' ? (
              <Input
                type="email"
                label="Email address"
                placeholder="aarav@mumbai.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={demoMode || Boolean(loadingAction)}
                leadingIcon={<Mail className="size-4" />}
                required
              />
            ) : (
              <Input
                type="tel"
                label="Mumbai / India mobile"
                placeholder="+91 98200 00000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={demoMode || Boolean(loadingAction)}
                leadingIcon={<Phone className="size-4" />}
                required
              />
            )}

            {otpSent ? (
              <Input
                type="text"
                inputMode="numeric"
                label="6-digit code"
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                disabled={demoMode || Boolean(loadingAction)}
                leadingIcon={<KeyRound className="size-4" />}
                className="font-mono tracking-widest"
                required
              />
            ) : null}

            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              disabled={demoMode}
              loading={loadingAction === 'email' || loadingAction === 'otp'}
            >
              <span>
                {demoMode
                  ? 'Use Demo Flyer Buttons Below'
                  : otpSent
                    ? 'Verify & Sign In'
                    : 'Send OTP'}
              </span>
              <ArrowRight aria-hidden="true" className="size-4" />
            </Button>

            {otpSent ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => {
                  setOtpSent(false)
                  setOtp('')
                }}
              >
                Use a different email
              </Button>
            ) : null}
          </form>

          {hasSupabase && !demoMode ? (
            <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4">
              <Button
                type="button"
                variant="outline"
                size="lg"
                fullWidth
                onClick={handleGoogleLogin}
                loading={loadingAction === 'google'}
              >
                Continue with Google
              </Button>
            </div>
          ) : null}
        </section>

        {/* One-Tap Role Logins as Tactile Flyer Buttons */}
        {demoMode ? (
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-poster flex items-center gap-2 text-2xl text-[var(--fg)]">
                <Sparkles aria-hidden="true" className="size-5 text-[var(--acid)]" />
                <span>ONE-TAP DEMO PASSES</span>
              </h2>
              <span className="font-mono text-xs text-[var(--fg-muted)] uppercase">
                6 Roles
              </span>
            </div>

            <div className="grid gap-3">
              {personas.map((persona, idx) => {
                const isActive = currentUser?.id === persona.id
                const isLoading = loadingAction === persona.id
                return (
                  <button
                    key={persona.id}
                    type="button"
                    disabled={Boolean(loadingAction)}
                    onClick={() => handleDemoLogin(persona)}
                    className={cn(
                      'flyer-card relative flex min-h-[76px] w-full items-center justify-between gap-3 p-4 text-left',
                      idx % 2 === 0 ? 'flyer-tilt-a' : 'flyer-tilt-b',
                      isActive && 'ring-2 ring-[var(--acid)]'
                    )}
                  >
                    <TapeStrip
                      tilt={idx % 2 === 0 ? '-2deg' : '2deg'}
                      className="absolute -top-2.5 right-6"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <StickerBadge tone={isActive ? 'acid' : 'orange'} tilt="0deg">
                          {persona.label}
                        </StickerBadge>
                        <span className="font-mono text-xs font-bold text-[var(--ink)]/65">
                          @{persona.username}
                        </span>
                      </div>
                      <p className="font-poster mt-1.5 text-2xl text-[var(--ink)]">
                        {persona.displayName}
                      </p>
                      <p className="text-xs font-semibold text-[var(--ink)]/75">
                        {isLoading ? 'Switching persona...' : persona.subtitle}
                      </p>
                    </div>

                    <span className="inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]">
                      <ArrowRight aria-hidden="true" className="size-5" />
                    </span>
                  </button>
                )
              })}
            </div>
          </section>
        ) : null}
      </div>
    </main>
  )
}
