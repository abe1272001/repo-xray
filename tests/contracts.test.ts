import { describe, expect, it } from "vitest";
import {
  BUDGET_PRESETS,
  BudgetStateSchema,
  MAX_FILES_HARD_CEILING,
  createInitialBudget,
  createInitialInspectorState,
  parseGitHubRepoUrl,
} from "@/lib/contracts";

describe("parseGitHubRepoUrl", () => {
  it("parses full https GitHub URLs and strips .git and trailing slashes", () => {
    const res = parseGitHubRepoUrl("https://github.com/abe1272001/abe.dev.git/");
    expect(res).toEqual({
      ok: true,
      repo: {
        owner: "abe1272001",
        name: "abe.dev",
        canonicalUrl: "https://github.com/abe1272001/abe.dev",
      },
    });
  });

  it("parses bare owner/repo and github.com/owner/repo inputs", () => {
    expect(parseGitHubRepoUrl("vercel/next.js")).toEqual({
      ok: true,
      repo: {
        owner: "vercel",
        name: "next.js",
        canonicalUrl: "https://github.com/vercel/next.js",
      },
    });

    expect(parseGitHubRepoUrl("github.com/vercel/next.js/tree/main")).toEqual({
      ok: true,
      repo: {
        owner: "vercel",
        name: "next.js",
        canonicalUrl: "https://github.com/vercel/next.js",
      },
    });
  });

  it("rejects non-GitHub hosts, empty strings, and traversal segments", () => {
    expect(parseGitHubRepoUrl("").ok).toBe(false);
    expect(parseGitHubRepoUrl("https://gitlab.com/foo/bar").ok).toBe(false);
    expect(parseGitHubRepoUrl("ssh://github.com/foo/bar").ok).toBe(false);
    expect(parseGitHubRepoUrl("../etc/passwd").ok).toBe(false);
    expect(parseGitHubRepoUrl("only-owner").ok).toBe(false);
  });
});

describe("budget presets and hard ceilings", () => {
  it("creates valid initial budgets for quick, standard, and deep presets", () => {
    expect(createInitialBudget("quick").maxFiles).toBe(8);
    expect(createInitialBudget("standard").maxFiles).toBe(12);
    expect(createInitialBudget("deep").maxFiles).toBe(20);

    for (const preset of Object.keys(BUDGET_PRESETS) as Array<
      keyof typeof BUDGET_PRESETS
    >) {
      const budget = createInitialBudget(preset);
      expect(BudgetStateSchema.safeParse(budget).success).toBe(true);
      expect(budget.maxFiles).toBeLessThanOrEqual(MAX_FILES_HARD_CEILING);
    }
  });

  it("rejects budget states exceeding the hard file ceiling", () => {
    const invalid = {
      ...createInitialBudget("deep"),
      maxFiles: MAX_FILES_HARD_CEILING + 1,
    };
    expect(BudgetStateSchema.safeParse(invalid).success).toBe(false);
  });

  it("creates an idle initial inspector state", () => {
    const state = createInitialInspectorState("standard", 1);
    expect(state.phase).toBe("idle");
    expect(state.runSeq).toBe(1);
    expect(state.budget.maxFiles).toBe(12);
    expect(state.cards).toEqual({});
  });
});
