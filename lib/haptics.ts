/**
 * Feature-detected mobile haptic feedback.
 * Never throws on unsupported browsers (iOS Safari, desktop) and respects prefers-reduced-motion.
 */
export type HapticKind = 'tap' | 'success' | 'tear' | 'error' | 'swipe'

const PATTERNS: Record<HapticKind, number | number[]> = {
  tap: 10,
  swipe: 14,
  success: [16, 40, 26],
  tear: [18, 28, 12, 28, 36],
  error: [42, 32, 42],
}

export function triggerHaptic(kind: HapticKind = 'tap'): void {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return
  if (typeof navigator.vibrate !== 'function') return
  try {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    navigator.vibrate(PATTERNS[kind])
  } catch {
    // Ignore vibration errors in restricted iframes or browsers
  }
}
