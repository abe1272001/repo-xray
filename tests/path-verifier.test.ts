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
});
