import { BUDGET_PRESETS, INSPECTION_DIMENSIONS } from "@/lib/contracts";

export default function HomePage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-6 py-12">
      <header className="space-y-2 border-b border-zinc-200 pb-6 dark:border-zinc-800">
        <div className="inline-flex items-center gap-2 rounded-full border border-zinc-300 px-3 py-1 font-mono text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400">
          AG-UI 1.0 · Headless CopilotKit v2 · Single-POST
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Repo X-Ray</h1>
        <p className="max-w-2xl text-sm text-zinc-600 dark:text-zinc-400">
          Public GitHub repository health &amp; onboarding agent with real-time
          X-Ray execution trace, configurable file-read budgets, and mechanical
          Zero Hallucinated Path verification.
        </p>
      </header>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Audit Dimensions ({INSPECTION_DIMENSIONS.length})
          </h2>
          <ul className="space-y-1.5 font-mono text-xs">
            {INSPECTION_DIMENSIONS.map((dim) => (
              <li key={dim}>{dim}</li>
            ))}
          </ul>
        </div>

        <div className="rounded-xl border border-zinc-200 p-4 dark:border-zinc-800">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-zinc-500">
            Budget Presets
          </h2>
          <ul className="space-y-1.5 font-mono text-xs">
            {Object.values(BUDGET_PRESETS).map((preset) => (
              <li key={preset.id}>
                {preset.label} · max {preset.maxSteps} steps ·{" "}
                {Math.round(preset.maxCharsTotal / 1000)}k chars
              </li>
            ))}
          </ul>
        </div>
      </section>
    </main>
  );
}
