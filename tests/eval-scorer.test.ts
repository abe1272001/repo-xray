import { describe, expect, it } from "vitest";
import { createInitialBudget, type AuditCard } from "@/lib/contracts";
import rawSampleReport from "@/lib/evals/latest-report.json";
import { scoreRepoRun, summarizeEvalResults } from "@/lib/evals/scorer";
import {
  EvalReportSchema,
  type EvalBenchmarkCase,
} from "@/lib/evals/types";

const sampleBenchmark: EvalBenchmarkCase = {
  id: "test-repo",
  repoUrl: "https://github.com/acme/demo",
  label: "acme/demo",
  category: "TypeScript Library",
  budgetPreset: "quick",
  expectedPhase: "completed",
  purpose: "Unit test benchmark case",
};

describe("eval scorer", () => {
  it("validates latest-report.json against EvalReportSchema", () => {
    const parsed = EvalReportSchema.safeParse(rawSampleReport);
    expect(parsed.success).toBe(true);
  });

  it("computes 100% Zero Hallucinated Path, grounding rate, and budget compliance", () => {
    const card: AuditCard = {
      dimension: "architecture",
      title: "Architecture",
      status: "verified",
      severity: "healthy",
      headline: "Clean architecture",
      findings: [
        {
          claim: "Entrypoint verified by readFile",
          confidence: "verified",
          evidence: [
            {
              path: "src/index.ts",
              githubUrl: "https://github.com/acme/demo/blob/abc1234/src/index.ts",
              verifiedBy: "readFile",
            },
          ],
        },
        {
          claim: "Secondary path inferred from tree",
          confidence: "inferred",
          evidence: [
            {
              path: "src/extra.ts",
              githubUrl: "https://github.com/acme/demo/blob/abc1234/src/extra.ts",
              verifiedBy: "tree",
            },
          ],
        },
      ],
      gaps: ["No CI found"],
    };

    const scored = scoreRepoRun({
      benchmark: sampleBenchmark,
      commitSha: "abc1234",
      authoritativePaths: new Set(["src/index.ts", "src/extra.ts"]),
      phase: "completed",
      terminationReason: "completed",
      cards: { architecture: card },
      budget: {
        ...createInitialBudget("quick"),
        filesRead: 4,
        stepsUsed: 2,
        inputTokens: 2000,
        outputTokens: 500,
        estimatedCostUsd: 0.004,
      },
      durationMs: 9200,
      timeToFirstCardMs: 4100,
    });

    expect(scored.zeroHallucinatedPathRate).toBe(1);
    expect(scored.fileBackedGroundingRate).toBe(0.5);
    expect(scored.budgetCompliant).toBe(true);
    expect(scored.cardsSubmitted).toBe(1);
    expect(scored.keyGaps).toEqual(["No CI found"]);
  });

  it("flags hallucinated paths, budget violations, and preserves null cost in summary", () => {
    const badCard: AuditCard = {
      dimension: "testing_ci",
      title: "Testing & CI",
      status: "partial",
      severity: "watch",
      headline: "Partial",
      findings: [
        {
          claim: "Cites nonexistent path",
          confidence: "verified",
          evidence: [
            {
              path: "src/does-not-exist.ts",
              githubUrl:
                "https://github.com/acme/demo/blob/abc1234/src/does-not-exist.ts",
              verifiedBy: "tree",
            },
          ],
        },
      ],
      gaps: [],
    };

    const scored = scoreRepoRun({
      benchmark: sampleBenchmark,
      commitSha: "abc1234",
      authoritativePaths: new Set(["README.md"]),
      phase: "budget_exhausted",
      terminationReason: "budget_files_exhausted",
      cards: { testing_ci: badCard },
      budget: {
        ...createInitialBudget("quick"),
        filesRead: 9, // exceeds maxFiles (8)
        estimatedCostUsd: null,
      },
      durationMs: 12000,
      timeToFirstCardMs: null,
    });

    expect(scored.zeroHallucinatedPathRate).toBe(0);
    expect(scored.budgetCompliant).toBe(false);

    const summary = summarizeEvalResults([scored]);
    expect(summary.budgetComplianceRate).toBe(0);
    expect(summary.passedExpectedPhaseCount).toBe(0);
    expect(summary.totalEstimatedCostUsd).toBeNull();
    expect(summary.avgTimeToFirstCardMs).toBeNull();
  });

  it("scores zero-citation runs as 0 (not 100%) on zeroHallucinatedPathRate", () => {
    const emptyScored = scoreRepoRun({
      benchmark: sampleBenchmark,
      commitSha: "abc1234",
      authoritativePaths: new Set(["README.md"]),
      phase: "error",
      terminationReason: "error",
      cards: {},
      budget: createInitialBudget("quick"),
      durationMs: 500,
      timeToFirstCardMs: null,
      errorMessage: "Provider timeout",
    });

    expect(emptyScored.zeroHallucinatedPathRate).toBe(0);
    expect(summarizeEvalResults([emptyScored]).zeroHallucinatedPathRate).toBe(0);
  });
});
