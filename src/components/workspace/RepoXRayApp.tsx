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

const QUICK_LIVE_SAMPLES = [
  { label: "abe1272001/abe.dev", url: "https://github.com/abe1272001/abe.dev" },
  {
    label: "abe1272001/repo-xray",
    url: "https://github.com/abe1272001/repo-xray",
  },
  { label: "vercel/next.js", url: "https://github.com/vercel/next.js" },
] as const;

type WorkspaceMode = "replay" | "live";

interface WorkspaceInnerProps {
  mode: WorkspaceMode;
  onModeChange: (next: WorkspaceMode) => void;
  byok: ByokSettings;
  onOpenByok: () => void;
}

function WorkspaceInner({
  mode,
  onModeChange,
  byok,
  onOpenByok,
}: WorkspaceInnerProps) {
  const { agent } = useAgent({ agentId: "repo_xray" });
  const { copilotkit } = useCopilotKit();

  // Mode-isolated state so switching between Preset Replay and Live BYOK never loses results or clobbers inputs
  const [selectedPresetId, setSelectedPresetId] = useState<string>(
    PRESET_REPLAYS[0].id
  );
  const [replaySpeed, setReplaySpeed] = useState<PlaybackSpeed>(2);
  const [replayStore, setReplayStore] = useState<XRayStore>(() =>
    createInitialXRayStore(PRESET_REPLAYS[0].budgetPreset, 0)
  );
  const [replayElapsed, setReplayElapsed] = useState("0.0s");

  const [liveRepoInput, setLiveRepoInput] = useState<string>(
    QUICK_LIVE_SAMPLES[0].url
  );
  const [budgetPreset, setBudgetPreset] = useState<BudgetPreset>("standard");
  const [liveStore, setLiveStore] = useState<XRayStore>(() =>
    createInitialXRayStore("standard", 0)
  );
  const [liveElapsed, setLiveElapsed] = useState("0.0s");
  const [inputError, setInputError] = useState<string | null>(null);

  const [mobileTab, setMobileTab] = useState<"report" | "xray">("report");

  const runSeqRef = useRef(0);
  const liveRunIdRef = useRef<string | null>(null);
  const replayTimersRef = useRef<number[]>([]);
  const replayClockRef = useRef<number | null>(null);
  const liveClockRef = useRef<number | null>(null);

  const clearReplayTimers = useCallback(() => {
    for (const id of replayTimersRef.current) {
      window.clearTimeout(id);
    }
    replayTimersRef.current = [];
    if (replayClockRef.current !== null) {
      window.clearInterval(replayClockRef.current);
      replayClockRef.current = null;
    }
  }, []);

  const stopLiveClock = useCallback(() => {
    if (liveClockRef.current !== null) {
      window.clearInterval(liveClockRef.current);
      liveClockRef.current = null;
    }
  }, []);

  const startLiveClock = useCallback(() => {
    stopLiveClock();
    const startPerf = performance.now();
    setLiveElapsed("0.0s");
    liveClockRef.current = window.setInterval(() => {
      setLiveElapsed(`${((performance.now() - startPerf) / 1000).toFixed(1)}s`);
    }, 100);
  }, [stopLiveClock]);

  const startReplayClock = useCallback(() => {
    if (replayClockRef.current !== null) {
      window.clearInterval(replayClockRef.current);
    }
    const startPerf = performance.now();
    setReplayElapsed("0.0s");
    replayClockRef.current = window.setInterval(() => {
      setReplayElapsed(
        `${((performance.now() - startPerf) / 1000).toFixed(1)}s`
      );
    }, 100);
  }, []);

  // Subscribe to headless AG-UI events from CopilotKit v2 agent (updates liveStore exclusively)
  useEffect(() => {
    if (!agent) return;
    const subscription = agent.subscribe({
      onEvent({ event }) {
        setLiveStore((prev) => reduceAgUiEvent(prev, event, Date.now()));
        if (
          event.type === EventType.RUN_FINISHED ||
          event.type === EventType.RUN_ERROR
        ) {
          stopLiveClock();
          liveRunIdRef.current = null;
        }
      },
      onRunFailed({ error }) {
        stopLiveClock();
        liveRunIdRef.current = null;
        setLiveStore((prev) =>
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
  }, [agent, stopLiveClock]);

  useEffect(() => {
    return () => {
      clearReplayTimers();
      stopLiveClock();
    };
  }, [clearReplayTimers, stopLiveClock]);

  const stopReplay = useCallback(() => {
    clearReplayTimers();
    setReplayStore((prev) => {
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
  }, [clearReplayTimers]);

  const stopLiveRun = useCallback(() => {
    stopLiveClock();
    const activeLiveRunId = liveRunIdRef.current;
    if (agent) {
      copilotkit.stopAgent({ agent });
    }
    if (activeLiveRunId) {
      liveRunIdRef.current = null;
      fetch(`/api/runs/${encodeURIComponent(activeLiveRunId)}/cancel`, {
        method: "POST",
      }).catch(() => {
        // Best-effort cancel endpoint
      });
    }
  }, [agent, copilotkit, stopLiveClock]);

  const playPresetFixture = useCallback(
    (fixture: PresetReplayFixture, speed: PlaybackSpeed) => {
      clearReplayTimers();
      runSeqRef.current += 1;
      setSelectedPresetId(fixture.id);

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
        setReplayStore(next);
        setReplayElapsed("instant");
        return;
      }

      setReplayStore(fresh);
      startReplayClock();

      let accMs = 0;
      const baseTs = Date.now();
      for (const item of fixture.events) {
        accMs += Math.round(item.delayMs / speed);
        const scheduledMs = accMs;
        const timerId = window.setTimeout(() => {
          setReplayStore((prev) =>
            reduceAgUiEvent(prev, item.event, baseTs + scheduledMs)
          );
          if (
            item.event.type === EventType.RUN_FINISHED ||
            item.event.type === EventType.RUN_ERROR
          ) {
            if (replayClockRef.current !== null) {
              window.clearInterval(replayClockRef.current);
              replayClockRef.current = null;
            }
          }
        }, scheduledMs);
        replayTimersRef.current.push(timerId);
      }
    },
    [clearReplayTimers, startReplayClock]
  );

  // Auto-play default zero-key preset on first mount (Strict Mode safe)
  const didAutoPlayRef = useRef(false);
  useEffect(() => {
    if (didAutoPlayRef.current) return;
    const initialId = window.setTimeout(() => {
      didAutoPlayRef.current = true;
      playPresetFixture(PRESET_REPLAYS[0], 2);
    }, 80);
    return () => window.clearTimeout(initialId);
  }, [playPresetFixture]);

  const handleLiveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseGitHubRepoUrl(liveRepoInput);
    if (!parsed.ok) {
      setInputError(parsed.error);
      return;
    }
    setInputError(null);

    if (!byok.apiKey) {
      onOpenByok();
      return;
    }

    if (!agent) {
      setInputError("CopilotKit agent is still initializing. Please try again.");
      return;
    }

    runSeqRef.current += 1;
    const runId = `run-${crypto.randomUUID()}`;
    liveRunIdRef.current = runId;
    setLiveStore(createInitialXRayStore(budgetPreset, runSeqRef.current));
    startLiveClock();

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
      stopLiveClock();
      liveRunIdRef.current = null;
      const msg =
        err instanceof Error ? err.message : "Failed to run live inspection.";
      setLiveStore((prev) =>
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

  const selectedFixture =
    PRESET_REPLAYS.find((p) => p.id === selectedPresetId) ?? PRESET_REPLAYS[0];
  const activeStore = mode === "live" ? liveStore : replayStore;
  const activeElapsed = mode === "live" ? liveElapsed : replayElapsed;
  const hasByokKey = Boolean(byok.apiKey);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      {/* Top Workspace Control Bar */}
      <header className="space-y-3 rounded-2xl border border-zinc-200 bg-white p-4 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
        {/* Brand Row + Explicit Mode Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3">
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
              </div>
              <p className="text-xs text-zinc-500 dark:text-zinc-400">
                Single-POST GitHub repo inspection with live X-Ray trace &amp;
                Zero Hallucinated Path verification.
              </p>
            </div>
          </div>

          {/* Explicit Segmented Mode Switch */}
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="inline-flex items-center rounded-xl border border-zinc-200 bg-zinc-100 p-1 text-xs dark:border-zinc-800 dark:bg-zinc-950"
          >
            <button
              role="tab"
              aria-selected={mode === "replay"}
              type="button"
              onClick={() => onModeChange("replay")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                mode === "replay"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <span>Preset Replay</span>
              <span className="font-mono text-xs text-zinc-400">Zero-Key</span>
            </button>

            <button
              role="tab"
              aria-selected={mode === "live"}
              type="button"
              onClick={() => onModeChange("live")}
              className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 font-medium transition ${
                mode === "live"
                  ? "bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100"
                  : "text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
              }`}
            >
              <span
                className={`h-2 w-2 rounded-full ${
                  liveStore.isRunning
                    ? "animate-pulse bg-sky-500"
                    : hasByokKey
                      ? "bg-emerald-500"
                      : "bg-zinc-400"
                }`}
              />
              <span>Live BYOK</span>
            </button>
          </div>
        </div>

        {/* Mode-Specific Controls */}
        {mode === "replay" ? (
          <div className="flex flex-col gap-2.5 border-t border-zinc-200 pt-3 sm:flex-row sm:items-center sm:justify-between dark:border-zinc-800">
            <div className="flex flex-wrap items-center gap-2">
              {PRESET_REPLAYS.map((preset) => {
                const active = selectedPresetId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => playPresetFixture(preset, replaySpeed)}
                    className={`cursor-pointer rounded-lg border px-3 py-1.5 font-mono text-xs transition ${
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

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={replaySpeed}
                onChange={(e) =>
                  setReplaySpeed(Number(e.target.value) as PlaybackSpeed)
                }
                aria-label="Replay speed"
                className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
              >
                <option value={1}>Speed: 1x</option>
                <option value={2}>Speed: 2x</option>
                <option value={0}>Speed: Instant</option>
              </select>

              <button
                type="button"
                disabled={replayStore.isRunning}
                onClick={() => playPresetFixture(selectedFixture, replaySpeed)}
                className="cursor-pointer rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                Replay
              </button>

              <button
                type="button"
                disabled={!replayStore.isRunning}
                onClick={stopReplay}
                className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 transition hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-300"
              >
                Stop
              </button>

              <button
                type="button"
                onClick={() => {
                  onModeChange("live");
                  if (!hasByokKey) onOpenByok();
                }}
                className="cursor-pointer rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-1.5 text-xs font-medium text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
              >
                Try Live BYOK →
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-2.5 border-t border-zinc-200 pt-3 dark:border-zinc-800">
            {!hasByokKey ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-zinc-300 bg-zinc-50 p-3 dark:border-zinc-700 dark:bg-zinc-950">
                <div className="space-y-0.5 text-xs">
                  <div className="font-medium text-zinc-900 dark:text-zinc-100">
                    Add your own LLM API key to inspect any public GitHub repo
                    live
                  </div>
                  <p className="text-zinc-500 dark:text-zinc-400">
                    Supports Anthropic, OpenAI, and Google Gemini (Free Tier
                    available via Google AI Studio). Key stays in browser memory
                    only.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenByok}
                  className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-2 text-xs font-medium text-white transition hover:bg-emerald-500"
                >
                  Configure BYOK Key
                </button>
              </div>
            ) : (
              <>
                <form
                  onSubmit={handleLiveSubmit}
                  className="flex flex-col gap-2 sm:flex-row"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-1.5 focus-within:border-emerald-500 dark:border-zinc-700 dark:bg-zinc-950">
                    <span className="shrink-0 font-mono text-xs text-zinc-400">
                      Repo
                    </span>
                    <input
                      type="text"
                      value={liveRepoInput}
                      onChange={(e) => {
                        setLiveRepoInput(e.target.value);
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
                      onChange={(e) =>
                        setBudgetPreset(e.target.value as BudgetPreset)
                      }
                      aria-label="File budget preset"
                      className="cursor-pointer rounded-lg border border-zinc-300 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200"
                    >
                      {Object.values(BUDGET_PRESETS).map((preset) => (
                        <option key={preset.id} value={preset.id}>
                          {preset.label}
                        </option>
                      ))}
                    </select>

                    <button
                      type="submit"
                      disabled={liveStore.isRunning}
                      className="cursor-pointer rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {liveStore.isRunning ? "Inspecting..." : "Inspect Live"}
                    </button>

                    <button
                      type="button"
                      onClick={stopLiveRun}
                      disabled={!liveStore.isRunning}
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

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-zinc-500 dark:text-zinc-400">
                      Fill URL:
                    </span>
                    {QUICK_LIVE_SAMPLES.map((sample) => (
                      <button
                        key={sample.label}
                        type="button"
                        onClick={() => {
                          setLiveRepoInput(sample.url);
                          setInputError(null);
                        }}
                        className="cursor-pointer rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-xs text-zinc-600 transition hover:border-zinc-400 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-400 dark:hover:text-zinc-100"
                      >
                        {sample.label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={onOpenByok}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1 font-mono text-xs text-emerald-700 transition hover:bg-emerald-500/20 dark:text-emerald-300"
                  >
                    <span className="h-2 w-2 rounded-full bg-emerald-500" />
                    <span>
                      {byok.provider} / {byok.model || "auto"}
                    </span>
                    <span className="text-zinc-500 dark:text-zinc-400">
                      · Edit
                    </span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}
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
          X-Ray Trace ({activeStore.traceItems.length})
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
            inspector={activeStore.inspector}
            isRunning={activeStore.isRunning}
          />
        </section>

        <aside
          className={`min-w-0 lg:col-span-5 ${
            mobileTab === "report" ? "hidden lg:block" : "block"
          }`}
        >
          <XRayPanel
            budget={activeStore.inspector.budget}
            traceItems={activeStore.traceItems}
            rawEvents={activeStore.rawEvents}
            elapsedSec={activeElapsed}
          />
        </aside>
      </main>
    </div>
  );
}

export function RepoXRayApp() {
  const [mode, setMode] = useState<WorkspaceMode>("replay");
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
        mode={mode}
        onModeChange={setMode}
        byok={byok}
        onOpenByok={() => setByokModalOpen(true)}
      />
      {byokModalOpen && (
        <ByokModal
          value={byok}
          onSave={(next) => {
            setByok(next);
            if (next.apiKey) {
              setMode("live");
            }
          }}
          onClear={() => setByok(DEFAULT_BYOK)}
          onClose={() => setByokModalOpen(false)}
        />
      )}
    </CopilotKitProvider>
  );
}
