'use client'

import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import styles from './auth.module.css'

export function LaunchBackdrop() {
  const video = useRef<HTMLVideoElement>(null)
  const [intro, setIntro] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const paused = useRef(false)

  useLayoutEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    try {
      if (sessionStorage.getItem('d2n-intro')) return
      sessionStorage.setItem('d2n-intro', '1')
    } catch { return }
    setIntro(true)
  }, [])

  useEffect(() => {
    if (!intro) return
    const timer = window.setTimeout(() => setIntro(false), 1000)
    return () => window.clearTimeout(timer)
  }, [intro])

  useEffect(() => {
    const clip = video.current
    if (!clip) return
    const motion = matchMedia('(prefers-reduced-motion: reduce)')
    const connection = (navigator as Navigator & {
      connection?: EventTarget & { saveData?: boolean; effectiveType?: string }
    }).connection
    const sync = () => {
      if (paused.current || document.hidden || motion.matches || connection?.saveData ||
        ['slow-2g', '2g'].includes(connection?.effectiveType ?? '')) {
        clip.pause()
        return
      }
      if (!clip.src) clip.src = '/launch.mp4'
      clip.muted = true
      void clip.play().catch(() => setPlaying(false))
    }
    sync()
    document.addEventListener('visibilitychange', sync)
    motion.addEventListener('change', sync)
    connection?.addEventListener('change', sync)
    return () => {
      document.removeEventListener('visibilitychange', sync)
      motion.removeEventListener('change', sync)
      connection?.removeEventListener('change', sync)
      clip.pause()
    }
  }, [])

  function toggle() {
    const clip = video.current
    if (!clip) return
    paused.current = !clip.paused
    if (paused.current) clip.pause()
    else {
      if (!clip.src) clip.src = '/launch.mp4'
      clip.muted = true
      void clip.play().catch(() => setPlaying(false))
    }
  }

  return (
    <>
      {!unavailable && (
        <video
          ref={video}
          aria-hidden="true"
          className={styles.video}
          poster="/launch.webp"
          muted
          playsInline
          loop
          preload="none"
          disablePictureInPicture
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onError={() => setUnavailable(true)}
        />
      )}
      <div className={styles.scrim} />
      {!unavailable && (
        <button
          type="button"
          aria-label={playing ? 'Pause background video' : 'Play background video'}
          onClick={toggle}
          className={styles.motion}
        >
          {playing ? <Pause size={16} fill="currentColor" /> : <Play size={16} fill="currentColor" />}
        </button>
      )}
      {intro && <div className={styles.intro} aria-hidden="true"><span>d2n<sup>*</sup></span></div>}
    </>
  )
}
