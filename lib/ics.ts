/**
 * RFC 5545 (.ics) iCalendar generator for Afterhours Mumbai events.
 */

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
}

function toUtcIcsStamp(date: string | Date): string {
  const d = date instanceof Date ? date : new Date(date)
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${d.getUTCFullYear()}` +
    `${pad(d.getUTCMonth() + 1)}` +
    `${pad(d.getUTCDate())}T` +
    `${pad(d.getUTCHours())}` +
    `${pad(d.getUTCMinutes())}` +
    `${pad(d.getUTCSeconds())}Z`
  )
}

/** Fold long content lines at 75 octets per RFC 5545 Section 3.1. */
function foldIcsLine(line: string): string {
  const maxBytes = 75
  if (Buffer.byteLength(line, 'utf8') <= maxBytes) return line
  const parts: string[] = []
  let current = ''
  for (const char of line) {
    const limit = parts.length === 0 ? maxBytes : maxBytes - 1
    if (Buffer.byteLength(current + char, 'utf8') > limit) {
      parts.push(current)
      current = char
    } else {
      current += char
    }
  }
  if (current) parts.push(current)
  return parts.join('\r\n ')
}

export interface EventIcsInput {
  id: string
  title: string
  description: string
  startsAt: string | Date
  endsAt?: string | Date | null
  venueName: string
  area: string
  city: string
  unlockedAddress?: string | null
  url?: string
}

export function generateEventIcs(event: EventIcsInput): string {
  const startDate = event.startsAt instanceof Date ? event.startsAt : new Date(event.startsAt)
  const endDate = event.endsAt
    ? event.endsAt instanceof Date
      ? event.endsAt
      : new Date(event.endsAt)
    : new Date(startDate.getTime() + 4 * 3600 * 1000)

  const location = event.unlockedAddress
    ? `${event.venueName}, ${event.unlockedAddress}`
    : `${event.venueName}, ${event.area}, ${event.city}`

  const descriptionParts = [event.description.trim()]
  if (event.url) {
    descriptionParts.push(`Tickets & Details: ${event.url}`)
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Afterhours Mumbai//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${escapeIcsText(event.id)}@afterhours.in`,
    `DTSTAMP:${toUtcIcsStamp(new Date())}`,
    `DTSTART:${toUtcIcsStamp(startDate)}`,
    `DTEND:${toUtcIcsStamp(endDate)}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `DESCRIPTION:${escapeIcsText(descriptionParts.join('\n\n'))}`,
    `LOCATION:${escapeIcsText(location)}`,
    ...(event.url ? [`URL:${event.url}`] : []),
    'STATUS:CONFIRMED',
    'END:VEVENT',
    'END:VCALENDAR',
  ]

  return lines.map(foldIcsLine).join('\r\n') + '\r\n'
}
