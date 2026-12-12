export default function Loading() {
  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8" aria-busy="true">
      <div className="h-72 w-full rounded-[var(--radius-lg)] bg-[var(--bg-elevated)]" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <div className="h-56 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)]" />
        <div className="h-56 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)]" />
        <div className="h-56 rounded-[var(--radius-lg)] bg-[var(--bg-elevated)]" />
      </div>
    </main>
  )
}
