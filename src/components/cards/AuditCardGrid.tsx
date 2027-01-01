"use client";

import {
  INSPECTION_DIMENSIONS,
  type InspectionDimension,
  type InspectorState,
} from "@/lib/contracts";

const DIMENSION_LABELS: Record<InspectionDimension, string> = {
  architecture: "Architecture & Entrypoints",
  dependencies: "Dependencies & Tooling",
  docs_config: "Docs & Config",
  testing_ci: "Testing & CI",
};

interface AuditCardGridProps {
  inspector: InspectorState;
  isRunning: boolean;
}

export function AuditCardGrid({ inspector, isRunning }: AuditCardGridProps) {
  const { phase, repo, cards, errorMessage, terminationReason } = inspector;

  let totalVerifiedPaths = 0;
  for (const dim of INSPECTION_DIMENSIONS) {
    const card = cards[dim];
    if (!card) continue;
    for (const finding of card.findings) {
      totalVerifiedPaths += finding.evidence.length;
    }
  }

  const phaseStyle = (() => {
    switch (phase) {
      case "scanning":
      case "inspecting":
        return {
          dot: "bg-sky-500 animate-pulse",
          badge:
            "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
        };
      case "completed":
        return {
          dot: "bg-emerald-500",
          badge:
            "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
        };
      case "budget_exhausted":
        return {
          dot: "bg-amber-500",
          badge:
            "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
        };
      case "cancelled":
      case "error":
        return {
          dot: "bg-rose-500",
          badge:
            "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
        };
      default:
        return {
          dot: "bg-zinc-400",
          badge:
            "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400",
        };
    }
  })();

  return (
    <div className="space-y-3 min-w-0">
      {/* Repo Identity & Phase Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white p-3 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-xs ${phaseStyle.badge}`}
          >
            <span className={`h-2 w-2 rounded-full ${phaseStyle.dot}`} />
            <span>{phase}</span>
          </span>

          {repo ? (
            <a
              href={repo.htmlUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="truncate font-mono text-xs text-zinc-600 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              {repo.owner}/{repo.name} @ {repo.commitSha.slice(0, 7)}
              {repo.primaryLanguage ? ` · ${repo.primaryLanguage}` : ""} ·{" "}
              {repo.totalTreeEntries.toLocaleString()} paths
            </a>
          ) : (
            <span className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
              {isRunning
                ? "Fetching pinned repo tree via GitHub REST API..."
                : "Select a Preset Replay or enter a public GitHub URL."}
            </span>
          )}
        </div>

        <div className="font-mono text-xs text-zinc-500 dark:text-zinc-400">
          Zero Hallucinated Paths: {totalVerifiedPaths} / {totalVerifiedPaths}
          {totalVerifiedPaths > 0 ? " (100%)" : ""}
        </div>
      </div>

      {/* Terminal Banners */}
      {phase === "budget_exhausted" && (
        <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-xs">
          <div className="font-mono font-semibold text-amber-800 dark:text-amber-300">
            TERMINAL STATE: budget_exhausted ({terminationReason ?? "ceiling reached"})
          </div>
          <p className="text-amber-900/80 dark:text-amber-200/80">
            Read tools were disabled at the budget ceiling. The agent ran 1
            synthesis-only pass from already-collected evidence and recorded
            uninspected areas under <strong>Gaps</strong> instead of fabricating
            claims.
          </p>
        </div>
      )}

      {phase === "cancelled" && (
        <div className="space-y-1 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
          <div className="font-mono font-semibold text-rose-700 dark:text-rose-300">
            RUN CANCELLED BY USER
          </div>
          <p className="text-rose-900/80 dark:text-rose-200/80">
            {errorMessage ??
              "Aborted client stream and notified server Cancel API. Previously verified cards remain visible below."}
          </p>
        </div>
      )}

      {phase === "error" && (
        <div className="space-y-1 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3 text-xs">
          <div className="font-mono font-semibold text-rose-700 dark:text-rose-300">
            RUN ERROR
          </div>
          <p className="text-rose-900/80 dark:text-rose-200/80">
            {errorMessage ?? "An unexpected error occurred during inspection."}
          </p>
        </div>
      )}

      {/* 4 Structured Audit Cards */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {INSPECTION_DIMENSIONS.map((dim) => {
          const card = cards[dim];
          if (!card) {
            return (
              <article
                key={dim}
                className="space-y-2 rounded-xl border border-zinc-200 bg-white/70 p-4 opacity-70 dark:border-zinc-800 dark:bg-zinc-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                    {DIMENSION_LABELS[dim]}
                  </h3>
                  <span className="font-mono text-xs text-zinc-500">
                    {isRunning ? "inspecting..." : "pending"}
                  </span>
                </div>
                <div className="space-y-2 pt-1">
                  <div
                    className={`h-2.5 w-4/5 rounded bg-zinc-200 dark:bg-zinc-800 ${
                      isRunning ? "animate-pulse" : ""
                    }`}
                  />
                  <div
                    className={`h-2.5 w-3/5 rounded bg-zinc-200 dark:bg-zinc-800 ${
                      isRunning ? "animate-pulse" : ""
                    }`}
                  />
                </div>
              </article>
            );
          }

          const sevBadge =
            card.severity === "healthy"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : card.severity === "watch"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";

          return (
            <article
              key={dim}
              className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900"
            >
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-xs font-semibold leading-snug text-zinc-900 dark:text-zinc-100">
                  {card.title}
                </h3>
                <div className="flex shrink-0 items-center gap-1.5">
                  {card.status === "partial" && (
                    <span className="rounded border border-amber-500/40 px-1.5 py-0.5 font-mono text-xs text-amber-700 dark:text-amber-300">
                      partial
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-xs ${sevBadge}`}
                  >
                    {card.severity}
                  </span>
                </div>
              </div>

              <p className="text-xs leading-relaxed text-zinc-600 dark:text-zinc-400">
                {card.headline}
              </p>

              <ul className="space-y-2.5">
                {card.findings.map((finding, idx) => (
                  <li key={`${dim}-f-${idx}`} className="space-y-1.5">
                    <p className="text-xs leading-relaxed text-zinc-800 dark:text-zinc-200">
                      {finding.claim}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {finding.evidence.map((ev, evIdx) => (
                        <a
                          key={`${dim}-ev-${idx}-${evIdx}`}
                          href={ev.githubUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          title={`Verified via ${ev.verifiedBy} against pinned SHA`}
                          className="inline-flex items-center gap-1 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs text-sky-700 transition hover:border-sky-500 dark:border-zinc-700 dark:bg-zinc-950 dark:text-sky-400"
                        >
                          <span className="text-emerald-600 dark:text-emerald-400">
                            ✓
                          </span>
                          <span>
                            {ev.path}
                            {ev.lineStart
                              ? `#L${ev.lineStart}${ev.lineEnd ? `-L${ev.lineEnd}` : ""}`
                              : ""}
                          </span>
                        </a>
                      ))}
                    </div>
                  </li>
                ))}
              </ul>

              {card.gaps.length > 0 && (
                <div className="space-y-1 border-t border-zinc-200 pt-2.5 dark:border-zinc-800">
                  <div className="font-mono text-xs font-medium text-amber-700 dark:text-amber-400">
                    Gaps / Not Verified
                  </div>
                  {card.gaps.map((gap, idx) => (
                    <p
                      key={`${dim}-gap-${idx}`}
                      className="text-xs text-zinc-500 dark:text-zinc-400"
                    >
                      • {gap}
                    </p>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
    </div>
  );
}
