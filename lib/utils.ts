import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

/** Merge Tailwind CSS class names safely. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs))
}

/** Convert any string into a clean URL-safe slug. */
export function slugify(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/** Derive the canonical origin from an incoming HTTP request. */
export function requestOrigin(req: Request): string {
  const reqUrl = new URL(req.url)
  const host = (req.headers.get('x-forwarded-host') || req.headers.get('host') || reqUrl.host)
    .split(',')[0]
    .trim()
  const localHost = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)
  const proto = (req.headers.get('x-forwarded-proto') || (localHost ? 'http' : 'https'))
    .split(',')[0]
    .trim()
  return `${proto}://${host}`
}

/** Compute the set of allowed request origins for CSRF protection. */
export function allowedOrigins(req: Request): Set<string> {
  const origins = new Set<string>([requestOrigin(req)])
  for (const raw of [
    process.env.APP_URL,
    process.env.NEXT_PUBLIC_APP_URL,
    process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : '',
  ]) {
    if (!raw) continue
    try {
      origins.add(new URL(raw.trim()).origin)
    } catch {
      // Ignore malformed env origin strings
    }
  }
  return origins
}

/** Verify that a mutating request comes from an allowed same-site origin. */
export function originCheck(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  try {
    return allowedOrigins(req).has(new URL(origin).origin)
  } catch {
    return false
  }
}

/** Accept only http(s), root-relative, and optional inline raster image URLs. */
export function safeImageUrl(value: string, allowInlineData = false): boolean {
  const v = value.trim()
  if (v.startsWith('/') && !v.startsWith('//')) return true
  try {
    const url = new URL(v)
    if (url.protocol === 'http:' || url.protocol === 'https:') return Boolean(url.hostname)
  } catch {
    return false
  }
  return allowInlineData && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/i.test(v)
}
