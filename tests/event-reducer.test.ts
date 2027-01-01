import { EventType, type BaseEvent } from "@ag-ui/core";
import { describe, expect, it } from "vitest";
import { PRESET_REPLAYS } from "@/lib/replays/fixtures";
import {
  createInitialXRayStore,
  reduceAgUiEvent,
} from "@/lib/xray/event-reducer";

describe("reduceAgUiEvent", () => {
  it("replays abe.dev preset end-to-end with verifier catch and 4 verified cards", () => {
    const fixture = PRESET_REPLAYS.find((p) => p.id === "abe-dev");
    expect(fixture).toBeDefined();
    if (!fixture) return;

    let store = createInitialXRayStore(fixture.budgetPreset, 1);
    let ts = 1_000;
    for (const item of fixture.events) {
      ts += item.delayMs;
      store = reduceAgUiEvent(store, item.event, ts);
    }

    expect(store.isRunning).toBe(false);
    expect(store.inspector.phase).toBe("completed");
    expect(store.inspector.terminationReason).toBe("completed");
    expect(store.inspector.budget.verifierRejections).toBe(1);
    expect(Object.keys(store.inspector.cards).sort()).toEqual([
      "architecture",
      "dependencies",
      "docs_config",
      "testing_ci",
    ]);
    expect(
      store.traceItems.some((item) => item.kind === "VERIFIER_REJECT")
    ).toBe(true);
    expect(store.rawEvents).toHaveLength(fixture.events.length);
  });

  it("replays next.js preset cleanly into budget_exhausted while preserving partial cards", () => {
    const fixture = PRESET_REPLAYS.find((p) => p.id === "nextjs-monorepo");
    expect(fixture).toBeDefined();
    if (!fixture) return;

    let store = createInitialXRayStore(fixture.budgetPreset, 2);
    let ts = 1_000;
    for (const item of fixture.events) {
      ts += item.delayMs;
      store = reduceAgUiEvent(store, item.event, ts);
    }

    expect(store.isRunning).toBe(false);
    expect(store.inspector.phase).toBe("budget_exhausted");
    expect(store.inspector.terminationReason).toBe("budget_files_exhausted");
    expect(store.inspector.budget.filesRead).toBe(8);
    expect(store.inspector.cards.testing_ci?.status).toBe("partial");
  });

  it("drops stale events from a previous runId once a newer run is active", () => {
    let store = createInitialXRayStore("standard", 1);
    store = reduceAgUiEvent(
      store,
      {
        type: EventType.RUN_STARTED,
        threadId: "t1",
        runId: "run-2",
      } as BaseEvent,
      1000
    );

    const beforeLen = store.rawEvents.length;
    store = reduceAgUiEvent(
      store,
      {
        type: EventType.RUN_FINISHED,
        threadId: "t1",
        runId: "run-1",
      } as BaseEvent,
      1200
    );

    expect(store.rawEvents.length).toBe(beforeLen);
    expect(store.isRunning).toBe(true);
  });

  it("maps ABORTED RUN_ERROR to cancelled and formats null cost as cost N/A", () => {
    let store = createInitialXRayStore("standard", 1);
    store = reduceAgUiEvent(
      store,
      {
        type: EventType.RUN_STARTED,
        threadId: "t1",
        runId: "run-a",
      } as BaseEvent,
      1000
    );

    store = reduceAgUiEvent(
      store,
      {
        type: EventType.CUSTOM,
        name: "xray.step_metrics",
        value: {
          step: 1,
          phase: "inspect",
          durationMs: 500,
          inputTokens: 1200,
          outputTokens: 300,
          estimatedCostUsd: null,
          model: "openai/custom-unlisted",
        },
      } as BaseEvent,
      1500
    );

    expect(store.traceItems.at(-1)?.subtitle).toContain("cost N/A");

    store = reduceAgUiEvent(
      store,
      {
        type: EventType.RUN_ERROR,
        code: "ABORTED",
        message: "Cancelled by user.",
      } as BaseEvent,
      1800
    );

    expect(store.isRunning).toBe(false);
    expect(store.inspector.phase).toBe("cancelled");
    expect(store.inspector.terminationReason).toBe("cancelled");
  });
});
