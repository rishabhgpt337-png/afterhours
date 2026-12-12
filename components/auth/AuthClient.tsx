'use client'

import { useState, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import {
  AlertCircle,
  ArrowRight,
  KeyRound,
  Mail,
  ShieldCheck,
  Sparkles,
  UserCheck,
} from 'lucide-react'
import type { DemoPersona, Profile, UserRole } from '@/lib/types'
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Panel } from '@/components/ui'
import { useToast } from '@/components/ui/toast'
import { cn } from '@/lib/utils'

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

  const [email, setEmail] = useState('')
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
        description: data.message || 'Check your inbox for a 6-digit code or magic link.',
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
      toast({ title: 'Signed in', description: 'Welcome back to Afterhours.', variant: 'success' })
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

      toast({
        title: `Signed in as ${persona.displayName}`,
        description: `${persona.label} workspace active`,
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
    <div className="mx-auto w-full max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="mb-8 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <Badge variant="accent">Afterhours Mumbai</Badge>
            {demoMode ? (
              <Badge variant="info">
                <ShieldCheck aria-hidden="true" className="size-3.5" />
                Demo Mode Active
              </Badge>
            ) : null}
          </div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-[var(--fg)] sm:text-4xl">
            Sign in to Afterhours
          </h1>
          <p className="mt-1.5 text-sm text-[var(--fg-muted)]">
            Access your QR passes, private guestlist invites, VIP tables, and organizer workspace.
          </p>
        </div>
        {currentUser ? (
          <div className="inline-flex items-center gap-2 rounded-[var(--radius-full)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] px-3.5 py-2 text-xs text-[var(--fg-muted)]">
            <UserCheck aria-hidden="true" className="size-4 text-[var(--success)]" />
            <span>
              Active: <strong className="font-medium text-[var(--fg)]">{currentUser.display_name}</strong>
            </span>
          </div>
        ) : null}
      </div>

      {formError ? (
        <Panel className="mb-6 flex items-start gap-3 border-[color-mix(in_oklch,var(--destructive)_45%,var(--border))] bg-[color-mix(in_oklch,var(--destructive)_10%,var(--bg-elevated))]">
          <AlertCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]" />
          <p className="text-sm text-[var(--fg)]">{formError}</p>
        </Panel>
      ) : null}

      <div className={cn('grid gap-6', demoMode ? 'lg:grid-cols-[1fr_1.35fr]' : 'mx-auto max-w-md')}>
        {/* Standard Email OTP & Google OAuth */}
        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Email &amp; OAuth</CardTitle>
            <CardDescription>
              {demoMode
                ? 'Live email OTP and Google OAuth activate automatically when Supabase Auth credentials are configured.'
                : 'Sign in with a 6-digit email verification code, magic link, or Google.'}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            {demoMode && !hasSupabase ? (
              <div className="rounded-[var(--radius-sm)] border border-[var(--border-bright)] bg-[var(--bg-raised)] p-3.5 text-xs leading-relaxed text-[var(--fg-muted)]">
                Running in local Demo Mode without external Supabase Auth keys. Use any one-click
                Mumbai persona on the right to test every role end-to-end.
              </div>
            ) : null}

            <form onSubmit={otpSent ? handleVerifyOtp : handleSendEmail} className="grid gap-3">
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

              {otpSent ? (
                <Input
                  type="text"
                  inputMode="numeric"
                  label="6-digit verification code"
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
                fullWidth
                disabled={demoMode}
                loading={loadingAction === 'email' || loadingAction === 'otp'}
              >
                {otpSent ? 'Verify code & sign in' : 'Send OTP / Magic Link'}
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
              <>
                <div className="relative flex items-center py-1">
                  <div className="flex-grow border-t border-[var(--border)]" />
                  <span className="px-3 text-xs text-[var(--fg-subtle)]">or</span>
                  <div className="flex-grow border-t border-[var(--border)]" />
                </div>

                <Button
                  type="button"
                  variant="outline"
                  fullWidth
                  onClick={handleGoogleLogin}
                  loading={loadingAction === 'google'}
                >
                  Continue with Google
                </Button>
              </>
            ) : null}
          </CardContent>
        </Card>

        {/* One-Click Demo Sign-In */}
        {demoMode ? (
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2">
                  <Sparkles aria-hidden="true" className="size-4 text-[var(--accent-glow)]" />
                  One-Click Demo Sign-In
                </CardTitle>
                <Badge variant="accent">6 Mumbai Personas</Badge>
              </div>
              <CardDescription>
                Switch between seeded attendees, house hosts, club owners, promoters, door staff, and
                admins with persisted PGlite state.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-2.5 sm:grid-cols-2">
              {personas.map((persona) => {
                const isActive = currentUser?.id === persona.id
                const isLoading = loadingAction === persona.id
                return (
                  <button
                    key={persona.id}
                    type="button"
                    disabled={Boolean(loadingAction)}
                    onClick={() => handleDemoLogin(persona)}
                    className={cn(
                      'group flex min-h-[76px] flex-col justify-between gap-2 rounded-[var(--radius-md)] border p-3.5 text-left transition-all',
                      isActive
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border)] bg-[var(--bg-raised)] hover:border-[var(--border-bright)] hover:bg-[var(--bg-elevated)]'
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-semibold text-[var(--fg)]">
                          {persona.label} — {persona.displayName}
                        </p>
                        <p className="mt-0.5 font-mono text-[11px] text-[var(--fg-muted)]">
                          @{persona.username}
                        </p>
                      </div>
                      {isActive ? (
                        <Badge variant="accent">Active</Badge>
                      ) : (
                        <ArrowRight
                          aria-hidden="true"
                          className="size-4 shrink-0 text-[var(--fg-muted)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--fg)]"
                        />
                      )}
                    </div>
                    <p className="text-xs text-[var(--fg-muted)]">
                      {isLoading ? 'Switching workspace...' : persona.subtitle}
                    </p>
                  </button>
                )
              })}
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  )
}
