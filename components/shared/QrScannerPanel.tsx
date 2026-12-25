'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import {
  AlertTriangle,
  Camera,
  CameraOff,
  CheckCircle2,
  CloudOff,
  Download,
  Maximize2,
  Minimize2,
  RefreshCw,
  ScanLine,
  UploadCloud,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react'
import { triggerHaptic } from '@/lib/haptics'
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
  minimumAge: number
  photoIdChecked: boolean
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

  const [fullScreen, setFullScreen] = useState(false)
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

  const latestScan = feed[0] ?? null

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
        minimumAge?: number
        tickets?: CachedTicket[]
        stats?: { total: number; checked_in: number }
        cachedAt?: string
      }
      if (!res.ok) throw new Error(data.error || 'Could not cache tickets.')
      localStorage.setItem(cacheKey+'_minimum',String(data.minimumAge))
      const list = data.tickets ?? []
      const stamp = data.cachedAt || new Date().toISOString()
      setCachedTickets(list)
      setCachedAt(stamp)
      if (data.stats) {
        setTotalTickets(data.stats.total)
        setCheckedInCount(data.stats.checked_in)
      }
      localStorage.setItem(cacheKey, JSON.stringify({ tickets: list, cachedAt: stamp }))
      triggerHaptic('success')
      toast({
        title: `Cached ${list.length} passes offline`,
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
        description: `${data.summary?.synced ?? 0} checked in, ${data.summary?.duplicates ?? 0} duplicate.`,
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
      let minimumAge=Number(localStorage.getItem(cacheKey+'_minimum'))
      if(effectiveOnline){
        try{
          const policy=await fetch('/api/checkin?policy=1&eventId='+encodeURIComponent(eventId),{cache:'no-store'})
          if(!policy.ok)throw new Error()
          minimumAge=(await policy.json()).minimumAge
        }catch{minimumAge=0}
      }
      if(!Number.isInteger(minimumAge)||minimumAge<18){
        toast({title:'Age policy unavailable. Independent door staff must connect before scanning.',variant:'destructive'})
        return
      }
      if (!window.confirm(`Check the guest’s original photo ID now. Does the photo match, and is the guest at least ${minimumAge}? Cancel if unsure. Do not photograph or copy ID.`))return
      setSubmitting(true)

      const pushFeed = (item: ScanFeedItem) =>
        setFeed((prev) => [item, ...prev].slice(0, 25))

      if (!effectiveOnline) {
        const match = cachedTickets.find((t) => t.qr_code === token)
        if (!match) {
          triggerHaptic('error')
          pushFeed({
            id: `${Date.now()}`,
            qrToken: token,
            valid: false,
            code: cachedTickets.length ? 'not_found' : 'offline_no_cache',
            message: cachedTickets.length
              ? 'Pass not in offline cache.'
              : 'No offline cache. Tap Cache Passes first.',
            timestamp: formatISTTime(new Date()),
            offline: true,
          })
          setSubmitting(false)
          return
        }

        if (match.status === 'checked_in' || match.checked_in_at) {
          triggerHaptic('error')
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
        const nextQueue = [...pendingQueue, { qrToken: token, eventId, minimumAge, photoIdChecked:true, scannedAt: nowIso }]
        setCachedTickets(updatedCache)
        setPendingQueue(nextQueue)
        localStorage.setItem(cacheKey, JSON.stringify({ tickets: updatedCache, cachedAt }))
        localStorage.setItem(queueKey, JSON.stringify(nextQueue))

        triggerHaptic('tap')
        pushFeed({
          id: `${Date.now()}`,
          qrToken: token,
          valid: false,
          code: 'pending',
          message: 'Pending sync · verify online before entry',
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
          body: JSON.stringify({ qrToken: token, eventId, minimumAge, photoIdChecked:true }),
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

        triggerHaptic(data.result.valid ? 'success' : 'error')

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
        triggerHaptic('error')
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
          'Camera unavailable or permission denied. Use token entry below.'
      )
    }
  }

  const pct = totalTickets > 0 ? Math.min(100, Math.round((checkedInCount / totalTickets) * 100)) : 0

  const bannerStatus = latestScan
    ? latestScan.valid
      ? 'valid'
      : latestScan.code === 'already_checked_in'
        ? 'already_used'
        : 'invalid'
    : null

  return (
    <div
      className={cn(
        fullScreen
          ? 'fixed inset-0 z-50 flex flex-col gap-4 overflow-y-auto bg-[#0A0A0B] p-4 pb-8'
          : 'grid gap-5 lg:grid-cols-[1.15fr_1fr]'
      )}
    >
      {/* Big VALID / ALREADY USED / INVALID Banner */}
      {bannerStatus ? (
        <div
          role="status"
          aria-live="polite"
          className={cn(
            'rounded-[var(--radius-card)] border-2 border-[var(--ink)] p-4 shadow-[5px_5px_0_#000]',
            fullScreen ? 'w-full' : 'lg:col-span-2',
            bannerStatus === 'valid'
              ? 'bg-[#28E070] text-[#0A0A0B]'
              : bannerStatus === 'already_used'
                ? 'bg-[var(--acid)] text-[#0A0A0B]'
                : 'bg-[#FF3355] text-white'
          )}
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              {bannerStatus === 'valid' ? (
                <CheckCircle2 aria-hidden="true" className="size-8 shrink-0" />
              ) : bannerStatus === 'already_used' ? (
                <AlertTriangle aria-hidden="true" className="size-8 shrink-0" />
              ) : (
                <XCircle aria-hidden="true" className="size-8 shrink-0" />
              )}
              <div>
                <p className="font-poster text-2xl sm:text-3xl">
                  {bannerStatus === 'valid'
                    ? 'VALID — ADMIT GUEST'
                    : bannerStatus === 'already_used'
                      ? 'ALREADY USED'
                      : 'INVALID PASS'}
                </p>
                <p className="text-sm font-bold opacity-90">
                  {latestScan?.attendeeName ? `${latestScan.attendeeName} · ` : ''}
                  {latestScan?.message}
                </p>
              </div>
            </div>
            <span className="num shrink-0 rounded-[4px] border border-black/25 bg-black/15 px-2.5 py-1 text-xs font-extrabold">
              {latestScan?.timestamp}
            </span>
          </div>
        </div>
      ) : null}

      {/* Scanner Controls */}
      <div className="grid gap-4 self-start rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--line)] pb-3">
          <div className="min-w-0">
            <h2 className="font-poster text-2xl text-[var(--fg)]">DOOR SCANNER</h2>
            <p className="truncate text-xs text-[var(--fg-muted)]">{eventTitle}</p>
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
                  <span>Offline</span>
                </>
              )}
            </Badge>
            <button
              type="button"
              onClick={() => setOfflineSim((v) => !v)}
              className="min-h-[40px] rounded-[var(--radius-card)] border border-[var(--border-bright)] px-2.5 font-mono text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              {offlineSim ? 'Go online' : 'Test offline'}
            </button>
            <button
              type="button"
              onClick={() => setFullScreen((v) => !v)}
              aria-label={fullScreen ? 'Exit full-screen scanner' : 'Open full-screen scanner'}
              className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[var(--radius-card)] border-2 border-[var(--ink)] bg-[var(--acid)] text-[var(--ink)]"
            >
              {fullScreen ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
            </button>
          </div>
        </div>

        {/* Running counter */}
        <div className="rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg)] p-3.5">
          <div className="flex items-baseline justify-between">
            <span className="font-mono text-xs font-bold text-[var(--fg-muted)] uppercase">
              Admitted Counter
            </span>
            <span className="num text-2xl font-extrabold text-[var(--acid)]">
              {checkedInCount} <span className="text-sm text-[var(--fg-muted)]">/ {totalTickets} ({pct}%)</span>
            </span>
          </div>
          <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-[var(--bg-raised)]">
            <div
              className="h-full rounded-full bg-[var(--orange)] transition-all duration-200"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>

        {/* Camera viewport */}
        <div className="relative overflow-hidden rounded-[var(--radius-card)] border-2 border-[var(--border-bright)] bg-[var(--bg)]">
          <video
            ref={videoRef}
            muted
            playsInline
            className={cn('aspect-video w-full object-cover', !cameraActive && 'hidden')}
          />
          {!cameraActive ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 p-5 text-center">
              <ScanLine aria-hidden="true" className="size-9 text-[var(--orange)]" />
              <div className="max-w-xs">
                <p className="font-bold text-[var(--fg)]">Camera QR Reader</p>
                <p className="mt-1 text-xs text-[var(--fg-muted)]">
                  Scan attendee AH1 passes at the gate.
                </p>
              </div>
              <Button variant="primary" size="md" onClick={startCamera}>
                <Camera aria-hidden="true" className="size-4" />
                Start Camera
              </Button>
            </div>
          ) : (
            <div className="flex items-center justify-between border-t border-[var(--line)] bg-[var(--bg-elevated)] px-3 py-2">
              <span className="font-mono text-xs text-[var(--acid)]">SCANNING AH1 PASS...</span>
              <Button variant="outline" size="sm" onClick={stopCamera}>
                <CameraOff aria-hidden="true" className="size-4" />
                Stop
              </Button>
            </div>
          )}
        </div>

        {cameraError ? (
          <p role="alert" className="rounded-[4px] border border-[var(--acid)]/50 bg-[var(--acid)]/10 px-3 py-2 text-xs text-[var(--acid)]">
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
            label="Manual pass token"
            value={manualToken}
            onChange={(e) => setManualToken(e.target.value)}
            placeholder="AH1.tkt-01.evt-..."
            containerClassName="flex-1"
            className="font-mono"
          />
          <Button
            type="submit"
            variant="primary"
            loading={submitting}
            disabled={!manualToken.trim()}
          >
            Scan Pass
          </Button>
        </form>

        {/* Offline cache & queue sync bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-3">
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" loading={caching} onClick={cacheForOffline}>
              <Download aria-hidden="true" className="size-4" />
              Cache Offline
            </Button>
            {cachedTickets.length > 0 ? (
              <span className="num text-xs text-[var(--fg-muted)]">
                {cachedTickets.length} cached{cachedAt ? ` · ${formatISTTime(cachedAt)}` : ''}
              </span>
            ) : null}
          </div>

          {pendingQueue.length > 0 ? (
            <div className="flex items-center gap-2">
              <Badge variant="warning" className="num">
                <CloudOff aria-hidden="true" className="size-3" />
                {pendingQueue.length} queued
              </Badge>
              <Button
                variant="outline"
                size="sm"
                loading={syncing}
                disabled={!effectiveOnline}
                onClick={() => void syncQueue()}
              >
                <UploadCloud aria-hidden="true" className="size-3.5" />
                Sync
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      {/* Door scan feed */}
      <div className="grid gap-3 self-start rounded-[var(--radius-card)] border border-[var(--border-bright)] bg-[var(--bg-elevated)] p-4 sm:p-5">
        <div className="flex items-center justify-between border-b border-[var(--line)] pb-3">
          <div>
            <h3 className="font-poster text-xl text-[var(--fg)]">DOOR LOG</h3>
            <p className="text-xs text-[var(--fg-muted)]">HMAC-verified scan history</p>
          </div>
          {feed.length > 0 ? (
            <button
              type="button"
              onClick={() => setFeed([])}
              className="inline-flex min-h-[36px] items-center gap-1 font-mono text-xs text-[var(--fg-muted)] hover:text-[var(--fg)]"
            >
              <RefreshCw aria-hidden="true" className="size-3" />
              Clear
            </button>
          ) : null}
        </div>

        {feed.length === 0 ? (
          <div className="rounded-[4px] border border-dashed border-[var(--border-bright)] px-4 py-10 text-center text-xs text-[var(--fg-muted)]">
            No scans yet. Scan a QR pass or paste an AH1 token above.
          </div>
        ) : (
          <div className="grid max-h-[420px] gap-2 overflow-y-auto">
            {feed.map((item) => {
              const isDup = item.code === 'already_checked_in'
              return (
                <div
                  key={item.id}
                  className={cn(
                    'flex items-start gap-3 rounded-[4px] border p-3',
                    item.valid
                      ? 'border-[#28E070]/50 bg-[#28E070]/10'
                      : isDup
                        ? 'border-[var(--acid)]/50 bg-[var(--acid)]/10'
                        : 'border-[#FF3355]/50 bg-[#FF3355]/10'
                  )}
                >
                  {item.valid ? (
                    <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#28E070]" />
                  ) : isDup ? (
                    <AlertTriangle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[var(--acid)]" />
                  ) : (
                    <XCircle aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-[#FF3355]" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-bold text-[var(--fg)]">
                        {item.attendeeName || 'Unknown pass'}
                      </span>
                      <span className="num shrink-0 text-[11px] text-[var(--fg-muted)]">
                        {item.timestamp}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[var(--fg-muted)]">{item.message}</p>
                    <p className="num mt-1 truncate text-[11px] text-[var(--fg-subtle)]">
                      {item.tierName ? `${item.tierName} · ` : ''}
                      {item.qrToken.slice(0, 22)}…
                    </p>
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
