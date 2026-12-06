export default function App() {
  const versions = window.notifyAPI?.versions

  return (
    <main className="flex h-full w-full flex-col items-center justify-center gap-3 bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-8 py-6 text-center shadow-[var(--shadow-float)]">
        <h1 className="text-2xl font-bold tracking-tight">Notify</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Phase 0 scaffold verified — ready for Phase 1.
        </p>
        {versions && (
          <p className="mt-3 font-mono text-xs text-[var(--text-muted)] tabular-nums">
            Electron {versions.electron} · Chromium {versions.chrome} · Node {versions.node}
          </p>
        )}
      </div>
    </main>
  )
}
