'use client'

import { useState, type ReactNode } from 'react'
import { LoaderCircle } from 'lucide-react'

export * from './ui/index'

export function useTask() {
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')
  async function run<T>(work: () => Promise<T>) {
    setBusy(true)
    setNotice('')
    try {
      return await work()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'Try again.')
    } finally {
      setBusy(false)
    }
  }
  return { busy, notice, setNotice, run }
}

export function Status({ text }: { text: string }) {
  return text ? (
    <p className="notice" role="status">
      {text}
    </p>
  ) : null
}

export function Spinner() {
  return <LoaderCircle className="spinner" size={18} aria-hidden="true" />
}

export function Empty({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="empty">
      <h2 className="font-display text-xl font-semibold text-[var(--fg)]">{title}</h2>
      <div className="mt-4">{children}</div>
    </div>
  )
}
