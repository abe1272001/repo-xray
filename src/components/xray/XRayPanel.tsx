"use client";

import { useState } from "react";
import type { BaseEvent } from "@ag-ui/core";
import { Activity, Clock, ShieldAlert } from "lucide-react";
import type { BudgetState } from "@/lib/contracts";
import { useLocale } from "@/lib/i18n/use-locale";
import type { TraceItem, TraceTone } from "@/lib/xray/event-reducer";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface XRayPanelProps {
  budget: BudgetState;
  traceItems: TraceItem[];
  rawEvents: BaseEvent[];
  elapsedSec: string;
}

function toneBadgeClass(tone: TraceTone): string {
  switch (tone) {
    case "warn":
      return "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300";
    case "error":
      return "border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300";
    case "success":
      return "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300";
    case "primary":
      return "border-sky-500/40 bg-sky-500/10 text-sky-600 dark:text-sky-300";
    default:
      return "border-border bg-muted text-muted-foreground";
  }
}

export function XRayPanel({
  budget,
  traceItems,
  rawEvents,
  elapsedSec,
}: XRayPanelProps) {
  const { t } = useLocale();
  const [viewMode, setViewMode] = useState<"timeline" | "raw">("timeline");

  const filesPct = Math.min(
    100,
    Math.round((budget.filesRead / Math.max(1, budget.maxFiles)) * 100)
  );
  const stepsPct = Math.min(
    100,
    Math.round((budget.stepsUsed / Math.max(1, budget.maxSteps)) * 100)
  );
  const charsPct = Math.min(
    100,
    Math.round((budget.charsRead / Math.max(1, budget.maxCharsTotal)) * 100)
  );

  const filesIndicatorClass =
    filesPct >= 100
      ? "[&_[data-slot=progress-indicator]]:bg-rose-500"
      : filesPct >= 80
        ? "[&_[data-slot=progress-indicator]]:bg-amber-500"
        : "[&_[data-slot=progress-indicator]]:bg-sky-500";

  const totalTokens = budget.inputTokens + budget.outputTokens;
  const costText =
    budget.estimatedCostUsd === null
      ? t.xrayCostNA
      : `est. $${budget.estimatedCostUsd.toFixed(4)}`;

  return (
    <div className="min-w-0 space-y-3">
      {/* Harness Budget Panel */}
      <Card className="gap-3 py-4">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 space-y-0 px-4">
          <CardTitle className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            <Activity className="size-3.5" />
            <span>{t.xrayBudgetTitle}</span>
          </CardTitle>
          <span className="font-mono text-xs tabular-nums text-foreground">
            {totalTokens.toLocaleString()} tok · {costText}
          </span>
        </CardHeader>

        <CardContent className="space-y-3 px-4 text-xs">
          <div className="space-y-1.5">
            <div className="flex justify-between font-mono">
              <span className="text-muted-foreground">
                {t.xrayFilesRead(budget.preset)}
              </span>
              <span className="tabular-nums text-foreground">
                {budget.filesRead} / {budget.maxFiles}
              </span>
            </div>
            <Progress value={filesPct} className={`h-2 ${filesIndicatorClass}`} />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-muted-foreground">{t.xraySteps}</span>
                <span className="tabular-nums text-foreground">
                  {budget.stepsUsed} / {budget.maxSteps}
                </span>
              </div>
              <Progress
                value={stepsPct}
                className="h-1.5 [&_[data-slot=progress-indicator]]:bg-indigo-500"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex justify-between font-mono">
                <span className="text-muted-foreground">{t.xrayChars}</span>
                <span className="tabular-nums text-foreground">
                  {Math.round(budget.charsRead / 1000)}k /{" "}
                  {Math.round(budget.maxCharsTotal / 1000)}k
                </span>
              </div>
              <Progress
                value={charsPct}
                className="h-1.5 [&_[data-slot=progress-indicator]]:bg-teal-500"
              />
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-border pt-2.5 font-mono">
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <ShieldAlert className="size-3.5" />
              <span>{t.xrayVerifierRejects}</span>
            </span>
            <Badge
              variant="outline"
              className={`font-mono text-xs tabular-nums ${
                budget.verifierRejections > 0
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "text-muted-foreground"
              }`}
            >
              {budget.verifierRejections > 0
                ? t.xrayCaughtAndRetried(budget.verifierRejections)
                : t.xrayZeroCaught}
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* Execution Trace Panel */}
      <Card className="gap-0 overflow-hidden py-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              {t.xrayTraceTitle}
            </h2>
            <span className="inline-flex items-center gap-1 font-mono text-xs tabular-nums text-muted-foreground">
              <Clock className="size-3" />
              {elapsedSec}
            </span>
          </div>

          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as "timeline" | "raw")}
          >
            <TabsList className="h-7">
              <TabsTrigger value="timeline" className="px-2 text-xs">
                {t.xrayTabTimeline}
              </TabsTrigger>
              <TabsTrigger value="raw" className="px-2 font-mono text-xs">
                AG-UI ({rawEvents.length})
              </TabsTrigger>
            </TabsList>
          </Tabs>
        </div>

        {viewMode === "timeline" ? (
          <div className="max-h-[560px] divide-y divide-border overflow-y-auto">
            {traceItems.length === 0 ? (
              <div className="p-4 font-mono text-xs text-muted-foreground">
                {t.xrayEmptyTimeline}
              </div>
            ) : (
              traceItems.map((item) => (
                <details
                  key={item.id}
                  open={item.tone === "warn" || item.tone === "error"}
                  className="px-4 py-2.5 text-xs"
                >
                  <summary className="flex cursor-pointer list-none items-start gap-2">
                    <span className="w-10 shrink-0 font-mono tabular-nums text-muted-foreground">
                      {item.tsOffsetSec.toFixed(1)}s
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant="outline"
                          className={`px-1.5 py-0 font-mono text-[11px] ${toneBadgeClass(item.tone)}`}
                        >
                          {item.kind}
                        </Badge>
                        <span className="break-all font-medium text-foreground">
                          {item.title}
                        </span>
                      </div>
                      {item.subtitle && (
                        <div className="break-words font-mono text-muted-foreground">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </summary>
                  {item.detail && (
                    <pre className="mt-2 ml-0 overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/40 p-2 font-mono text-xs text-foreground sm:ml-12">
                      {item.detail}
                    </pre>
                  )}
                </details>
              ))
            )}
          </div>
        ) : (
          <div className="max-h-[560px] space-y-2 overflow-y-auto bg-muted/30 p-3 font-mono text-xs">
            {rawEvents.length === 0 ? (
              <div className="text-muted-foreground">{t.xrayEmptyRaw}</div>
            ) : (
              rawEvents.map((ev, idx) => (
                <pre
                  key={`raw-${idx}`}
                  className="overflow-x-auto rounded-lg border border-border bg-card p-2 text-card-foreground"
                >
                  {JSON.stringify(ev, null, 2)}
                </pre>
              ))
            )}
          </div>
        )}
      </Card>
    </div>
  );
}
