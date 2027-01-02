"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { EventType, type BaseEvent } from "@ag-ui/core";
import { CopilotKitProvider } from "@copilotkit/react-core/v2";
import { useAgent, useCopilotKit } from "@copilotkit/react-core/v2/headless";
import {
  ArrowRight,
  BarChart3,
  GitBranch,
  KeyRound,
  Languages,
  Moon,
  Play,
  RotateCcw,
  ScanSearch,
  SlidersHorizontal,
  Square,
  Sun,
} from "lucide-react";
import {
  BUDGET_PRESETS,
  parseGitHubRepoUrl,
  type BudgetPreset,
} from "@/lib/contracts";
import { useLocale } from "@/lib/i18n/use-locale";
import { PRESET_REPLAYS } from "@/lib/replays/fixtures";
import { getPresetBadge, localizePresetCards } from "@/lib/replays/localize";
import type { PlaybackSpeed, PresetReplayFixture } from "@/lib/replays/types";
import {
  createInitialXRayStore,
  reduceAgUiEvent,
  type XRayStore,
} from "@/lib/xray/event-reducer";
import { AuditCardGrid } from "@/components/cards/AuditCardGrid";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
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

const SPEED_OPTIONS: ReadonlyArray<{ value: PlaybackSpeed; label: string }> = [
  { value: 1, label: "1x" },
  { value: 2, label: "2x" },
  { value: 0, label: "Instant" },
];

type WorkspaceMode = "replay" | "live";

const LAST_LIVE_REPORT_STORAGE_KEY = "repo-xray:last-live-report:v1";

function loadSavedLiveReport(): {
  store: XRayStore;
  elapsed: string;
  repoUrl: string;
} | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(LAST_LIVE_REPORT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      store?: XRayStore;
      elapsed?: string;
      repoUrl?: string;
    };
    if (!parsed?.store || parsed.store.isRunning) return null;
    return {
      store: parsed.store,
      elapsed: parsed.elapsed ?? "0.0s",
      repoUrl: parsed.repoUrl ?? QUICK_LIVE_SAMPLES[0].url,
    };
  } catch {
    return null;
  }
}

function saveLiveReport(store: XRayStore, elapsed: string, repoUrl: string) {
  if (typeof window === "undefined" || store.isRunning) return;
  if (store.inspector.phase === "idle") return;
  try {
    // Store only public inspection results & trace; BYOK keys are never part of XRayStore.
    window.sessionStorage.setItem(
      LAST_LIVE_REPORT_STORAGE_KEY,
      JSON.stringify({ store, elapsed, repoUrl })
    );
  } catch {
    // Ignore quota or storage restriction errors
  }
}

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
  const { locale, t, toggleLocale } = useLocale();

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
  const [isDark, setIsDark] = useState(true);

  const runSeqRef = useRef(0);
  const liveRunIdRef = useRef<string | null>(null);
  const activeLiveAgentRef = useRef<typeof agent | null>(null);
  const activeLiveSubRef = useRef<{ unsubscribe: () => void } | null>(null);
  const replayTimersRef = useRef<number[]>([]);
  const replayClockRef = useRef<number | null>(null);
  const liveClockRef = useRef<number | null>(null);

  const toggleTheme = useCallback(() => {
    setIsDark((prev) => {
      const next = !prev;
      document.documentElement.classList.toggle("dark", next);
      return next;
    });
  }, []);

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

  useEffect(() => {
    const saved = loadSavedLiveReport();
    if (!saved) return;
    const id = window.setTimeout(() => {
      setLiveStore((prev) =>
        prev.inspector.phase === "idle" && !prev.isRunning ? saved.store : prev
      );
      setLiveElapsed((prev) => (prev === "0.0s" ? saved.elapsed : prev));
      setLiveRepoInput(saved.repoUrl);
    }, 0);
    return () => window.clearTimeout(id);
  }, []);

  useEffect(() => {
    if (!liveStore.isRunning && liveStore.inspector.phase !== "idle") {
      saveLiveReport(liveStore, liveElapsed, liveRepoInput);
    }
  }, [liveStore, liveElapsed, liveRepoInput]);

  // Cancel any in-flight live run when the user refreshes or closes the tab so BYOK tokens aren't wasted
  useEffect(() => {
    const handlePageHide = () => {
      const activeRunId = liveRunIdRef.current;
      if (!activeRunId) return;
      liveRunIdRef.current = null;
      const cancelUrl = `/api/runs/${encodeURIComponent(activeRunId)}/cancel`;
      if (typeof navigator !== "undefined" && navigator.sendBeacon) {
        navigator.sendBeacon(cancelUrl);
      } else {
        fetch(cancelUrl, { method: "POST", keepalive: true }).catch(() => {});
      }
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, []);

  useEffect(() => {
    return () => {
      activeLiveSubRef.current?.unsubscribe();
      activeLiveSubRef.current = null;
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
          message: t.replayStoppedMessage,
        } as never,
        Date.now()
      );
    });
  }, [clearReplayTimers, t.replayStoppedMessage]);

  const stopLiveRun = useCallback(() => {
    stopLiveClock();
    const activeLiveRunId = liveRunIdRef.current;
    const runningAgent = activeLiveAgentRef.current ?? agent;
    if (runningAgent) {
      copilotkit.stopAgent({ agent: runningAgent });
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
      setInputError(t.agentInitializingError);
      return;
    }

    runSeqRef.current += 1;
    const runId = `run-${crypto.randomUUID()}`;
    // Clone agent with a fresh threadId per single-POST inspection so an earlier winding-down run never locks this run
    activeLiveSubRef.current?.unsubscribe();
    const runAgentInstance = agent.clone();
    runAgentInstance.threadId = `thread-${crypto.randomUUID()}`;
    activeLiveAgentRef.current = runAgentInstance;
    liveRunIdRef.current = runId;

    setLiveStore(createInitialXRayStore(budgetPreset, runSeqRef.current));
    startLiveClock();

    const sub = runAgentInstance.subscribe({
      onEvent({ event }: { event: BaseEvent }) {
        if (liveRunIdRef.current !== runId) return;
        setLiveStore((prev) => reduceAgUiEvent(prev, event, Date.now()));
        if (
          event.type === EventType.RUN_FINISHED ||
          event.type === EventType.RUN_ERROR
        ) {
          stopLiveClock();
          if (liveRunIdRef.current === runId) {
            liveRunIdRef.current = null;
          }
        }
      },
      onRunFailed({ error }: { error: Error }) {
        if (liveRunIdRef.current !== runId) return;
        stopLiveClock();
        liveRunIdRef.current = null;
        setLiveStore((prev) =>
          reduceAgUiEvent(
            prev,
            {
              type: EventType.RUN_ERROR,
              code: "CLIENT_ERROR",
              message: error.message || t.liveRequestFailed,
            } as never,
            Date.now()
          )
        );
      },
    });
    activeLiveSubRef.current = sub;

    try {
      await copilotkit.runAgent({
        agent: runAgentInstance,
        runId,
        forwardedProps: {
          repoUrl: parsed.repo.canonicalUrl,
          budgetPreset,
          locale,
        },
      });
    } catch (err) {
      if (liveRunIdRef.current !== runId) return;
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
    } finally {
      sub.unsubscribe();
      if (activeLiveSubRef.current === sub) {
        activeLiveSubRef.current = null;
      }
      if (activeLiveAgentRef.current === runAgentInstance) {
        activeLiveAgentRef.current = null;
      }
    }
  };

  const selectedFixture =
    PRESET_REPLAYS.find((p) => p.id === selectedPresetId) ?? PRESET_REPLAYS[0];
  const activeStore = mode === "live" ? liveStore : replayStore;
  const displayedInspector = useMemo(() => {
    if (mode !== "replay" || locale === "en") {
      return activeStore.inspector;
    }
    return {
      ...activeStore.inspector,
      cards: localizePresetCards(
        selectedPresetId,
        activeStore.inspector.cards,
        locale
      ),
    };
  }, [activeStore.inspector, locale, mode, selectedPresetId]);
  const activeElapsed = mode === "live" ? liveElapsed : replayElapsed;
  const hasByokKey = Boolean(byok.apiKey);

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-4 py-4 sm:px-6">
      {/* Top Workspace Control Bar */}
      <Card className="gap-0 py-0">
        <CardContent className="space-y-3 p-4">
          {/* Brand Row + Explicit Mode Switcher + Theme Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-600 text-white">
                <ScanSearch className="size-4" />
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-sm font-semibold tracking-tight">
                    Repo X-Ray
                  </h1>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    AG-UI 1.0 · Headless CopilotKit v2
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground">
                  {t.brandSubtitle}
                </p>
              </div>
            </div>

            <div className="flex w-full flex-wrap items-center justify-between gap-2 sm:w-auto sm:justify-end">
              <Tabs
                value={mode}
                onValueChange={(v) => onModeChange(v as WorkspaceMode)}
                className="flex-1 sm:flex-initial"
              >
                <TabsList className="w-full sm:w-fit">
                  <TabsTrigger value="replay" className="gap-1.5 text-xs">
                    <span>{t.modeReplay}</span>
                    <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                      {t.modeReplayHint}
                    </span>
                  </TabsTrigger>
                  <TabsTrigger value="live" className="gap-1.5 text-xs">
                    <span
                      className={`size-2 rounded-full ${
                        liveStore.isRunning
                          ? "animate-pulse bg-sky-500"
                          : hasByokKey
                            ? "bg-emerald-500"
                            : "bg-muted-foreground/50"
                      }`}
                    />
                    <span>{t.modeLive}</span>
                  </TabsTrigger>
                </TabsList>
              </Tabs>

              <div className="flex items-center gap-1.5">
                <Button asChild variant="outline" size="sm" className="text-xs">
                  <Link href="/evals">
                    <BarChart3 className="size-3.5" />
                    {t.navEvals}
                  </Link>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={toggleLocale}
                  aria-label={t.toggleLocaleAria}
                  title={t.toggleLocaleAria}
                  className="px-2 font-mono text-xs"
                >
                  <Languages className="size-3.5" />
                  <span>{locale === "zh-TW" ? "EN" : "繁中"}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  onClick={toggleTheme}
                  aria-label={t.toggleThemeAria}
                  title={t.toggleThemeTitle}
                >
                  {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
                </Button>
              </div>
            </div>
          </div>

          {/* Mode-Specific Controls */}
          {mode === "replay" ? (
            <div className="flex flex-col gap-2.5 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {PRESET_REPLAYS.map((preset) => {
                  const active = selectedPresetId === preset.id;
                  return (
                    <Button
                      key={preset.id}
                      type="button"
                      size="sm"
                      variant={active ? "secondary" : "outline"}
                      onClick={() => playPresetFixture(preset, replaySpeed)}
                      className={`h-auto min-h-8 max-w-full py-1.5 text-left font-mono text-xs whitespace-normal ${
                        active
                          ? "border border-sky-500/50 bg-sky-500/10 text-sky-600 hover:bg-sky-500/15 dark:text-sky-300"
                          : ""
                      }`}
                    >
                      {preset.label} ·{" "}
                      {getPresetBadge(preset.id, preset.badge, locale)}
                    </Button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {/* Speed Segmented Control */}
                <Tabs
                  value={String(replaySpeed)}
                  onValueChange={(v) =>
                    setReplaySpeed(Number(v) as PlaybackSpeed)
                  }
                >
                  <TabsList className="h-8">
                    {SPEED_OPTIONS.map((opt) => (
                      <TabsTrigger
                        key={opt.value}
                        value={String(opt.value)}
                        className="px-2.5 font-mono text-xs"
                      >
                        {opt.value === 0 ? t.speedInstant : opt.label}
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </Tabs>

                <Button
                  type="button"
                  size="sm"
                  disabled={replayStore.isRunning}
                  onClick={() => playPresetFixture(selectedFixture, replaySpeed)}
                >
                  <RotateCcw className="size-3.5" />
                  {t.btnReplay}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={!replayStore.isRunning}
                  onClick={stopReplay}
                >
                  <Square className="size-3.5" />
                  {t.btnStop}
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    onModeChange("live");
                    if (!hasByokKey) onOpenByok();
                  }}
                  className="border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                >
                  {t.btnTryLiveByok}
                  <ArrowRight className="size-3.5" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 border-t border-border pt-3">
              {!hasByokKey ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-border bg-muted/30 p-3.5">
                  <div className="space-y-0.5 text-xs">
                    <div className="font-medium text-foreground">
                      {t.liveBannerTitle}
                    </div>
                    <p className="text-muted-foreground">{t.liveBannerDesc}</p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    onClick={onOpenByok}
                    className="bg-emerald-600 text-white hover:bg-emerald-500"
                  >
                    <KeyRound className="size-3.5" />
                    {t.btnConfigureByok}
                  </Button>
                </div>
              ) : (
                <>
                  <form
                    onSubmit={handleLiveSubmit}
                    className="flex flex-col gap-2 lg:flex-row lg:items-center"
                  >
                    <div className="relative min-w-0 flex-1">
                      <GitBranch className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        type="text"
                        value={liveRepoInput}
                        onChange={(e) => {
                          setLiveRepoInput(e.target.value);
                          setInputError(null);
                        }}
                        placeholder={t.repoInputPlaceholder}
                        aria-label={t.repoInputAria}
                        className="h-9 pl-8 font-mono text-base sm:h-8 sm:text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Budget Preset Segmented Control */}
                      <Tabs
                        value={budgetPreset}
                        onValueChange={(v) =>
                          setBudgetPreset(v as BudgetPreset)
                        }
                        className="w-full sm:w-auto"
                      >
                        <TabsList className="grid h-8 w-full grid-cols-3 sm:inline-flex sm:w-fit">
                          {Object.values(BUDGET_PRESETS).map((preset) => (
                            <TabsTrigger
                              key={preset.id}
                              value={preset.id}
                              className="px-2 font-mono text-xs sm:px-2.5"
                            >
                              {preset.id === "quick"
                                ? t.budgetQuick
                                : preset.id === "standard"
                                  ? t.budgetStandard
                                  : t.budgetDeep}
                            </TabsTrigger>
                          ))}
                        </TabsList>
                      </Tabs>

                      <Button
                        type="submit"
                        size="sm"
                        disabled={liveStore.isRunning}
                        className="bg-emerald-600 text-white hover:bg-emerald-500"
                      >
                        <Play className="size-3.5" />
                        {liveStore.isRunning ? t.btnInspecting : t.btnInspectLive}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={stopLiveRun}
                        disabled={!liveStore.isRunning}
                      >
                        <Square className="size-3.5" />
                        {t.btnStop}
                      </Button>
                    </div>
                  </form>

                  {inputError && (
                    <p className="font-mono text-xs text-destructive">
                      {inputError}
                    </p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-muted-foreground">
                        {t.fillUrlLabel}
                      </span>
                      {QUICK_LIVE_SAMPLES.map((sample) => (
                        <Button
                          key={sample.label}
                          type="button"
                          variant="outline"
                          size="xs"
                          onClick={() => {
                            setLiveRepoInput(sample.url);
                            setInputError(null);
                          }}
                          className="font-mono"
                        >
                          {sample.label}
                        </Button>
                      ))}
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={onOpenByok}
                      className="max-w-full border-emerald-500/40 bg-emerald-500/10 font-mono text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300"
                    >
                      <SlidersHorizontal className="size-3 shrink-0" />
                      <span className="truncate">
                        {byok.provider} / {byok.model || "auto"}
                      </span>
                    </Button>
                  </div>
                </>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Mobile Pane Tabs */}
      <Tabs
        value={mobileTab}
        onValueChange={(v) => setMobileTab(v as "report" | "xray")}
        className="lg:hidden"
      >
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="report" className="text-xs">
            {t.mobileTabReport}
          </TabsTrigger>
          <TabsTrigger value="xray" className="text-xs">
            {t.mobileTabXRay(activeStore.traceItems.length)}
          </TabsTrigger>
        </TabsList>
      </Tabs>

      {/* Main 2-Pane Workspace */}
      <main className="grid grid-cols-1 items-start gap-4 lg:grid-cols-12">
        <section
          className={`min-w-0 lg:col-span-7 ${
            mobileTab === "xray" ? "hidden lg:block" : "block"
          }`}
        >
          <AuditCardGrid
            inspector={displayedInspector}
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
          open={byokModalOpen}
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
