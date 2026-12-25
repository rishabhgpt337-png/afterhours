'use client'

import Link from 'next/link'
import { useState, type FormEvent } from 'react'
import { ArrowRight, ChevronDown, LoaderCircle, Mail } from 'lucide-react'
import { getCountryCallingCode, parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/min'
import { LaunchBackdrop } from './LaunchBackdrop'
import styles from './auth.module.css'

type Props = {
  state: 'signed-out' | 'profile' | 'pending' | 'restricted'
  reference?: string
  next: string
  hasSupabase: boolean
  failed: boolean
  countries:{code:CountryCode;name:string;dial:string}[]
}
type Action = 'google' | 'email' | 'complete' | 'logout'

function GoogleIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24">
      <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.76h3.56c2.08-1.92 3.28-4.74 3.28-8.09Z"/>
      <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.56-2.76c-.98.66-2.23 1.06-3.72 1.06-2.86 0-5.29-1.93-6.16-4.53H2.17v2.84A11 11 0 0 0 12 23Z"/>
      <path fill="#FBBC05" d="M5.84 14.11a6.66 6.66 0 0 1 0-4.22V7.05H2.17a11 11 0 0 0 0 9.9Z"/>
      <path fill="#EA4335" d="M12 5.36c1.62 0 3.06.56 4.2 1.64l3.15-3.15A10.54 10.54 0 0 0 12 1 11 11 0 0 0 2.17 7.05l3.67 2.84C6.71 7.29 9.14 5.36 12 5.36Z"/>
    </svg>
  )
}

export function AuthClient({state, reference, next, hasSupabase, failed, countries}: Props) {
  const [email, setEmail] = useState('')
  const [country, setCountry] = useState<CountryCode>('IN')
  const [phone, setPhone] = useState('')
  const [dob, setDob] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState<Action | null>(null)
  const [error, setError] = useState(failed ? 'That sign-in link expired or could not be verified. Please try again.' : '')
  const live = hasSupabase

  async function submit(action: Action, fields: Record<string, string> = {}) {
    if (busy) return
    setBusy(action)
    setError('')
    try {
      const response = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({action, next, ...fields}),
      })
      const data: { error?: string; redirect?: string } = await response.json()
      if (!response.ok || data.error) {
        setError(data.error || 'We couldn’t complete that request. Please try again.')
      } else if (data.redirect) {
        window.location.assign(data.redirect)
        return
      } else if (action === 'email') {
        setSent(true)
      } else {
        window.location.reload()
        return
      }
    } catch {
      setError('We couldn’t connect. Check your connection and try again.')
    }
    setBusy(null)
  }

  function complete(event: FormEvent) {
    event.preventDefault()
    const number = parsePhoneNumberFromString(phone.trim(), { defaultCountry: country, extract: false })
    if (!number?.isValid() || number.ext || number.countryCallingCode !== getCountryCallingCode(country)) {
      setError('Enter a valid mobile number for the selected country code.')
      return
    }
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata' }).format(new Date())
    const cutoff = String(Number(today.slice(0,4)) - 18) + today.slice(4)
    if (!dob || dob > cutoff) {
      setError('You must be at least 18 to join dwn2night.')
      return
    }
    void submit('complete', {phone: number.number, dob})
  }

  const progress = busy ? <LoaderCircle aria-hidden size={19} className={styles.spinner}/> : <ArrowRight aria-hidden size={19}/>
  return (
    <main className={styles.screen}>
      <LaunchBackdrop showIntro={state === 'signed-out' && !failed} />
      <div className={styles.stage}>
        <div className={styles.identity}>
          <div className={styles.mark} aria-label="dwn2night">dwn2night<sup>*</sup></div>

        </div>

        <section className={styles.form} aria-busy={Boolean(busy)}>
          {state === 'signed-out' && !sent && (
            <>
              <h1 className={styles.signIn}>Sign in to continue</h1>

                  <button className={styles.google} type="button" disabled={!live || Boolean(busy)} onClick={() => submit('google')}>
                    <GoogleIcon /> {busy === 'google' ? 'Connecting…' : 'Continue with Google'}
                  </button>
                  <div className={styles.or}>or</div>
              <form onSubmit={e => {
                e.preventDefault()
                if (live) void submit('email', {email:email.trim()})
              }}>
                <label htmlFor="email">Email address</label>
                <input id="email" type="email" autoComplete="email" placeholder="you@example.com"
                  value={email} onChange={e => setEmail(e.target.value)} required maxLength={254} disabled={!live || Boolean(busy)} />
                <button className={styles.primary} disabled={!live || Boolean(busy)}>
                  Continue with email {progress}
                </button>
                {!live && <p role="status" className={styles.unavailable}>Google and email sign-in are currently unavailable.</p>}
              </form>
            </>
          )}
          {sent && (
            <>
              <Mail aria-hidden size={32} className={styles.icon} />
              <h1>Check your inbox</h1>
              <p className={styles.description} role="status">Open the sign-in link sent to <strong>{email}</strong> in this browser.</p>
              <button type="button" className={styles.textButton} onClick={() => {setSent(false); setError('')}}>Use a different email</button>
            </>
          )}
          {state === 'profile' && (
            <>
              <h1>One last step</h1>
              <p className={styles.description}>You must be 18 or older to join.</p>
              <form onSubmit={complete}>
                <label htmlFor="phone">Mobile number</label>
                <div className={styles.phone}>
                  <div className={styles.dial}>
                    <span aria-hidden>{country} +{getCountryCallingCode(country)}</span>
                    <ChevronDown aria-hidden size={15}/>
                    <select aria-label="Country calling code" value={country} disabled={Boolean(busy)}
                      onChange={e => setCountry(e.target.value as CountryCode)}>
                      {countries.map(c => <option key={c.code} value={c.code}>{c.name} (+{c.dial})</option>)}
                    </select>
                  </div>
                  <input type="tel" autoComplete="tel-national" id="phone" placeholder="Mobile number"
                    value={phone} disabled={Boolean(busy)} maxLength={28} onChange={e => setPhone(e.target.value)} required />
                </div>
                <p className={styles.hint}>No SMS code required. Your number stays unverified.</p>
                <label htmlFor="dob">Date of birth</label>
                <input id="dob" type="date" autoComplete="bday" min="1900-01-01" required value={dob}
                  disabled={Boolean(busy)} onChange={e => setDob(e.target.value)} />
                <p className={styles.hint}>Private to you and the age review team.</p>
                <button className={styles.primary} disabled={Boolean(busy)}>Continue {progress}</button>
              </form>
            </>
          )}
          {state === 'pending' && (
            <>
              <h1>One last age check</h1>
              <p className={styles.description}>Youâ€™re signed in. A reviewer needs to confirm youâ€™re 18 or older in person before you can enter.</p>
              {reference && <p className={styles.hint}>Show this screen at your check Â· <strong>{reference}</strong></p>}
              <Link className={styles.textButton} href="/support#age">How to arrange a check</Link>
              <button type="button" disabled={Boolean(busy)} className={styles.primary} onClick={() => window.location.reload()}>Check status {progress}</button>
            </>
          )}
          {state === 'restricted' && <><h1>Account on hold</h1><Link href="/support#appeal">Request a review</Link></>}
          {error && <p role="alert" className={styles.error}>{error}</p>}
          {state !== 'signed-out' && (
            <button type="button" className={styles.textButton} disabled={Boolean(busy)} onClick={() => submit('logout')}>Sign out</button>
          )}
          <nav aria-label="Help and policies" className={styles.links}>
            <Link href="/privacy">Privacy</Link>
            <Link href="/safety">Safety</Link>
            <Link href="/support">Support</Link>
            {state === 'pending' && <Link href="/support#appeal">Appeal</Link>}
          </nav>
        </section>
      </div>
    </main>
  )
}
