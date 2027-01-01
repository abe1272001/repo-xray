import { describe, expect, it } from "vitest";
import {
  FALLBACK_BYOK_MODELS,
  estimateStepCostUsd,
  extractByokConfigFromHeaders,
  getDefaultModelForProvider,
  redactSecrets,
} from "@/lib/agent/llm-provider";
import { BoundedCache } from "@/lib/github/client";

describe("BYOK model defaults and pricing", () => {
  it("uses env overrides before fallback defaults, and explicit header before env", () => {
    const env = {
      DEFAULT_OPENAI_MODEL: "gpt-5-mini",
    };

    expect(getDefaultModelForProvider("openai", env)).toBe("gpt-5-mini");
    expect(getDefaultModelForProvider("anthropic", env)).toBe(
      FALLBACK_BYOK_MODELS.anthropic
    );

    const hDefault = new Headers({
      "x-byok-provider": "openai",
      "x-byok-key": "sk-test-123456",
    });
    expect(extractByokConfigFromHeaders(hDefault, env)?.model).toBe(
      "gpt-5-mini"
    );

    const hExplicit = new Headers({
      "x-byok-provider": "openai",
      "x-byok-key": "sk-test-123456",
      "x-byok-model": "o4-mini-custom",
    });
    expect(extractByokConfigFromHeaders(hExplicit, env)?.model).toBe(
      "o4-mini-custom"
    );
  });

  it("estimates cost for known model prefixes and returns null for unknown models", () => {
    expect(
      estimateStepCostUsd("claude-sonnet-5-6", 1_000_000, 1_000_000)
    ).toBeCloseTo(12.0);
    expect(
      estimateStepCostUsd("gpt-6.1-terra", 500_000, 500_000)
    ).toBeCloseTo(3.0);
    expect(
      estimateStepCostUsd("gemini-4-hydrogen", 1_000_000, 1_000_000)
    ).toBeCloseTo(9.0);
    expect(estimateStepCostUsd("future-unknown-model-9", 10_000, 2_000)).toBeNull();
  });

  it("redacts all configured secrets from error text", () => {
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
    // Touch "a" so "b" becomes oldest
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);

    expect(cache.size).toBe(2);
    expect(cache.get("b")).toBeUndefined();
    expect(cache.get("a")).toBe(1);
    expect(cache.get("c")).toBe(3);
  });
});
