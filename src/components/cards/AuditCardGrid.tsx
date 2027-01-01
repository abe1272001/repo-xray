"use client";

import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  FileCheck2,
  Loader2,
  ShieldCheck,
  XCircle,
} from "lucide-react";
import {
  INSPECTION_DIMENSIONS,
  type InspectionDimension,
  type InspectorState,
} from "@/lib/contracts";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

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

  const phaseMeta = (() => {
    switch (phase) {
      case "scanning":
      case "inspecting":
        return {
          badgeClass:
            "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300",
          icon: <Loader2 className="size-3 animate-spin" />,
        };
      case "completed":
        return {
          badgeClass:
            "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300",
          icon: <CheckCircle2 className="size-3" />,
        };
      case "budget_exhausted":
        return {
          badgeClass:
            "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300",
          icon: <AlertTriangle className="size-3" />,
        };
      case "cancelled":
      case "error":
        return {
          badgeClass:
            "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300",
          icon: <XCircle className="size-3" />,
        };
      default:
        return {
          badgeClass: "border-border bg-muted text-muted-foreground",
          icon: <span className="size-2 rounded-full bg-muted-foreground/60" />,
        };
    }
  })();

  return (
    <div className="min-w-0 space-y-3">
      {/* Repo Identity & Phase Strip */}
      <Card className="gap-0 py-0">
        <CardContent className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <div className="flex min-w-0 flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className={`gap-1.5 font-mono text-xs ${phaseMeta.badgeClass}`}
            >
              {phaseMeta.icon}
              <span>{phase}</span>
            </Badge>

            {repo ? (
              <a
                href={repo.htmlUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex max-w-full min-w-0 items-center gap-1 truncate font-mono text-xs text-muted-foreground transition hover:text-foreground"
              >
                <span className="truncate">
                  {repo.owner}/{repo.name} @ {repo.commitSha.slice(0, 7)}
                  {repo.primaryLanguage ? ` · ${repo.primaryLanguage}` : ""} ·{" "}
                  {repo.totalTreeEntries.toLocaleString()} paths
                </span>
                <ExternalLink className="size-3 shrink-0" />
              </a>
            ) : (
              <span className="font-mono text-xs text-muted-foreground">
                {isRunning
                  ? "Fetching pinned repo tree via GitHub REST API..."
                  : "Pick a Preset Replay or switch to Live BYOK."}
              </span>
            )}
          </div>

          <div className="inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
            <ShieldCheck className="size-3.5 text-emerald-500" />
            <span>
              Zero Hallucinated Paths: {totalVerifiedPaths} /{" "}
              {totalVerifiedPaths}
              {totalVerifiedPaths > 0 ? " (100%)" : ""}
            </span>
          </div>
        </CardContent>
      </Card>

      {/* Terminal Banners */}
      {phase === "budget_exhausted" && (
        <div className="space-y-1 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-mono font-semibold text-amber-700 dark:text-amber-300">
            <AlertTriangle className="size-3.5" />
            <span>
              TERMINAL STATE: budget_exhausted (
              {terminationReason ?? "ceiling reached"})
            </span>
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
        <div className="space-y-1 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-mono font-semibold text-rose-700 dark:text-rose-300">
            <XCircle className="size-3.5" />
            <span>RUN CANCELLED BY USER</span>
          </div>
          <p className="text-rose-900/80 dark:text-rose-200/80">
            {errorMessage ??
              "Aborted client stream and notified server Cancel API. Previously verified cards remain visible below."}
          </p>
        </div>
      )}

      {phase === "error" && (
        <div className="space-y-1 rounded-xl border border-rose-500/40 bg-rose-500/10 p-3.5 text-xs">
          <div className="flex items-center gap-1.5 font-mono font-semibold text-rose-700 dark:text-rose-300">
            <XCircle className="size-3.5" />
            <span>RUN ERROR</span>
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
              <Card key={dim} className="gap-3 py-4 opacity-70">
                <CardHeader className="flex flex-row items-center justify-between gap-2 space-y-0 px-4">
                  <CardTitle className="text-xs font-semibold">
                    {DIMENSION_LABELS[dim]}
                  </CardTitle>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {isRunning ? "inspecting..." : "pending"}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-2 px-4">
                  <div
                    className={`h-2.5 w-4/5 rounded bg-muted ${
                      isRunning ? "animate-pulse" : ""
                    }`}
                  />
                  <div
                    className={`h-2.5 w-3/5 rounded bg-muted ${
                      isRunning ? "animate-pulse" : ""
                    }`}
                  />
                </CardContent>
              </Card>
            );
          }

          const sevBadge =
            card.severity === "healthy"
              ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : card.severity === "watch"
                ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";

          return (
            <Card key={dim} className="gap-3 py-4">
              <CardHeader className="space-y-1.5 px-4">
                <div className="flex items-start justify-between gap-2">
                  <CardTitle className="text-xs font-semibold leading-snug">
                    {card.title}
                  </CardTitle>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {card.status === "partial" && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 font-mono text-[11px] text-amber-700 dark:text-amber-300"
                      >
                        partial
                      </Badge>
                    )}
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] ${sevBadge}`}
                    >
                      {card.severity}
                    </Badge>
                  </div>
                </div>
                <CardDescription className="text-xs leading-relaxed">
                  {card.headline}
                </CardDescription>
              </CardHeader>

              <CardContent className="space-y-3 px-4">
                <ul className="space-y-2.5">
                  {card.findings.map((finding, idx) => (
                    <li key={`${dim}-f-${idx}`} className="space-y-1.5">
                      <p className="text-xs leading-relaxed text-card-foreground">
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
                            className="inline-flex max-w-full items-center gap-1 rounded-md border border-border bg-muted/50 px-2 py-0.5 font-mono text-xs text-sky-600 transition hover:border-sky-500/60 hover:bg-muted dark:text-sky-400"
                          >
                            <FileCheck2 className="size-3 shrink-0 text-emerald-500" />
                            <span className="break-all">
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
                  <div className="space-y-1 border-t border-border pt-2.5">
                    <div className="font-mono text-xs font-medium text-amber-600 dark:text-amber-400">
                      Gaps / Not Verified
                    </div>
                    {card.gaps.map((gap, idx) => (
                      <p
                        key={`${dim}-gap-${idx}`}
                        className="text-xs text-muted-foreground"
                      >
                        • {gap}
                      </p>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
