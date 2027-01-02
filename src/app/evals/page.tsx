import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  BarChart3,
  CheckCircle2,
  Clock,
  ExternalLink,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import rawReport from "@/lib/evals/latest-report.json";
import { EvalReportSchema } from "@/lib/evals/types";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";

const report = EvalReportSchema.parse(rawReport);

function formatPct(value: number): string {
  return `${Math.round(value * 100)}%`;
}

function formatSec(ms: number | null): string {
  if (ms === null) return "N/A";
  return `${(ms / 1000).toFixed(1)}s`;
}

export default function EvalsPage() {
  const { summary, results } = report;
  const isLive = report.kind === "live";
  const [reproProviderRaw, reproModelRaw] = report.modelId.includes("/")
    ? report.modelId.split("/", 2)
    : ["google", report.modelId];
  const reproProvider = reproProviderRaw || "google";
  const reproModel = reproModelRaw || report.modelId;
  const reproEnvVar =
    reproProvider === "anthropic"
      ? "ANTHROPIC_API_KEY"
      : reproProvider === "openai"
        ? "OPENAI_API_KEY"
        : "GOOGLE_GENERATIVE_AI_API_KEY";

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-5 px-4 py-6 sm:px-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" size="xs">
              <Link href="/">
                <ArrowLeft className="size-3.5" />
                Workspace
              </Link>
            </Button>
            <Badge
              variant="outline"
              className={`font-mono text-xs ${
                isLive
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                  : "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
              }`}
            >
              {isLive ? "Live Benchmark Run" : "Baseline Sample Report"}
            </Badge>
            <Badge variant="secondary" className="font-mono text-xs">
              {report.modelId}
            </Badge>
          </div>
          <h1 className="flex items-center gap-2 text-lg font-semibold tracking-tight">
            <BarChart3 className="size-5 text-sky-500" />
            <span>Repo X-Ray Eval Benchmarks</span>
          </h1>
          <p className="text-xs text-muted-foreground">
            Automated evaluation across {summary.totalRepos} public repositories
            measuring Zero Hallucinated Path compliance, file-backed grounding,
            budget guardrails, and latency.
          </p>
        </div>

        <div className="font-mono text-xs text-muted-foreground">
          Generated: {report.generatedAt.slice(0, 19).replace("T", " ")} UTC
        </div>
      </div>

      {/* Honest Provenance Notice when Sample */}
      {!isLive && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs">
          <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-500" />
          <div className="space-y-1">
            <div className="font-medium text-amber-800 dark:text-amber-300">
              Showing baseline sample report (not a live CI run)
            </div>
            <p className="text-amber-900/80 dark:text-amber-200/80">
              {report.notes ??
                "Run `pnpm eval` locally with your own API key to replace src/lib/evals/latest-report.json with verified live metrics."}
            </p>
          </div>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardDescription className="text-xs">
              Zero Hallucinated Path Rate
            </CardDescription>
            <CardTitle className="flex items-center gap-2 font-mono text-2xl">
              <ShieldCheck className="size-5 text-emerald-500" />
              <span>{formatPct(summary.zeroHallucinatedPathRate)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-xs text-muted-foreground">
            Hard gate: 100% of cited paths exist in pinned SHA tree ·{" "}
            {summary.totalVerifierRejections} self-repaired catches
          </CardContent>
        </Card>

        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardDescription className="text-xs">
              Budget &amp; Phase Compliance
            </CardDescription>
            <CardTitle className="flex items-center gap-2 font-mono text-2xl">
              <CheckCircle2 className="size-5 text-sky-500" />
              <span>{formatPct(summary.budgetComplianceRate)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 text-xs text-muted-foreground">
            {summary.passedExpectedPhaseCount}/{summary.totalRepos} matched
            expected terminal state · avg {summary.avgFilesRead} files read
          </CardContent>
        </Card>

        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardDescription className="text-xs">
              File-Backed Grounding
            </CardDescription>
            <CardTitle className="font-mono text-2xl">
              {formatPct(summary.avgFileBackedGroundingRate)}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-1.5 px-4 text-xs text-muted-foreground">
            <Progress
              value={Math.round(summary.avgFileBackedGroundingRate * 100)}
              className="h-1.5"
            />
            <span>Findings backed by readFile / workflow evidence</span>
          </CardContent>
        </Card>

        <Card className="gap-2 py-4">
          <CardHeader className="px-4">
            <CardDescription className="text-xs">
              Avg Latency &amp; Total Cost
            </CardDescription>
            <CardTitle className="flex items-center gap-2 font-mono text-2xl">
              <Clock className="size-5 text-indigo-400" />
              <span>{formatSec(summary.avgDurationMs)}</span>
            </CardTitle>
          </CardHeader>
          <CardContent className="px-4 font-mono text-xs text-muted-foreground">
            TTFC {formatSec(summary.avgTimeToFirstCardMs)} ·{" "}
            {(
              summary.totalInputTokens + summary.totalOutputTokens
            ).toLocaleString()}{" "}
            tok ·{" "}
            {summary.totalEstimatedCostUsd === null
              ? "cost N/A"
              : `~$${summary.totalEstimatedCostUsd.toFixed(4)}`}
          </CardContent>
        </Card>
      </section>

      {/* Per-Repo Results */}
      <Card className="gap-0 overflow-hidden py-0">
        <CardHeader className="border-b border-border px-4 py-3">
          <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Benchmark Breakdown ({results.length} Repositories)
          </CardTitle>
        </CardHeader>
        <div className="divide-y divide-border">
          {results.map((item) => {
            const phaseMatched = item.actualPhase === item.expectedPhase;
            return (
              <details key={item.id} className="group px-4 py-3 text-xs">
                <summary className="grid cursor-pointer list-none grid-cols-1 items-center gap-2 md:grid-cols-12">
                  <div className="min-w-0 md:col-span-4">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <a
                        href={item.repoUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-mono font-semibold text-foreground hover:text-sky-500"
                      >
                        <span>{item.label}</span>
                        <ExternalLink className="size-3" />
                      </a>
                      <Badge variant="secondary" className="text-[11px]">
                        {item.category}
                      </Badge>
                    </div>
                    <div className="font-mono text-[11px] text-muted-foreground">
                      SHA {item.commitSha.slice(0, 7)} · preset:{" "}
                      {item.budgetPreset}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5 md:col-span-3">
                    <Badge
                      variant="outline"
                      className={`font-mono text-[11px] ${
                        item.actualPhase === "completed"
                          ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                          : item.actualPhase === "budget_exhausted"
                            ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                            : "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300"
                      }`}
                    >
                      {item.actualPhase}
                    </Badge>
                    {!phaseMatched && (
                      <span className="font-mono text-[11px] text-rose-500">
                        expected {item.expectedPhase}
                      </span>
                    )}
                    {item.verifierRejections > 0 && (
                      <Badge
                        variant="outline"
                        className="border-amber-500/40 font-mono text-[11px] text-amber-600 dark:text-amber-300"
                      >
                        {item.verifierRejections} verifier catch
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-2 font-mono text-xs md:col-span-5 md:text-right">
                    <div>
                      <div className="text-foreground">
                        {item.validCitations}/{item.totalCitations} paths
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {formatPct(item.zeroHallucinatedPathRate)} valid
                      </div>
                    </div>
                    <div>
                      <div className="text-foreground">
                        {item.filesRead}/{item.maxFiles} files
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.cardsSubmitted}/4 cards
                      </div>
                    </div>
                    <div>
                      <div className="text-foreground">
                        {formatSec(item.durationMs)}
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        {item.estimatedCostUsd === null
                          ? "cost N/A"
                          : `~$${item.estimatedCostUsd.toFixed(4)}`}
                      </div>
                    </div>
                  </div>
                </summary>

                <div className="mt-3 space-y-2 rounded-lg border border-border bg-muted/30 p-3">
                  <div className="flex flex-wrap gap-x-6 gap-y-1 font-mono text-[11px] text-muted-foreground">
                    <span>
                      TTFC: {formatSec(item.timeToFirstCardMs)}
                    </span>
                    <span>
                      Steps: {item.stepsUsed}/{item.maxSteps}
                    </span>
                    <span>
                      Grounding: {item.fileBackedFindings}/{item.totalFindings}{" "}
                      ({formatPct(item.fileBackedGroundingRate)})
                    </span>
                    <span>
                      Tokens: {item.inputTokens.toLocaleString()} in /{" "}
                      {item.outputTokens.toLocaleString()} out
                    </span>
                  </div>
                  {item.errorMessage && (
                    <p className="break-words font-mono text-xs text-rose-500">
                      Error: {item.errorMessage}
                    </p>
                  )}
                  {item.keyGaps.length > 0 ? (
                    <div className="space-y-1">
                      <div className="font-mono text-[11px] font-medium text-amber-600 dark:text-amber-400">
                        Reported Gaps
                      </div>
                      {item.keyGaps.map((g, idx) => (
                        <p
                          key={idx}
                          className="break-words text-xs text-muted-foreground"
                        >
                          • {g}
                        </p>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground">
                      No gaps reported.
                    </p>
                  )}
                </div>
              </details>
            );
          })}
        </div>
      </Card>

      {/* Reproducibility Box */}
      <Card className="gap-2 py-4">
        <CardHeader className="px-4">
          <CardTitle className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Terminal className="size-3.5" />
            <span>Reproduce Locally</span>
          </CardTitle>
          <CardDescription className="text-xs">
            The eval runner executes the exact production Scan + Bounded Inspect
            Loop + Mechanical Path Verifier pipeline and updates{" "}
            <code className="font-mono">src/lib/evals/latest-report.json</code>.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-2 px-4 font-mono text-xs">
          <pre className="overflow-x-auto rounded-lg border border-border bg-muted/40 p-3 text-foreground">
{`# Run a single benchmark repo (fast & low quota)
${reproEnvVar}=... pnpm eval --provider ${reproProvider} --model ${reproModel} --only abe-dev

# Run the full ${summary.totalRepos}-repo benchmark suite (omit --model to auto-select via models.dev)
${reproEnvVar}=... pnpm eval --provider ${reproProvider} --model ${reproModel}`}
          </pre>
        </CardContent>
      </Card>
    </div>
  );
}
