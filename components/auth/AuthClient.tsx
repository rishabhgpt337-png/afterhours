'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowRight,
  BadgeCheck,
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
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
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
  authReason?: string | null
}

export function AuthClient({
  demoMode,
  hasSupabase,
  personas,
  currentUser,
  nextPath,
  authFailed,
  authReason = null,
}: AuthClientProps) {
  const router = useRouter()
  const { toast } = useToast()

  const [authTab, setAuthTab] = useState<'phone' | 'email'>('phone')
  const [email, setEmail] = useState('')
  const [phone, setPhone] = useState('')
  const [otp, setOtp] = useState('')
  const [otpSent, setOtpSent] = useState(false)
  const [demoOtpHint, setDemoOtpHint] = useState<string | null>(null)
  const [googleSheetOpen, setGoogleSheetOpen] = useState(false)
  const [googleEmail, setGoogleEmail] = useState('aarav.mehta@gmail.com')
  const [googleName, setGoogleName] = useState('Aarav Mehta')
  const [loadingAction, setLoadingAction] = useState<string | null>(null)
  const [formError, setFormError] = useState<string | null>(
    authFailed
      ? authReason || 'Google or magic-link verification expired. Please try again.'
      : null
  )

  const safeNext =
    nextPath && nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : null

  async function handleSendOtp(e: FormEvent) {
    e.preventDefault()
    triggerHaptic('tap')
    setFormError(null)
    setDemoOtpHint(null)

    if (authTab === 'phone') {
      const cleaned = phone.replace(/[\s()-]/g, '')
      if (!/^(\+?91|0)?[6-9]\d{9}$/.test(cleaned) && !/^\+[1-9]\d{7,14}$/.test(cleaned)) {
        setFormError('Enter a valid 10-digit Indian mobile number (e.g. 9820110001).')
        return
      }
      setLoadingAction('phone')
      try {
        const res = await fetch('/api/account', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'phone', phone: phone.trim() }),
        })
        const data = (await res.json()) as {
          error?: string
          message?: string
          demoOtp?: string
          phone?: string
        }
        if (!res.ok) throw new Error(data.error || 'Could not send SMS verification code.')
        if (data.phone) setPhone(data.phone)
        if (data.demoOtp) setDemoOtpHint(data.demoOtp)
        setOtpSent(true)
        triggerHaptic('success')
        toast({
          title: 'SMS OTP sent',
          description: data.message || 'Enter the 6-digit verification code.',
          variant: 'success',
        })
      } catch (err) {
        triggerHaptic('error')
        setFormError(err instanceof Error ? err.message : 'Could not send SMS OTP.')
      } finally {
        setLoadingAction(null)
      }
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
      const data = (await res.json()) as { error?: string; message?: string; demoOtp?: string }
      if (!res.ok) throw new Error(data.error || 'Could not send verification code.')
      if (data.demoOtp) setDemoOtpHint(data.demoOtp)
      setOtpSent(true)
      triggerHaptic('success')
      toast({
        title: 'Verification code sent',
        description: data.message || 'Check your inbox for the 6-digit code.',
        variant: 'success',
      })
    } catch (err) {
      triggerHaptic('error')
      setFormError(err instanceof Error ? err.message : 'Could not send sign-in email.')
    } finally {
      setLoadingAction(null)
    }
  }

  async function handleVerifyOtp(e: FormEvent) {
    e.preventDefault()
    triggerHaptic('tap')
    setFormError(null)
    if (!/^\d{6,8}$/.test(otp.trim())) {
      setFormError('Enter the 6-digit verification code.')
      return
    }
    setLoadingAction('otp')
    try {
      const payload =
        authTab === 'phone'
          ? { action: 'phone-otp', phone: phone.trim(), token: otp.trim() }
          : { action: 'otp', email: email.trim(), token: otp.trim() }

      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Verification failed.')
      triggerHaptic('success')
      toast({
        title: authTab === 'phone' ? 'Number verified & signed in' : 'Email verified & signed in',
        description: 'Welcome to dwn2night Mumbai.',
        variant: 'success',
      })
      router.push(safeNext || '/account/tickets')
      router.refresh()
    } catch (err) {
      triggerHaptic('error')
      setFormError(err instanceof Error ? err.message : 'Invalid verification code.')
    } finally {
      setLoadingAction(null)
    }
  }

  async function handleGoogleLogin() {
    triggerHaptic('tap')
    setFormError(null)
    setLoadingAction('google')
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'google', next: safeNext }),
      })
      const data = (await res.json()) as {
        error?: string
        url?: string
        demoGoogleAvailable?: boolean
      }
      if (!res.ok) throw new Error(data.error || 'Google OAuth is unavailable.')
      if (data.url) {
        window.location.href = data.url
        return
      }
      if (data.demoGoogleAvailable) {
        setLoadingAction(null)
        setGoogleSheetOpen(true)
        return
      }
      throw new Error('Google OAuth redirect URL was not returned.')
    } catch (err) {
      triggerHaptic('error')
      setFormError(err instanceof Error ? err.message : 'Google sign-in failed.')
      setLoadingAction(null)
    }
  }

  async function handleGoogleDemoSubmit(e: FormEvent) {
    e.preventDefault()
    triggerHaptic('tap')
    setLoadingAction('google-demo')
    setFormError(null)
    try {
      const res = await fetch('/api/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'google-demo',
          email: googleEmail.trim(),
          name: googleName.trim() || undefined,
        }),
      })
      const data = (await res.json()) as { error?: string }
      if (!res.ok) throw new Error(data.error || 'Google demo verification failed.')
      triggerHaptic('success')
      setGoogleSheetOpen(false)
      toast({
        title: 'Google account verified',
        description: `Signed in as ${googleEmail.trim()}`,
        variant: 'success',
      })
      router.push(safeNext || '/events')
      router.refresh()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Google verification failed.')
    } finally {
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
            dwn2night BOM
          </StickerBadge>
          {demoMode ? (
            <StickerBadge tone="orange" tilt="1deg">
              <ShieldCheck aria-hidden="true" className="size-3.5" />
              {hasSupabase ? 'LIVE + DEMO' : 'DEMO MODE'}
            </StickerBadge>
          ) : null}
        </div>
        <h1 className="font-poster text-4xl text-[var(--fg)] sm:text-5xl">
          VERIFY &amp; ENTER
        </h1>
        <p className="text-base text-[var(--fg-muted)]">
          Verify your Indian mobile number, email, or Google account for QR passes &amp; house party access.
        </p>

        {currentUser ? (
          <div className="inline-flex flex-wrap items-center gap-2 rounded-[var(--radius-pill)] border border-[var(--acid)]/50 bg-[var(--acid)]/10 px-3 py-1.5 text-xs font-bold text-[var(--acid)]">
            <UserCheck aria-hidden="true" className="size-4" />
            <span>
              Active: {currentUser.display_name}
              {currentUser.phone ? ` · ${currentUser.phone}` : ''}
            </span>
            {currentUser.is_verified ? (
              <BadgeCheck aria-label="Verified" className="size-4 text-[var(--acid)]" />
            ) : null}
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
        {/* Single-column Phone OTP + Email OTP + Google */}
        <section className="rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-5 shadow-[5px_5px_0_#000]">
          <div className="mb-4 grid grid-cols-2 gap-2 rounded-[var(--radius-card)] border border-[var(--line)] bg-[var(--bg)] p-1">
            <button
              type="button"
              onClick={() => {
                setAuthTab('phone')
                setOtpSent(false)
                setOtp('')
                setDemoOtpHint(null)
                setFormError(null)
              }}
              className={cn(
                'min-h-[44px] rounded-[4px] font-mono text-xs font-bold uppercase transition-colors',
                authTab === 'phone'
                  ? 'bg-[var(--orange)] text-[var(--ink)]'
                  : 'text-[var(--fg-muted)]'
              )}
            >
              Mobile (+91)
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('email')
                setOtpSent(false)
                setOtp('')
                setDemoOtpHint(null)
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
          </div>

          <form onSubmit={otpSent ? handleVerifyOtp : handleSendOtp} className="grid gap-4">
            {authTab === 'phone' ? (
              <Input
                type="tel"
                label="Mobile number (+91)"
                placeholder="9820110001 or +91 98201 10001"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                disabled={Boolean(loadingAction)}
                leadingIcon={<Phone className="size-4" />}
                required
              />
            ) : (
              <Input
                type="email"
                label="Email address"
                placeholder="aarav@mumbai.in"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={Boolean(loadingAction)}
                leadingIcon={<Mail className="size-4" />}
                required
              />
            )}

            {otpSent && demoOtpHint ? (
              <div className="flex items-center justify-between rounded-[4px] border border-[var(--acid)] bg-[var(--acid)]/15 px-3 py-2 text-xs">
                <span className="font-semibold text-[var(--fg)]">Demo Verification Code:</span>
                <button
                  type="button"
                  onClick={() => setOtp(demoOtpHint)}
                  className="num rounded bg-[var(--acid)] px-2 py-0.5 font-extrabold text-[var(--ink)]"
                >
                  {demoOtpHint} (Tap to fill)
                </button>
              </div>
            ) : null}

            {otpSent ? (
              <Input
                type="text"
                inputMode="numeric"
                label="6-digit OTP code"
                placeholder="123456"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
                disabled={Boolean(loadingAction)}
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
              loading={loadingAction === 'email' || loadingAction === 'phone' || loadingAction === 'otp'}
            >
              <span>
                {otpSent
                  ? `Verify ${authTab === 'phone' ? 'Number' : 'Email'} & Sign In`
                  : authTab === 'phone'
                    ? 'Send SMS OTP'
                    : 'Send Email OTP'}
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
                  setDemoOtpHint(null)
                }}
              >
                Use a different {authTab === 'phone' ? 'mobile number' : 'email'}
              </Button>
            ) : null}
          </form>

          <div className="mt-4 space-y-3 border-t border-[var(--line)] pt-4">
            <Button
              type="button"
              variant="inverted"
              size="lg"
              fullWidth
              onClick={handleGoogleLogin}
              loading={loadingAction === 'google'}
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="size-4 shrink-0">
                <path
                  fill="#0A0A0B"
                  d="M21.35 11.1h-9.17v2.73h6.51c-.33 3.81-3.5 5.44-6.5 5.44C8.36 19.27 5 16.25 5 12c0-4.1 3.2-7.27 7.2-7.27c3.09 0 4.9 1.97 4.9 1.97L19 4.72S16.56 2 12.1 2C6.42 2 2.03 6.8 2.03 12c0 5.05 4.13 10 10.22 10c5.35 0 9.25-3.67 9.25-9.09c0-1.15-.15-1.81-.15-1.81Z"
                />
              </svg>
              <span>Continue with Google</span>
            </Button>
          </div>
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

      {/* Google Demo Verification Bottom Sheet (when Supabase Google OAuth keys are not set) */}
      <Sheet open={googleSheetOpen} onOpenChange={setGoogleSheetOpen}>
        <SheetContent side="bottom">
          <SheetHeader>
            <SheetTitle>Google Verification (Demo)</SheetTitle>
            <SheetDescription>
              Local Demo Mode has no external Google OAuth keys configured. Verify a Google email below
              to test verified Google sign-in.
            </SheetDescription>
          </SheetHeader>
          <form onSubmit={handleGoogleDemoSubmit} className="grid gap-4">
            <Input
              type="email"
              label="Google Email"
              value={googleEmail}
              onChange={(e) => setGoogleEmail(e.target.value)}
              placeholder="you@gmail.com"
              required
            />
            <Input
              label="Full Name"
              value={googleName}
              onChange={(e) => setGoogleName(e.target.value)}
              placeholder="Aarav Mehta"
            />
            <Button
              type="submit"
              variant="primary"
              size="lg"
              fullWidth
              loading={loadingAction === 'google-demo'}
            >
              Verify &amp; Continue with Google
            </Button>
          </form>
        </SheetContent>
      </Sheet>
    </main>
  )
}
