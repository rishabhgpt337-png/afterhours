const SOURCE_TAGS = ['reels', 'discovery', 'instagram', 'external'] as const
export type AttributionSource = (typeof SOURCE_TAGS)[number] | 'unknown'
export function normalizeSource(value: unknown): AttributionSource {
  return typeof value === 'string' && SOURCE_TAGS.includes(value as (typeof SOURCE_TAGS)[number])
    ? (value as AttributionSource) : 'unknown'
}
