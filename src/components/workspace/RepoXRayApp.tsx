"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EventType } from "@ag-ui/core";
import { CopilotKitProvider } from "@copilotkit/react-core/v2";
import { useAgent, useCopilotKit } from "@copilotkit/react-core/v2/headless";
import {
  BUDGET_PRESETS,
  parseGitHubRepoUrl,
  type BudgetPreset,
} from "@/lib/contracts";
import { PRESET_REPLAYS } from "@/lib/replays/fixtures";
import type { PlaybackSpeed, PresetReplayFixture } from "@/lib/replays/types";
import {
  createInitialXRayStore,
  reduceAgUiEvent,
  type XRayStore,
} from "@/lib/xray/event-reducer";
import { AuditCardGrid } from "@/components/cards/AuditCardGrid";
import {
  ByokModal,
  type ByokSettings,
} from "@/components/workspace/ByokModal";
import { XRayPanel } from "@/components/xray/XRayPanel";

const DEFAULT_BYOK: ByokSettings = {
  provider: "anthropic",
  apiKey: "",
  model: "",
  githubToken: "",
};

interface WorkspaceInnerProps {
  byok: ByokSettings;
  onOpenByok: () => void;
}

function WorkspaceInner({ byok, onOpenByok }: WorkspaceInnerProps) {
  const { agent } = useAgent({ agentId: "repo_xray" });
  const { copilotkit } = useCopilotKit();

  const [repoInput, setRepoInput] = useState(PRESET_REPLAYS[0].repoUrl);
  const [budgetPreset, setBudgetPreset] = useState<BudgetPreset>("standard");
  const [replaySpeed, setReplaySpeed] = useState<PlaybackSpeed>(2);
  const [activeMode, setActiveMode] = useState<"replay" | "live">("replay");
  const [activePresetId, setActivePresetId] = useState<string | null>(
    PRESET_REPLAYS[0].id
  );
  const [mobileTab, setMobileTab] = useState<"report" | "xray">("report");
  const [inputError, setInputError] = useState<string | null>(null);
  const [elapsedSec, setElapsedSec] = useState("0.0s");

  const [store, setStore] = useState<XRayStore>(() =>
    createInitialXRayStore("standard", 0)
  );

  const runSeqRef = useRef(0);
  const liveRunIdRef = useRef<string | null>(null);
  const replayTimersRef = useRef<number[]>([]);
  const clockIntervalRef = useRef<number | null>(null);
  const runStartPerfRef = useRef<number>(0);

  const clearTimers = useCallback(() => {
    for (const id of replayTimersRef.current) {
      window.clearTimeout(id);
    }
    replayTimersRef.current = [];
    if (clockIntervalRef.current !== null) {
      window.clearInterval(clockIntervalRef.current);
      clockIntervalRef.current = null;
    }
  }, []);

  const startClock = useCallback(() => {
    if (clockIntervalRef.current !== null) {
      window.clearInterval(clockIntervalRef.current);
    }
    runStartPerfRef.current = performance.now();
    setElapsedSec("0.0s");
    clockIntervalRef.current = window.setInterval(() => {
      const sec = (performance.now() - runStartPerfRef.current) / 1000;
      setElapsedSec(`${sec.toFixed(1)}s`);
    }, 100);
  }, []);

  const stopClock = useCallback(() => {
    if (clockIntervalRef.current !== null) {
      window.clearInterval(clockIntervalRef.current);
      clockIntervalRef.current = null;
    }
  }, []);

  // Subscribe to headless AG-UI events from CopilotKit v2 agent
  useEffect(() => {
    if (!agent) return;
    const subscription = agent.subscribe({
      onEvent({ event }) {
        setStore((prev) => reduceAgUiEvent(prev, event, Date.now()));
        if (
          event.type === EventType.RUN_FINISHED ||
          event.type === EventType.RUN_ERROR
        ) {
          stopClock();
          liveRunIdRef.current = null;
        }
      },
      onRunFailed({ error }) {
        stopClock();
        liveRunIdRef.current = null;
        setStore((prev) =>
          reduceAgUiEvent(
            prev,
            {
              type: EventType.RUN_ERROR,
              code: "CLIENT_ERROR",
              message: error.message || "Live agent request failed.",
            } as never,
            Date.now()
          )
        );
      },
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [agent, stopClock]);

  useEffect(() => {
    return () => {
      clearTimers();
    };
  }, [clearTimers]);

  const stopActiveRun = useCallback(async () => {
    clearTimers();
    const activeLiveRunId = liveRunIdRef.current;

    if (activeMode === "live" && agent) {
      copilotkit.stopAgent({ agent });
      if (activeLiveRunId) {
        liveRunIdRef.current = null;
        fetch(`/api/runs/${encodeURIComponent(activeLiveRunId)}/cancel`, {
          method: "POST",
        }).catch(() => {
          // Best-effort cancel endpoint
        });
      }
      return;
    }

    setStore((prev) => {
      if (!prev.isRunning) return prev;
      return reduceAgUiEvent(
        prev,
        {
          type: EventType.RUN_ERROR,
          code: "ABORTED",
          message: "Preset replay stopped by user.",
        } as never,
        Date.now()
      );
    });
  }, [activeMode, agent, clearTimers, copilotkit]);

  const playPresetFixture = useCallback(
    (fixture: PresetReplayFixture, speed: PlaybackSpeed) => {
      clearTimers();
      if (agent && liveRunIdRef.current) {
        copilotkit.stopAgent({ agent });
        liveRunIdRef.current = null;
      }

      runSeqRef.current += 1;
      setInputError(null);
      setActiveMode("replay");
      setActivePresetId(fixture.id);
      setRepoInput(fixture.repoUrl);
      setBudgetPreset(fixture.budgetPreset);

      const fresh = createInitialXRayStore(
        fixture.budgetPreset,
        runSeqRef.current
      );

      if (speed === 0) {
        let next = fresh;
        let virtualTs = Date.now();
        for (const item of fixture.events) {
          virtualTs += item.delayMs;
          next = reduceAgUiEvent(next, item.event, virtualTs);
        }
        setStore(next);
        setElapsedSec("instant");
        return;
      }

      setStore(fresh);
      startClock();

      let accMs = 0;
      const baseTs = Date.now();
      for (const item of fixture.events) {
        accMs += Math.round(item.delayMs / speed);
        const scheduledMs = accMs;
        const timerId = window.setTimeout(() => {
          setStore((prev) =>
            reduceAgUiEvent(prev, item.event, baseTs + scheduledMs)
          );
          if (
            item.event.type === EventType.RUN_FINISHED ||
            item.event.type === EventType.RUN_ERROR
          ) {
            stopClock();
          }
        }, scheduledMs);
        replayTimersRef.current.push(timerId);
      }
    },
    [agent, clearTimers, copilotkit, startClock, stopClock]
  );

  // Auto-play default zero-key preset on first mount so visitors see live streaming immediately
  const didAutoPlayRef = useRef(false);
  useEffect(() => {
    if (didAutoPlayRef.current) return;
    const initialId = window.setTimeout(() => {
      didAutoPlayRef.current = true;
      playPresetFixture(PRESET_REPLAYS[0], 2);
    }, 80);
    return () => window.clearTimeout(initialId);
  }, [playPresetFixture]);

  const handleInspectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGitHubRepoUrl(repoInput);
    if (!parsed.ok) {
      setInputError(parsed.error);
      return;
    }
    setInputError(null);

    // If no BYOK key is set, check if user submitted a preset repo or prompt for BYOK
    if (!byok.apiKey) {
      const matchingPreset = PRESET_REPLAYS.find(
        (p) =>
          p.repoUrl.toLowerCase() === parsed.repo.canonicalUrl.toLowerCase()
      );
      if (matchingPreset) {
        playPresetFixture(matchingPreset, replaySpeed);
        return;
      }
      onOpenByok();
      return;
    }

    if (!agent) {
      setInputError("CopilotKit agent is still initializing. Please try again.");
      return;
    }

    clearTimers();
    runSeqRef.current += 1;
    const runId = `run-${crypto.randomUUID()}`;
    liveRunIdRef.current = runId;
    setActiveMode("live");
    setActivePresetId(null);
    setStore(createInitialXRayStore(budgetPreset, runSeqRef.current));
    startClock();

    try {
      await copilotkit.runAgent({
        agent,
        runId,
        forwardedProps: {
          repoUrl: parsed.repo.canonicalUrl,
          budgetPreset,
        },
      });
    } catch (err) {
      stopClock();
      liveRunIdRef.current = null;
      const msg =
        err instanceof Error ? err.message : "Failed to run live inspection.";
      setStore((prev) =>
        reduceAgUiEvent(
          prev,
          {
            type: EventType.RUN_ERROR,
            code: "CLIENT_ERROR",
            message: msg,
          } as never,
          Date.now()
        )
      );
    }
  };

  const hasByokKey = Boolean(byok.apiKey);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      {/* Top Workspace Control Bar */}
      <header className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 font-mono text-xs font-bold text-white">
              XR
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-sm font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
                  Repo X-Ray
                </h1>
                <span className="rounded-full border border-zinc-200 px-2 py-0.5 font-mono text-xs text-zinc-500 dark:border-zinc-700 dark:text-zinc-400">
                  AG-UI 1.0 · Headless CopilotKit v2
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 font-mono text-xs ${
                    activeMode === "live"
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                  }`}
                >
                  {activeMode === "live" ? "Live BYOK" : "Preset Replay"}
                </span>
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Single-POST GitHub repo inspection with live X-Ray trace &amp;
                Zero Hallucinated Path verification.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenByok}
            className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
              hasByokKey
                ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                : "border-zinc-300 bg-zinc-50 text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${
                hasByokKey ? "bg-emerald-500" : "bg-zinc-400"
              }`}
            />
            {hasByokKey
              ? `BYOK: ${byok.provider}${byok.model ? ` / ${byok.model}` : " (auto)"}`
              : "Configure BYOK"}
          </button>
        </div>

        {/* Input Row */}
        <form
          onSubmit={handleInspectSubmit}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 focus-within:border-sky-500 dark:border-zinc-700 dark:bg-zinc-950">
            <span className="shrink-0 font-mono text-xs text-zinc-400">
              Repo
            </span>
            <input
              type="text"
              value={repoInput}
              onChange={(e) => {
                setRepoInput(e.target.value);
                setInputError(null);
              }}
              placeholder="https://github.com/owner/repo or owner/repo"
              aria-label="GitHub repository URL"
              className="w-full min-w-0 bg-transparent font-mono text-xs text-zinc-900 outline-none dark:text-zinc-100"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={budgetPreset}
              onChange={(e) => setBudgetPreset(e.target.value as BudgetPreset)}
              aria-label="File budget preset"
              className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              {Object.values(BUDGET_PRESETS).map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>

            <select
              value={replaySpeed}
              onChange={(e) =>
                setReplaySpeed(Number(e.target.value) as PlaybackSpeed)
              }
              aria-label="Replay speed"
              title="Preset Replay speed"
              className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
            >
              <option value={1}>1x</option>
              <option value={2}>2x</option>
              <option value={0}>Instant</option>
            </select>

            <button
              type="submit"
              disabled={store.isRunning}
              className="cursor-pointer rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {hasByokKey ? "Inspect Live" : "Inspect"}
            </button>

            <button
              type="button"
              onClick={stopActiveRun}
              disabled={!store.isRunning}
              className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
            >
              Stop
            </button>
          </div>
        </form>

        {inputError && (
          <p className="font-mono text-xs text-rose-600 dark:text-rose-400">
            {inputError}
          </p>
        )}

        {/* Preset Replay Chips */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-zinc-500 dark:text-zinc-400">
            Preset Replay (Zero-Key):
          </span>
          {PRESET_REPLAYS.map((preset) => {
            const active =
              activeMode === "replay" && activePresetId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => playPresetFixture(preset, replaySpeed)}
                className={`cursor-pointer rounded-full border px-2.5 py-1 font-mono text-xs transition ${
                  active
                    ? "border-sky-500 bg-sky-500/10 text-sky-700 dark:text-sky-300"
                    : "border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-400 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400"
                }`}
              >
                {preset.label} · {preset.badge}
              </button>
            );
          })}
        </div>
      </header>

      {/* Mobile Pane Tabs */}
      <div className="flex overflow-hidden rounded-lg border border-zinc-200 bg-white text-xs lg:hidden dark:border-zinc-800 dark:bg-zinc-900">
        <button
          type="button"
          onClick={() => setMobileTab("report")}
          className={`flex-1 cursor-pointer py-2 font-medium ${
            mobileTab === "report"
              ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
              : "text-zinc-500"
          }`}
        >
          Audit Report (4 Cards)
        </button>
        <button
          type="button"
          onClick={() => setMobileTab("xray")}
          className={`flex-1 cursor-pointer py-2 font-medium ${
            mobileTab === "xray"
              ? "bg-zinc-100 text-zinc-900 dark:bg-zinc-800 dark:text-zinc-100"
              : "text-zinc-500"
          }`}
        >
          X-Ray Trace ({store.traceItems.length})
        </button>
      </div>

      {/* Main 2-Pane Workspace */}
      <main className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <section
          className={`min-w-0 lg:col-span-7 ${
            mobileTab === "xray" ? "hidden lg:block" : "block"
          }`}
        >
          <AuditCardGrid
            inspector={store.inspector}
            isRunning={store.isRunning}
          />
        </section>

        <aside
          className={`min-w-0 lg:col-span-5 ${
            mobileTab === "report" ? "hidden lg:block" : "block"
          }`}
        >
          <XRayPanel
            budget={store.inspector.budget}
            traceItems={store.traceItems}
            rawEvents={store.rawEvents}
            elapsedSec={elapsedSec}
          />
        </aside>
      </main>
    </div>
  );
}

export function RepoXRayApp() {
  const [byok, setByok] = useState<ByokSettings>(DEFAULT_BYOK);
  const [byokModalOpen, setByokModalOpen] = useState(false);

  const byokRef = useRef<ByokSettings>(byok);
  useEffect(() => {
    byokRef.current = byok;
  }, [byok]);

  // Dynamic header builder ensures BYOK keys travel strictly in HTTP headers per request
  const headersBuilder = useMemo(
    () => () => {
      const current = byokRef.current;
      const out: Record<string, string> = {};
      if (current.apiKey) {
        out["x-byok-provider"] = current.provider;
        out["x-byok-key"] = current.apiKey;
      }
      if (current.model) {
        out["x-byok-model"] = current.model;
      }
      if (current.githubToken) {
        out["x-gh-token"] = current.githubToken;
      }
      return out;
    },
    []
  );

  return (
    <CopilotKitProvider runtimeUrl="/api/copilotkit" headers={headersBuilder}>
      <WorkspaceInner
        byok={byok}
        onOpenByok={() => setByokModalOpen(true)}
      />
      {byokModalOpen && (
        <ByokModal
          value={byok}
          onSave={setByok}
          onClear={() => setByok(DEFAULT_BYOK)}
          onClose={() => setByokModalOpen(false)}
        />
      )}
    </CopilotKitProvider>
  );
}
