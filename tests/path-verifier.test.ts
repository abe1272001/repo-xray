import { describe, expect, it } from "vitest";
import {
  buildGitHubBlobUrl,
  normalizeRepoPath,
  verifyAuditCardDraft,
  type PathVerificationContext,
} from "@/lib/agent/path-verifier";

const baseCtx: PathVerificationContext = {
  repo: {
    owner: "abe1272001",
    name: "abe.dev",
    commitSha: "a84c91f1234",
  },
  authoritativePaths: new Set([
    "README.md",
    "astro.config.mjs",
    "src/content/config.ts",
    ".github/workflows/deploy.yml",
    "docs/my guide.md",
  ]),
  readFiles: new Set(["README.md", "astro.config.mjs", "src/content/config.ts"]),
  workflowPaths: new Set([".github/workflows/deploy.yml"]),
};

describe("normalizeRepoPath & buildGitHubBlobUrl", () => {
  it("normalizes leading ./, slashes, and backslashes", () => {
    expect(normalizeRepoPath("./src/content/config.ts")).toBe(
      "src/content/config.ts"
    );
    expect(normalizeRepoPath("/astro.config.mjs/")).toBe("astro.config.mjs");
    expect(normalizeRepoPath("src\\content\\config.ts")).toBe(
      "src/content/config.ts"
    );
  });

  it("builds deterministic pinned-SHA GitHub permalinks with URL encoding and line anchors", () => {
    expect(
      buildGitHubBlobUrl(baseCtx.repo, "docs/my guide.md", 10, 24)
    ).toBe(
      "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/docs/my%20guide.md#L10-L24"
    );
  });
});

describe("verifyAuditCardDraft", () => {
  it("accepts a valid draft, normalizes paths, assigns provenance, and builds pinned URLs", () => {
    const result = verifyAuditCardDraft(
      {
        dimension: "architecture",
        title: "Architecture & Entrypoints",
        severity: "healthy",
        headline: "Astro 5 static site with Zod content schemas.",
        findings: [
          {
            claim: "Content collections are defined via Zod.",
            evidence: [
              { path: "./src/content/config.ts", lineStart: 1, lineEnd: 20 },
            ],
          },
          {
            claim: "Automated deployment runs in GitHub Actions.",
            evidence: [{ path: ".github/workflows/deploy.yml" }],
          },
        ],
      },
      baseCtx
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.card.findings[0].evidence[0]).toEqual({
      path: "src/content/config.ts",
      lineStart: 1,
      lineEnd: 20,
      verifiedBy: "readFile",
      githubUrl:
        "https://github.com/abe1272001/abe.dev/blob/a84c91f1234/src/content/config.ts#L1-L20",
    });
    expect(result.card.findings[1].evidence[0].verifiedBy).toBe("workflow");
    // Ensure optional lineStart/lineEnd are omitted (never explicit undefined) so RFC 6902 JSON Patch never fails
    const workflowEv = result.card.findings[1].evidence[0];
    expect("lineStart" in workflowEv).toBe(false);
    expect("lineEnd" in workflowEv).toBe(false);
  });

  it("rejects hallucinated paths and returns a structured work order", () => {
    const result = verifyAuditCardDraft(
      {
        dimension: "architecture",
        title: "Architecture & Entrypoints",
        severity: "healthy",
        headline: "Astro 5 static site.",
        findings: [
          {
            claim: "Uses content.config.ts at src root.",
            evidence: [{ path: "src/content.config.ts" }],
          },
        ],
      },
      baseCtx
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.workOrder.code).toBe("HALLUCINATED_PATH");
    expect(result.workOrder.dimension).toBe("architecture");
    expect(result.workOrder.invalidPaths).toEqual(["src/content.config.ts"]);
    expect(result.workOrder.action).toContain("src/content.config.ts");
  });

  it("rejects drafts missing required evidence", () => {
    const result = verifyAuditCardDraft(
      {
        dimension: "testing_ci",
        title: "Testing & CI",
        severity: "watch",
        headline: "No evidence provided.",
        findings: [{ claim: "Unsupported claim", evidence: [] }],
      },
      baseCtx
    );

    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.workOrder.code).toBe("INVALID_CARD_SCHEMA");
  });

  it("does not inflate workflow provenance from path prefix alone and downgrades tree-only cards to partial", () => {
    const ctxWithoutWorkflowCall: PathVerificationContext = {
      repo: baseCtx.repo,
      authoritativePaths: baseCtx.authoritativePaths,
      readFiles: new Set(["README.md"]),
      workflowPaths: new Set(), // listWorkflows was NOT called
    };

    const result = verifyAuditCardDraft(
      {
        dimension: "testing_ci",
        title: "Testing & CI",
        status: "verified",
        severity: "watch",
        headline: "Workflow seen in tree only.",
        findings: [
          {
            claim: "Deploy workflow exists.",
            confidence: "verified",
            evidence: [
              { path: ".github/workflows/deploy.yml", lineStart: 1, lineEnd: 50 },
            ],
          },
        ],
      },
      ctxWithoutWorkflowCall
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.card.status).toBe("partial");
    expect(result.card.findings[0].confidence).toBe("inferred");
    expect(result.card.findings[0].evidence[0].verifiedBy).toBe("tree");
    // Unread files must never emit fabricated line anchors
    expect("lineStart" in result.card.findings[0].evidence[0]).toBe(false);
    expect(result.card.findings[0].evidence[0].githubUrl).not.toContain("#L");
  });

  it("clamps or strips out-of-range line citations against actual read file line counts", () => {
    const ctxWithLines: PathVerificationContext = {
      ...baseCtx,
      fileLineCounts: new Map([["src/content/config.ts", 25]]),
    };

    const result = verifyAuditCardDraft(
      {
        dimension: "architecture",
        title: "Architecture",
        severity: "healthy",
        headline: "Checked lines.",
        findings: [
          {
            claim: "Clamped end line.",
            evidence: [{ path: "src/content/config.ts", lineStart: 10, lineEnd: 999 }],
          },
          {
            claim: "Start line completely out of range.",
            evidence: [{ path: "src/content/config.ts", lineStart: 500, lineEnd: 600 }],
          },
        ],
      },
      ctxWithLines
    );

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.card.findings[0].evidence[0].lineStart).toBe(10);
    expect(result.card.findings[0].evidence[0].lineEnd).toBe(25);
    expect("lineStart" in result.card.findings[1].evidence[0]).toBe(false);
  });
});
