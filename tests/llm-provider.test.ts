import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  extractByokConfigFromHeaders,
  redactSecrets,
} from "@/lib/agent/llm-provider";
import {
  calculateCostFromCatalog,
  clearModelCatalogCache,
  createUnavailableCatalog,
  getModelCatalog,
  parseModelsDevPayload,
  resolveModelId,
} from "@/lib/agent/model-catalog";
import { BoundedCache } from "@/lib/github/client";

const sampleModelsDevJson = {
  anthropic: {
    models: {
      "claude-sonnet-5-6": {
        id: "claude-sonnet-5-6",
        name: "Claude Sonnet 5.6",
        release_date: "2026-12-21",
        tool_call: true,
        cost: { input: 2, output: 10, cache_read: 0.1 },
        limit: { context: 1_000_000 },
      },
      "claude-no-tools": {
        id: "claude-no-tools",
        name: "No Tools Model",
        release_date: "2027-01-01",
        tool_call: false,
        cost: { input: 1, output: 5 },
      },
    },
  },
  openai: {
    models: {
      "gpt-6.1-terra-healthcare": {
        id: "gpt-6.1-terra-healthcare",
        name: "GPT-6.1 Terra Healthcare",
        release_date: "2026-12-12",
        tool_call: true,
        cost: { input: 1, output: 5 },
      },
      "gpt-6.1-terra": {
        id: "gpt-6.1-terra",
        name: "GPT-6.1 Terra",
        release_date: "2026-12-11",
        tool_call: true,
        cost: { input: 1, output: 5 },
      },
    },
  },
  google: {
    models: {
      "gemini-4-hydrogen": {
        id: "gemini-4-hydrogen",
        name: "Gemini 4 Hydrogen",
        release_date: "2026-11-12",
        tool_call: true,
        cost: { input: 1.5, output: 7.5 },
      },
    },
  },
};

describe("model-catalog (models.dev dynamic resolution)", () => {
  beforeEach(() => {
    clearModelCatalogCache();
  });

  it("parses models.dev payload, filters tool_call=true, and resolves defaults dynamically", () => {
    const catalog = parseModelsDevPayload(sampleModelsDevJson);

    expect(catalog.source).toBe("models.dev");
    expect(catalog.providers.anthropic.map((m) => m.id)).toEqual([
      "claude-sonnet-5-6",
    ]);

    // Skips specialty healthcare variant when resolving general default
    expect(
      resolveModelId({ provider: "openai", catalog, env: {} })
    ).toBe("gpt-6.1-terra");

    // Env override beats catalog default; explicit header beats env
    expect(
      resolveModelId({
        provider: "openai",
        catalog,
        env: { DEFAULT_OPENAI_MODEL: "gpt-6.2-sol" },
      })
    ).toBe("gpt-6.2-sol");

    expect(
      resolveModelId({
        provider: "openai",
        explicitModel: "custom-model-id",
        catalog,
        env: { DEFAULT_OPENAI_MODEL: "gpt-6.2-sol" },
      })
    ).toBe("custom-model-id");
  });

  it("calculates cost from exact and dated-snapshot prefix match, returning null when unknown", () => {
    const catalog = parseModelsDevPayload(sampleModelsDevJson);

    expect(
      calculateCostFromCatalog(
        catalog,
        "anthropic",
        "claude-sonnet-5-6",
        1_000_000,
        1_000_000
      )
    ).toBeCloseTo(12.0);

    // Snapshot suffix matches base model pricing
    expect(
      calculateCostFromCatalog(
        catalog,
        "anthropic",
        "claude-sonnet-5-6-20261221",
        500_000,
        500_000
      )
    ).toBeCloseTo(6.0);

    expect(
      calculateCostFromCatalog(
        catalog,
        "anthropic",
        "brand-new-unlisted-model",
        10_000,
        2_000
      )
    ).toBeNull();

    expect(
      calculateCostFromCatalog(
        createUnavailableCatalog(),
        "openai",
        "gpt-6.1-terra",
        10_000,
        2_000
      )
    ).toBeNull();
  });

  it("degrades cleanly to unavailable catalog on network failure", async () => {
    const failingFetch = vi.fn<typeof fetch>(async () => {
      throw new Error("network down");
    });

    const catalog = await getModelCatalog({ fetchImpl: failingFetch });
    expect(catalog.source).toBe("unavailable");
    expect(catalog.providers.anthropic).toEqual([]);
    expect(resolveModelId({ provider: "anthropic", catalog, env: {} })).toBeNull();
  });
});

describe("BYOK headers & redaction", () => {
  it("extracts provider, key, and optional model strictly from headers", () => {
    const headers = new Headers({
      "x-byok-provider": "google",
      "x-byok-key": "AIza-secret-123456",
    });
    expect(extractByokConfigFromHeaders(headers)).toEqual({
      provider: "google",
      apiKey: "AIza-secret-123456",
      model: undefined,
    });

    expect(
      redactSecrets("Failed with sk-secret-abc123", ["sk-secret-abc123"])
    ).toBe("Failed with [REDACTED]");
  });
});

describe("BoundedCache", () => {
  it("evicts the least-recently-used entry when reaching maxEntries", () => {
    const cache = new BoundedCache<string, number>(2);
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);

    expect(cache.size).toBe(2);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });
});
