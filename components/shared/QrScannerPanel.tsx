'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  CloudOff,
  Download,
  RefreshCw,
  ScanLine,
  UploadCloud,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useToast } from '@/components/ui/toast'
import { formatISTTime } from '@/lib/types'
import { cn } from '@/lib/utils'

interface CachedTicket {
  id: string
  qr_code: string
  attendee_name: string
  tier_name: string | null
  status: string
  checked_in_at: string | null
}

interface PendingScan {
  qrToken: string
  eventId: string
  scannedAt: string
}

interface ScanFeedItem {
  id: string
  qrToken: string
  valid: boolean
  code: string
  message: string
  attendeeName?: string
  tierName?: string | null
  timestamp: string
  offline?: boolean
}

export interface QrScannerPanelProps {
  eventId: string
  eventTitle: string
  initialTotal: number
  initialCheckedIn: number
  onCheckInSuccess?: () => void
}

export function QrScannerPanel({
  eventId,
  eventTitle,
  initialTotal,
  initialCheckedIn,
  onCheckInSuccess,
}: QrScannerPanelProps) {
  const { toast } = useToast()
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const controlsRef = useRef<{ stop: () => void } | null>(null)

  const cacheKey = `ah_door_cache_${eventId}`
  const queueKey = `ah_door_queue_${eventId}`

  const [cameraActive, setCameraActive] = useState(false)
  const [cameraError, setCameraError] = useState<string | null>(null)
  const [manualToken, setManualToken] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [syncing, setSyncing] = useState(false)
  const [caching, setCaching] = useState(false)

  const [isOnline, setIsOnline] = useState(true)
  const [offlineSim, setOfflineSim] = useState(false)
  const effectiveOnline = isOnline && !offlineSim

  const [totalTickets, setTotalTickets] = useState(initialTotal)
  const [checkedInCount, setCheckedInCount] = useState(initialCheckedIn)
  const [cachedTickets, setCachedTickets] = useState<CachedTicket[]>([])
  const [cachedAt, setCachedAt] = useState<string | null>(null)
  const [pendingQueue, setPendingQueue] = useState<PendingScan[]>([])
  const [feed, setFeed] = useState<ScanFeedItem[]>([])

  useEffect(() => {
    setTotalTickets(initialTotal)
    setCheckedInCount(initialCheckedIn)
  }, [initialTotal, initialCheckedIn])

  useEffect(() => {
    if (typeof window === 'undefined') return
    setIsOnline(navigator.onLine)
    const onOnline = () => setIsOnline(true)
    const onOffline = () => setIsOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)

    try {
      const rawCache = localStorage.getItem(cacheKey)
      if (rawCache) {
        const parsed = JSON.parse(rawCache) as { tickets?: CachedTicket[]; cachedAt?: string }
        if (Array.isArray(parsed.tickets)) setCachedTickets(parsed.tickets)
        if (parsed.cachedAt) setCachedAt(parsed.cachedAt)
      }
      const rawQueue = localStorage.getItem(queueKey)
      if (rawQueue) {
        const parsedQ = JSON.parse(rawQueue) as PendingScan[]
        if (Array.isArray(parsedQ)) setPendingQueue(parsedQ)
      }
    } catch {
      // Ignore corrupt localStorage
    }

    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [cacheKey, queueKey])

  const stopCamera = useCallback(() => {
    try {
      controlsRef.current?.stop()
    } catch {
      // Ignore stop error
    }
    controlsRef.current = null
    setCameraActive(false)
  }, [])

  useEffect(() => stopCamera, [stopCamera])

  const cacheForOffline = async () => {
    setCaching(true)
    try {
      const res = await fetch(`/api/checkin?eventId=${encodeURIComponent(eventId)}`)
      const data = (await res.json()) as {
        error?: string
        tickets?: CachedTicket[]
        stats?: { total: number; checked_in: number }
        cachedAt?: string
      }
      if (!res.ok) throw new Error(data.error || 'Could not cache tickets.')
      const list = data.tickets ?? []
      const stamp = data.cachedAt || new Date().toISOString()
      setCachedTickets(list)
      setCachedAt(stamp)
      if (data.stats) {
        setTotalTickets(data.stats.total)
        setCheckedInCount(data.stats.checked_in)
      }
      localStorage.setItem(cacheKey, JSON.stringify({ tickets: list, cachedAt: stamp }))
      toast({
        title: `Cached ${list.length} passes offline`,
        description: 'Door scanner can validate and queue scans if venue Wi-Fi drops.',
        variant: 'success',
      })
    } catch (err) {
      toast({
        title: 'Offline cache failed',
        description: (err as Error).message,
        variant: 'destructive',
      })
    } finally {
      setCaching(false)
    }
  }

  const syncQueue = useCallback(async () => {
    if (pendingQueue.length === 0 || !effectiveOnline || syncing) return
    setSyncing(true)
    try {
      const res = await fetch('/api/checkin', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId, scans: pendingQueue }),
      })
      const data = (await res.json()) as {
        error?: string
        stats?: { total: number; checked_in: number } | null
        summary?: { synced: number; duplicates: number; invalid: number }
      }
      if (!res.ok) throw new Error(data.error || 'Sync failed.')
      setPendingQueue([])
      localStorage.removeItem(queueKey)
      if (data.stats) {
        setTotalTickets(data.stats.total)
        setCheckedInCount(data.stats.checked_in)
      }
      toast({
        title: 'Offline queue synced',
        description: `${data.summary?.synced ?? 0} checked in, ${data.summary?.duplicates ?? 0} duplicate, ${data.summary?.invalid ?? 0} invalid.`,
        variant: 'success',
      })
      onCheckInSuccess?.()
    } catch (err) {
      toast({
        title: 'Sync deferred',
        description: (err as Error).message,
        variant: 'warning',
      })
    } finally {
      setSyncing(false)
    }
  }, [effectiveOnline, eventId, onCheckInSuccess, pendingQueue, queueKey, syncing, toast])

  useEffect(() => {
    if (effectiveOnline && pendingQueue.length > 0) {
      void syncQueue()
    }
  }, [effectiveOnline, pendingQueue.length, syncQueue])

  const processToken = useCallback(
    async (rawToken: string) => {
      const token = rawToken.trim()
      if (!token) return
      setSubmitting(true)

      const pushFeed = (item: ScanFeedItem) =>
        setFeed((prev) => [item, ...prev].slice(0, 25))

      if (!effectiveOnline) {
        const match = cachedTickets.find((t) => t.qr_code === token)
        if (!match) {
          pushFeed({
            id: `${Date.now()}`,
            qrToken: token,
            valid: false,
            code: cachedTickets.length ? 'not_found' : 'offline_no_cache',
            message: cachedTickets.length
              ? 'Pass not in offline cache. Verify token or reconnect.'
              : 'Offline without cached guest list. Tap "Cache tickets offline" when connected.',
            timestamp: formatISTTime(new Date()),
            offline: true,
          })
          setSubmitting(false)
          return
        }

        if (match.status === 'checked_in' || match.checked_in_at) {
          pushFeed({
            id: `${Date.now()}`,
            qrToken: token,
            valid: false,
            code: 'already_checked_in',
            message: `Already checked in at ${formatISTTime(match.checked_in_at || new Date())}`,
            attendeeName: match.attendee_name,
            tierName: match.tier_name,
            timestamp: formatISTTime(new Date()),
            offline: true,
          })
          setSubmitting(false)
          return
        }

        const nowIso = new Date().toISOString()
        const updatedCache = cachedTickets.map((t) =>
          t.id === match.id ? { ...t, status: 'checked_in', checked_in_at: nowIso } : t
        )
        const nextQueue = [...pendingQueue, { qrToken: token, eventId, scannedAt: nowIso }]
        setCachedTickets(updatedCache)
        setPendingQueue(nextQueue)
        setCheckedInCount((c) => c + 1)
        localStorage.setItem(cacheKey, JSON.stringify({ tickets: updatedCache, cachedAt }))
        localStorage.setItem(queueKey, JSON.stringify(nextQueue))

        pushFeed({
          id: `${Date.now()}`,
          qrToken: token,
          valid: true,
          code: 'checked_in',
          message: 'Queued offline — entry approved.',
          attendeeName: match.attendee_name,
          tierName: match.tier_name,
          timestamp: formatISTTime(nowIso),
          offline: true,
        })
        setManualToken('')
        setSubmitting(false)
        return
      }

      try {
        const res = await fetch('/api/checkin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ qrToken: token, eventId }),
        })
        const data = (await res.json()) as {
          error?: string
          result?: {
            valid: boolean
            code: string
            message: string
            ticket?: { attendee_name: string; tier_name: string | null }
          }
          stats?: { total: number; checked_in: number } | null
        }

        if (!res.ok || !data.result) {
          throw new Error(data.error || 'Check-in request failed.')
        }

        if (data.stats) {
          setTotalTickets(data.stats.total)
          setCheckedInCount(data.stats.checked_in)
        } else if (data.result.valid) {
          setCheckedInCount((c) => c + 1)
        }

        pushFeed({
          id: `${Date.now()}`,
          qrToken: token,
          valid: data.result.valid,
          code: data.result.code,
          message: data.result.message,
          attendeeName: data.result.ticket?.attendee_name,
          tierName: data.result.ticket?.tier_name,
          timestamp: formatISTTime(new Date()),
        })

        if (data.result.valid) {
          setManualToken('')
          onCheckInSuccess?.()
        }
      } catch (err) {
        pushFeed({
          id: `${Date.now()}`,
          qrToken: token,
          valid: false,
          code: 'error',
          message: (err as Error).message,
          timestamp: formatISTTime(new Date()),
        })
      } finally {
        setSubmitting(false)
      }
    },
    [cacheKey, cachedAt, cachedTickets, effectiveOnline, eventId, onCheckInSuccess, pendingQueue, queueKey]
  )

  const startCamera = async () => {
    setCameraError(null)
    if (!videoRef.current) return
    try {
      const { BrowserQRCodeReader } = await import('@zxing/browser')
      const reader = new BrowserQRCodeReader()
      setCameraActive(true)
      const controls = await reader.decodeFromVideoDevice(
        undefined,
        videoRef.current,
        (result, _err, ctrl) => {
          if (result) {
            ctrl.stop()
            controlsRef.current = null
            setCameraActive(false)
            const text = result.getText()
            setManualToken(text)
            void processToken(text)
          }
        }
      )
      controlsRef.current = controls
    } catch (err) {
      setCameraActive(false)
      setCameraError(
        (err as Error)?.message ||
          'Camera unavailable or permission denied. Use manual token entry below.'
      )
    }
  }

  const pct = totalTickets > 0 ? Math.min(100, Math.round((checkedInCount / totalTickets) * 100)) : 0

  return (
    <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr]">
      {/* Left column: scanner & offline controls */}
      <div className="grid gap-4 self-start rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border)] pb-4">
          <div>
            <h2 className="font-display text-base font-semibold text-[var(--fg)]">
              Door Check-In Scanner
            </h2>
            <p className="text-xs text-[var(--fg-muted)]">{eventTitle}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={effectiveOnline ? 'success' : 'warning'}>
              {effectiveOnline ? (
                <>
                  <Wifi aria-hidden="true" className="size-3" />
                  <span>Online</span>
                </>
              ) : (
                <>
                  <WifiOff aria-hidden="true" className="size-3" />
                  <span>Offline queue</span>
                </>
              )}
            </Badge>
            <button
              type="button"
              onClick={() => setOfflineSim((v) => !v)}
              className="min-h-[32px] rounded-[var(--radius-sm)] border border-[var(--border-bright)] px-2.5 text-xs text-[var(--fg-muted)] hover:bg-[var(--bg-raised)] hover:text-[var(--fg)]"
            >
              {offlineSim ? 'Go online' : 'Test offline'}
            </button>
          </div>
        </div>

        {/* Live attendance progress bar */}
        <div className="grid gap-2">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-[var(--fg-muted)]">Admitted guests</span>
            <span className="num text-sm font-semibold text-[var(--fg)]">
              {checkedInCount} / {totalTickets} <span className="text-xs font-normal text-[var(--fg-muted)]">({pct}%)</span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-[var(--bg-raised)]">
            <div
              className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Camera viewport */}
        <div className="relative overflow-hidden rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg)]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={cn(
              'aspect-video w-full object-cover',
              !cameraActive && 'hidden'
            )}
          />
          {!cameraActive ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center">
              <ScanLine aria-hidden="true" className="size-8 text-[var(--fg-muted)]" />
              <div className="max-w-xs">
                <p className="text-sm font-medium text-[var(--fg)]">Camera QR Reader</p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Point your device camera at an attendee&apos;s Afterhours QR pass.
                </p>
              </div>
              <Button variant="inverted" size="sm" onClick={startCamera}>
                <Camera aria-hidden="true" className="size-4" />
                Start camera
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--bg-elevated)] px-3 py-2">
              <span className="text-xs text-[var(--fg-muted)]">Scanning for AH1 QR pass...</span>
              <Button variant="outline" size="sm" onClick={stopCamera}>
                <CameraOff aria-hidden="true" className="size-4" />
                Stop camera
              </Button>
            </div>
          )}
        </div>

        {cameraError ? (
          <p role="alert" className="rounded-[var(--radius-sm)] border border-[color-mix(in_oklch,var(--warning)_40%,transparent)] bg-[color-mix(in_oklch,var(--warning)_10%,transparent)] px-3 py-2 text-xs text-[var(--warning)]">
            {cameraError}
          </p>
        ) : null}

        {/* Manual entry */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void processToken(manualToken)
          }}
          className="flex flex-col gap-2 sm:flex-row sm:items-end"
        >
          <Input
            label="Manual ticket token"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="AH1.tkt-01.evt-..."
            containerClassName="flex-1"
            className="font-mono text-xs"
          />
          <Button
            type="submit"
            variant="inverted"
            loading={submitting}
            disabled={!manualToken.trim()}
          >
            Scan pass
          </Button>
        </form>

        {/* Offline cache & queue sync bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] pt-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" loading={caching} onClick={cacheForOffline}>
              <Download aria-hidden="true" className="size-3.5" />
              Cache tickets offline
            </Button>
            {cachedTickets.length > 0 ? (
              <span className="num text-xs text-[var(--fg-muted)]">
                {cachedTickets.length} cached
                {cachedAt ? ` · ${formatISTTime(cachedAt)}` : ''}
              </span>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            {pendingQueue.length > 0 ? (
              <Badge variant="warning" className="num">
                <CloudOff aria-hidden="true" className="size-3" />
                {pendingQueue.length} pending sync
              </Badge>
            ) : null}
            {pendingQueue.length > 0 ? (
              <Button
                variant="outline"
                size="sm"
                loading={syncing}
                disabled={!effectiveOnline}
                onClick={() => void syncQueue()}
              >
                <UploadCloud aria-hidden="true" className="size-3.5" />
                Sync now
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {/* Right column: real-time scan feed */}
      <div className="grid gap-3 self-start rounded-[var(--radius-md)] border border-[var(--border)] bg-[var(--bg-elevated)] p-5">
        <div className="flex items-center justify-between border-b border-[var(--border)] pb-3">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">
              Recent Scan Feed
            </h3>
            <p className="text-xs text-[var(--fg-muted)]">
              HMAC-verified door log
            </p>
          </div>
          {feed.length > 0 ? (
            <button
              type="button"
              onClick={() => setFeed([])}
              className="inline-flex items-center gap-1 text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <RefreshCw aria-hidden="true" className="size-3" />
              Clear
            </button>
          ) : null}
        </div>

        {feed.length === 0 ? (
          <div className="rounded-[var(--radius-sm)] border border-dashed border-[var(--border-bright)] px-4 py-10 text-center text-xs text-[var(--fg-muted)]">
            No scans recorded in this session yet. Scan a QR code or paste an AH1 token to admit guests.
          </div>
        ) : (
          <div className="grid max-h-[420px] gap-2 overflow-y-auto">
            {feed.map((item) => {
              const isDup = item.code === 'already_checked_in'
              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-start gap-3 rounded-[var(--radius-sm)] border p-3',
                    item.valid
                      ? 'border-[color-mix(in_oklch,var(--success)_40%,transparent)] bg-[color-mix(in_oklch,var(--success)_8%,transparent)]'
                      : isDup
                        ? 'border-[color-mix(in_oklch,var(--warning)_40%,transparent)] bg-[color-mix(in_oklch,var(--warning)_8%,transparent)]'
                        : 'border-[color-mix(in_oklch,var(--destructive)_40%,transparent)] bg-[color-mix(in_oklch,var(--destructive)_8%,transparent)]'
                  )}
                >
                  {item.valid ? (
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--success)]" />
                  ) : isDup ? (
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--warning)]" />
                  ) : (
                    <XCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--destructive)]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[var(--fg)]">
                        {item.attendeeName || 'Unknown pass'}
                      </span>
                      <span className="num shrink-0 text-[11px] text-[var(--fg-muted)]">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{item.message}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-[var(--fg-subtle)]">
                      {item.tierName ? <span>{item.tierName}</span> : null}
                      {item.offline ? <span>· Queued offline</span> : null}
                      <span className="truncate font-mono">{item.qrToken.slice(0, 22)}…</span>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
