'use client'

import { useState, type ComponentProps } from 'react'
import { cn } from '@/lib/utils'

export type AvatarSize = 'sm' | 'md' | 'lg' | 'xl'

export interface AvatarProps extends Omit<ComponentProps<'div'>, 'children'> {
  src?: string | null
  name?: string | null
  alt?: string
  size?: AvatarSize
}

const sizeClasses: Record<AvatarSize, string> = {
  sm: 'size-8 text-xs',
  md: 'size-10 text-sm',
  lg: 'size-14 text-base',
  xl: 'size-20 text-xl',
}

function getInitials(name?: string | null): string {
  if (!name) return 'AH'
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return 'AH'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
}

function getHueFromName(name?: string | null): number {
  const input = name || 'dwn2night'
  let hash = 0
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) % 360
  }
  return hash
}

export function Avatar({
  src,
  name,
  alt,
  size = 'md',
  className,
  ...props
}: AvatarProps) {
  const [failed, setFailed] = useState(false)
  const initials = getInitials(name)
  const hue = getHueFromName(name)
  const showImage = Boolean(src) && !failed

  return (
    <div
      data-slot="avatar"
      className={cn(
        'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-[var(--radius-full)] border border-[var(--border-bright)] font-display font-medium select-none',
        sizeClasses[size],
        className
      )}
      style={
        showImage
          ? undefined
          : {
              backgroundColor: `oklch(0.20 0.04 ${hue})`,
              color: `oklch(0.88 0.06 ${hue})`,
            }
      }
      {...props}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={img=>{if(img?.complete && !img.naturalWidth)setFailed(true)}}
          src={src!}
          alt={alt ?? name ?? 'User avatar'}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : (
        <span aria-hidden={Boolean(alt)}>{initials}</span>
      )}
    </div>
  )
}
