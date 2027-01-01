"use client";

import { useState } from "react";
import type { BaseEvent } from "@ag-ui/core";
import type { BudgetState } from "@/lib/contracts";
import type { TraceItem, TraceTone } from "@/lib/xray/event-reducer";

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
      return "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300";
    default:
      return "border-zinc-300 bg-zinc-100 text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-400";
  }
}

export function XRayPanel({
  budget,
  traceItems,
  rawEvents,
  elapsedSec,
}: XRayPanelProps) {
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

  const filesBarColor =
    filesPct >= 100
      ? "bg-rose-500"
      : filesPct >= 80
        ? "bg-amber-500"
        : "bg-sky-500";

  const totalTokens = budget.inputTokens + budget.outputTokens;
  const costText =
    budget.estimatedCostUsd === null
      ? "cost N/A"
      : `est. $${budget.estimatedCostUsd.toFixed(4)}`;

  return (
    <div className="space-y-3 min-w-0">
      {/* Harness Budget Panel */}
      <div className="space-y-3 rounded-xl border border-zinc-200 bg-white p-4 dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
            X-Ray Harness Budget
          </h2>
          <span className="font-mono text-xs tabular-nums text-zinc-800 dark:text-zinc-200">
            {totalTokens.toLocaleString()} tok · {costText}
          </span>
        </div>

        <div className="space-y-2.5 text-xs">
          <div>
            <div className="mb-1 flex justify-between font-mono">
              <span className="text-zinc-500 dark:text-zinc-400">
                Files Read ({budget.preset})
              </span>
              <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                {budget.filesRead} / {budget.maxFiles}
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
              <div
                className={`h-full transition-all duration-300 ${filesBarColor}`}
                style={{ width: `${filesPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-zinc-500 dark:text-zinc-400">Steps</span>
                <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                  {budget.stepsUsed} / {budget.maxSteps}
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
                <div
                  className="h-full bg-indigo-500 transition-all duration-300"
                  style={{ width: `${stepsPct}%` }}
                />
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between font-mono">
                <span className="text-zinc-500 dark:text-zinc-400">Chars</span>
                <span className="tabular-nums text-zinc-800 dark:text-zinc-200">
                  {Math.round(budget.charsRead / 1000)}k /{" "}
                  {Math.round(budget.maxCharsTotal / 1000)}k
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full border border-zinc-200 bg-zinc-100 dark:border-zinc-800 dark:bg-zinc-950">
                <div
                  className="h-full bg-teal-500 transition-all duration-300"
                  style={{ width: `${charsPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between border-t border-zinc-200 pt-2.5 font-mono dark:border-zinc-800">
            <span className="text-zinc-500 dark:text-zinc-400">
              Path Verifier Rejects
            </span>
            <span
              className={`rounded border px-2 py-0.5 tabular-nums ${
                budget.verifierRejections > 0
                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-300"
                  : "border-zinc-200 bg-zinc-50 text-zinc-500 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
              }`}
            >
              {budget.verifierRejections > 0
                ? `${budget.verifierRejections} caught & retried`
                : "0 caught"}
            </span>
          </div>
        </div>
      </div>

      {/* Execution Trace Panel */}
      <div className="overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2 border-b border-zinc-200 px-4 py-2.5 dark:border-zinc-800">
          <div className="flex items-center gap-2">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-500 dark:text-zinc-400">
              Execution Trace
            </h2>
            <span className="font-mono text-xs tabular-nums text-zinc-500">
              {elapsedSec}
            </span>
          </div>

          <div className="flex items-center rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 text-xs dark:border-zinc-800 dark:bg-zinc-950">
            <button
              type="button"
              onClick={() => setViewMode("timeline")}
              className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                viewMode === "timeline"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              }`}
            >
              Timeline
            </button>
            <button
              type="button"
              onClick={() => setViewMode("raw")}
              className={`cursor-pointer rounded px-2 py-0.5 font-medium transition ${
                viewMode === "raw"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-800 dark:text-zinc-400"
              }`}
            >
              AG-UI JSON ({rawEvents.length})
            </button>
          </div>
        </div>

        {viewMode === "timeline" ? (
          <div className="max-h-[560px] divide-y divide-zinc-200 overflow-y-auto dark:divide-zinc-800">
            {traceItems.length === 0 ? (
              <div className="p-4 font-mono text-xs text-zinc-500">
                Click Inspect or a Preset Replay to stream AG-UI 1.0 events...
              </div>
            ) : (
              traceItems.map((item) => (
                <details
                  key={item.id}
                  open={item.tone === "warn" || item.tone === "error"}
                  className="px-4 py-2.5 text-xs"
                >
                  <summary className="flex cursor-pointer list-none items-start gap-2">
                    <span className="w-10 shrink-0 font-mono tabular-nums text-zinc-500">
                      {item.tsOffsetSec.toFixed(1)}s
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded border px-1.5 py-0.5 font-mono text-xs ${toneBadgeClass(item.tone)}`}
                        >
                          {item.kind}
                        </span>
                        <span className="break-all font-medium text-zinc-900 dark:text-zinc-100">
                          {item.title}
                        </span>
                      </div>
                      {item.subtitle && (
                        <div className="break-words font-mono text-zinc-500 dark:text-zinc-400">
                          {item.subtitle}
                        </div>
                      )}
                    </div>
                  </summary>
                  {item.detail && (
                    <pre className="mt-2 ml-12 overflow-x-auto whitespace-pre-wrap rounded-lg border border-zinc-200 bg-zinc-50 p-2 font-mono text-xs text-zinc-700 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
                      {item.detail}
                    </pre>
                  )}
                </details>
              ))
            )}
          </div>
        ) : (
          <div className="max-h-[560px] space-y-2 overflow-y-auto bg-zinc-50 p-3 font-mono text-xs dark:bg-zinc-950">
            {rawEvents.length === 0 ? (
              <div className="text-zinc-500">No AG-UI events emitted yet.</div>
            ) : (
              rawEvents.map((ev, idx) => (
                <pre
                  key={`raw-${idx}`}
                  className="overflow-x-auto rounded-lg border border-zinc-200 bg-white p-2 text-zinc-700 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300"
                >
                  {JSON.stringify(ev, null, 2)}
                </pre>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}
