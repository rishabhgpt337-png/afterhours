import Link from 'next/link'
import type { ReactNode } from 'react'

export function InfoPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto w-full max-w-2xl px-6 py-12 text-[var(--fg)] sm:py-20">
      <Link href="/auth" className="inline-flex min-h-11 items-center text-sm font-bold text-[#ff62b5]">← Back to dwn2night</Link>
      <h1 className="mt-5 mb-10 text-4xl font-bold tracking-[-.05em] sm:text-5xl">{title}</h1>
      <div className="space-y-8 leading-7 text-[#ceccd1] [&_a]:text-[#ff75bf] [&_a]:underline [&_a]:underline-offset-4 [&_h2]:mb-2 [&_h2]:text-xl [&_h2]:font-bold [&_h2]:text-white [&_p+p]:mt-3 [&_section]:scroll-mt-24">
        {children}
      </div>
      <nav aria-label="Help and policies" className="mt-12 flex flex-wrap gap-x-7 border-t border-white/20 pt-5 text-sm font-semibold [&_a]:py-3">
        <Link href="/support">Support</Link>
        <Link href="/safety">Safety</Link>
        <Link href="/privacy">Privacy</Link>
        <Link href="/terms">Event terms</Link>
      </nav>
    </main>
  )
}
