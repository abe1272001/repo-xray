import { EventType, type BaseEvent } from "@ag-ui/core";
import {
  AuditCardSchema,
  BudgetStateSchema,
  InspectorStateSchema,
  RunPhaseSchema,
  TerminationReasonSchema,
  XRayStepMetricsPayloadSchema,
  XRayVerifierRejectPayloadSchema,
  createInitialInspectorState,
  type BudgetPreset,
  type InspectionDimension,
  type InspectorState,
} from "@/lib/contracts";

export type TraceTone = "muted" | "primary" | "success" | "warn" | "error";

export interface TraceItem {
  id: string;
  tsOffsetSec: number;
  kind: string;
  title: string;
  subtitle?: string;
  detail?: string;
  tone: TraceTone;
  toolCallId?: string;
}

export interface XRayStore {
  activeRunId: string | null;
  startedAtMs: number | null;
  finishedAtMs: number | null;
  isRunning: boolean;
  inspector: InspectorState;
  traceItems: TraceItem[];
  rawEvents: BaseEvent[];
  toolArgsBuffer: Record<string, string>;
}

export function createInitialXRayStore(
  preset: BudgetPreset = "standard",
  runSeq = 0
): XRayStore {
  return {
    activeRunId: null,
    startedAtMs: null,
    finishedAtMs: null,
    isRunning: false,
    inspector: createInitialInspectorState(preset, runSeq),
    traceItems: [],
    rawEvents: [],
    toolArgsBuffer: {},
  };
}

function computeOffsetSec(startedAtMs: number | null, eventTs: number): number {
  if (startedAtMs === null) return 0;
  return Math.max(0, Math.round(((eventTs - startedAtMs) / 1000) * 10) / 10);
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === "object" && parsed !== null) {
      return parsed as Record<string, unknown>;
    }
    return null;
  } catch {
    return null;
  }
}

function applyJsonPatchOperations(
  inspector: InspectorState,
  ops: unknown[],
  traceItems: TraceItem[],
  tsOffsetSec: number
): { inspector: InspectorState; traceItems: TraceItem[] } {
  let nextInspector = {
    ...inspector,
    cards: { ...inspector.cards },
    budget: { ...inspector.budget },
  };
  const nextTrace = [...traceItems];

  for (const rawOp of ops) {
    if (typeof rawOp !== "object" || rawOp === null) continue;
    const op = rawOp as { op?: string; path?: string; value?: unknown };
    if (typeof op.path !== "string") continue;

    if (op.path === "/budget") {
      const parsed = BudgetStateSchema.safeParse(op.value);
      if (parsed.success) {
        nextInspector = { ...nextInspector, budget: parsed.data };
      }
    } else if (op.path === "/phase") {
      const parsed = RunPhaseSchema.safeParse(op.value);
      if (parsed.success) {
        nextInspector = { ...nextInspector, phase: parsed.data };
      }
    } else if (op.path === "/terminationReason") {
      const parsed = TerminationReasonSchema.nullable().safeParse(op.value);
      if (parsed.success) {
        nextInspector = { ...nextInspector, terminationReason: parsed.data };
      }
    } else if (op.path === "/errorMessage") {
      if (typeof op.value === "string" || op.value === null) {
        nextInspector = { ...nextInspector, errorMessage: op.value };
      }
    } else if (op.path.startsWith("/cards/")) {
      const dim = op.path.replace("/cards/", "") as InspectionDimension;
      const parsedCard = AuditCardSchema.safeParse(op.value);
      if (parsedCard.success) {
        nextInspector = {
          ...nextInspector,
          cards: {
            ...nextInspector.cards,
            [dim]: parsedCard.data,
          },
        };
        nextTrace.push({
          id: `tr-${nextTrace.length}`,
          tsOffsetSec,
          kind: "CARD_VERIFIED",
          title: `state.cards.${dim} (${parsedCard.data.status})`,
          subtitle: parsedCard.data.headline,
          tone: parsedCard.data.status === "partial" ? "warn" : "success",
        });
      }
    }
  }

  return { inspector: nextInspector, traceItems: nextTrace };
}

/**
 * Pure AG-UI 1.0 event reducer shared identically by live CopilotKit v2 runs
 * (via AgentSubscriber.onEvent) and zero-key Preset Replays.
 */
export function reduceAgUiEvent(
  store: XRayStore,
  event: BaseEvent,
  nowMs: number = event.timestamp ?? Date.now()
): XRayStore {
  const ev = event as BaseEvent & Record<string, unknown>;
  const eventRunId = typeof ev.runId === "string" ? ev.runId : null;

  // Drop stale events from an older run when a newer run is already active
  if (
    event.type !== EventType.RUN_STARTED &&
    eventRunId &&
    store.activeRunId &&
    eventRunId !== store.activeRunId
  ) {
    return store;
  }

  const startedAtMs =
    event.type === EventType.RUN_STARTED
      ? nowMs
      : (store.startedAtMs ?? nowMs);
  const tsOffsetSec = computeOffsetSec(startedAtMs, nowMs);
  const rawEvents = [...store.rawEvents, event];
  let traceItems = [...store.traceItems];
  let inspector = store.inspector;
  let isRunning = store.isRunning;
  let activeRunId = store.activeRunId;
  let finishedAtMs = store.finishedAtMs;
  const toolArgsBuffer = { ...store.toolArgsBuffer };

  switch (event.type) {
    case EventType.RUN_STARTED: {
      activeRunId = eventRunId ?? `run-${nowMs}`;
      isRunning = true;
      finishedAtMs = null;
      inspector = {
        ...inspector,
        phase: "scanning",
        terminationReason: null,
        errorMessage: null,
      };
      traceItems.push({
        id: `tr-${traceItems.length}`,
        tsOffsetSec: 0,
        kind: "RUN_STARTED",
        title: activeRunId,
        subtitle:
          typeof ev.threadId === "string" ? `thread: ${ev.threadId}` : undefined,
        tone: "primary",
      });
      break;
    }

    case EventType.STEP_STARTED: {
      const stepName = typeof ev.stepName === "string" ? ev.stepName : "step";
      if (stepName === "scan") {
        inspector = { ...inspector, phase: "scanning" };
      } else if (stepName === "inspect") {
        inspector = { ...inspector, phase: "inspecting" };
      }
      const subtitle =
        stepName === "scan"
          ? "0 LLM tokens (deterministic GitHub API)"
          : stepName === "synthesize"
            ? "Read tools disabled · final synthesis-only turn"
            : "Bounded Agent Loop + Mechanical Path Verifier";
      traceItems.push({
        id: `tr-${traceItems.length}`,
        tsOffsetSec,
        kind: "STEP",
        title: `Enter phase: ${stepName}`,
        subtitle,
        tone: "primary",
      });
      break;
    }

    case EventType.STEP_FINISHED: {
      break;
    }

    case EventType.TOOL_CALL_START: {
      const toolCallId = String(ev.toolCallId ?? "");
      const toolCallName = String(ev.toolCallName ?? "tool");
      toolArgsBuffer[toolCallId] = "";
      traceItems.push({
        id: `tr-${traceItems.length}`,
        tsOffsetSec,
        kind: "TOOL",
        title: toolCallName,
        subtitle: "streaming args...",
        tone: "muted",
        toolCallId,
      });
      break;
    }

    case EventType.TOOL_CALL_ARGS: {
      const toolCallId = String(ev.toolCallId ?? "");
      const delta = typeof ev.delta === "string" ? ev.delta : "";
      toolArgsBuffer[toolCallId] = (toolArgsBuffer[toolCallId] ?? "") + delta;
      break;
    }

    case EventType.TOOL_CALL_END: {
      const toolCallId = String(ev.toolCallId ?? "");
      const rawArgs = toolArgsBuffer[toolCallId] ?? "{}";
      const idx = traceItems.findIndex((item) => item.toolCallId === toolCallId);
      if (idx >= 0) {
        traceItems[idx] = {
          ...traceItems[idx],
          subtitle: `executing(${rawArgs.slice(0, 140)})...`,
        };
      }
      break;
    }

    case EventType.TOOL_CALL_RESULT: {
      const toolCallId = String(ev.toolCallId ?? "");
      const contentStr = typeof ev.content === "string" ? ev.content : "";
      const parsed = parseJsonObject(contentStr);
      const summary =
        typeof parsed?.summary === "string" ? parsed.summary : contentStr;
      const latencyMs =
        typeof parsed?.latencyMs === "number" ? `${parsed.latencyMs}ms` : "";
      const status = parsed?.status === "error" ? "error" : "done";

      const idx = traceItems.findIndex((item) => item.toolCallId === toolCallId);
      if (idx >= 0) {
        traceItems[idx] = {
          ...traceItems[idx],
          subtitle: latencyMs ? `${summary} (${latencyMs})` : summary,
          tone: status === "error" ? "error" : "success",
        };
      } else {
        traceItems.push({
          id: `tr-${traceItems.length}`,
          tsOffsetSec,
          kind: "TOOL_RESULT",
          title: toolCallId,
          subtitle: latencyMs ? `${summary} (${latencyMs})` : summary,
          tone: status === "error" ? "error" : "success",
          toolCallId,
        });
      }
      break;
    }

    case EventType.STATE_SNAPSHOT: {
      const parsed = InspectorStateSchema.safeParse(ev.snapshot);
      if (parsed.success) {
        inspector = {
          ...parsed.data,
          runSeq: store.inspector.runSeq,
        };
      }
      break;
    }

    case EventType.STATE_DELTA: {
      if (Array.isArray(ev.delta)) {
        const applied = applyJsonPatchOperations(
          inspector,
          ev.delta,
          traceItems,
          tsOffsetSec
        );
        inspector = applied.inspector;
        traceItems = applied.traceItems;
      }
      break;
    }

    case EventType.CUSTOM: {
      const name = typeof ev.name === "string" ? ev.name : "";
      if (name === "xray.verifier_reject") {
        const parsed = XRayVerifierRejectPayloadSchema.safeParse(ev.value);
        if (parsed.success) {
          traceItems.push({
            id: `tr-${traceItems.length}`,
            tsOffsetSec,
            kind: "VERIFIER_REJECT",
            title: `Blocked hallucinated path in ${parsed.data.dimension}`,
            subtitle: `Invalid: ${parsed.data.invalidPaths.join(", ")} → work-order retry`,
            detail: parsed.data.workOrder,
            tone: "warn",
          });
        }
      } else if (name === "xray.step_metrics") {
        const parsed = XRayStepMetricsPayloadSchema.safeParse(ev.value);
        if (parsed.success) {
          const costLabel =
            parsed.data.estimatedCostUsd === null
              ? "cost N/A"
              : `~$${parsed.data.estimatedCostUsd.toFixed(4)}`;
          traceItems.push({
            id: `tr-${traceItems.length}`,
            tsOffsetSec,
            kind: "METRICS",
            title: `Step ${parsed.data.step} (${parsed.data.model})`,
            subtitle: `${parsed.data.durationMs}ms · ${parsed.data.inputTokens.toLocaleString()} in / ${parsed.data.outputTokens.toLocaleString()} out · ${costLabel}`,
            tone: "muted",
          });
        }
      }
      break;
    }

    case EventType.RUN_FINISHED: {
      isRunning = false;
      finishedAtMs = nowMs;
      traceItems.push({
        id: `tr-${traceItems.length}`,
        tsOffsetSec,
        kind: "RUN_FINISHED",
        title: `Terminal state: ${inspector.phase}`,
        subtitle: `reason: ${inspector.terminationReason ?? inspector.phase}`,
        tone: inspector.phase === "completed" ? "success" : "warn",
      });
      break;
    }

    case EventType.RUN_ERROR: {
      isRunning = false;
      finishedAtMs = nowMs;
      const code = typeof ev.code === "string" ? ev.code : "ERROR";
      const message =
        typeof ev.message === "string" ? ev.message : "Unexpected error.";
      const isCancelled = code === "ABORTED";
      inspector = {
        ...inspector,
        phase: isCancelled ? "cancelled" : "error",
        terminationReason: isCancelled ? "cancelled" : "error",
        errorMessage: message,
      };
      traceItems.push({
        id: `tr-${traceItems.length}`,
        tsOffsetSec,
        kind: "RUN_ERROR",
        title: code,
        subtitle: message,
        tone: "error",
      });
      break;
    }
  }

  return {
    activeRunId,
    startedAtMs,
    finishedAtMs,
    isRunning,
    inspector,
    traceItems,
    rawEvents,
    toolArgsBuffer,
  };
}
