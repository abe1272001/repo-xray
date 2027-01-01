import type { BudgetState, RepoIdentity } from "@/lib/contracts";
import type {
  GitHubReadOnlyClient,
  GitHubToolError,
  ReadFileResult,
  RepoTreeResult,
} from "@/lib/github/client";

const README_PATTERN = /^readme(\.(md|mdx|rst|txt))?$/i;

const MANIFEST_CANDIDATES = [
  "package.json",
  "pyproject.toml",
  "Cargo.toml",
  "go.mod",
  "deno.json",
  "deno.jsonc",
  "pom.xml",
  "build.gradle",
  "build.gradle.kts",
  "Gemfile",
  "composer.json",
];

export interface ScanToolObserver {
  onToolStart(toolCallId: string, toolName: string, args: unknown): void;
  onToolResult(
    toolCallId: string,
    summary: string,
    latencyMs: number,
    status: "done" | "error"
  ): void;
}

export interface ScanBootstrapSuccess {
  ok: true;
  repo: RepoIdentity;
  tree: RepoTreeResult;
  seedFiles: ReadFileResult[];
  readFiles: Set<string>;
  budget: BudgetState;
}

export type ScanBootstrapResult = ScanBootstrapSuccess | GitHubToolError;

function pickRootReadme(authoritativePaths: ReadonlySet<string>): string | null {
  for (const filePath of authoritativePaths) {
    if (!filePath.includes("/") && README_PATTERN.test(filePath)) {
      return filePath;
    }
  }
  return null;
}

function pickFirstMatchingPath(
  authoritativePaths: ReadonlySet<string>,
  candidates: readonly string[]
): string | null {
  for (const candidate of candidates) {
    if (authoritativePaths.has(candidate)) {
      return candidate;
    }
  }
  return null;
}

/**
 * Phase 1 deterministic scan (0 LLM tokens):
 * 1. Fetch repo metadata and pin defaultBranch -> commitSha.
 * 2. Index the full recursive git tree into AuthoritativePathSet.
 * 3. Pre-read README + primary manifest (counted transparently against file budget).
 */
export async function runScanBootstrap(params: {
  owner: string;
  repo: string;
  client: GitHubReadOnlyClient;
  initialBudget: BudgetState;
  observer?: ScanToolObserver;
  signal?: AbortSignal;
}): Promise<ScanBootstrapResult> {
  const { owner, repo, client, observer, signal } = params;
  const budget: BudgetState = { ...params.initialBudget };
  let callCounter = 0;
  const nextId = () => `scan-tc-${++callCounter}`;

  const treeCallId = nextId();
  const treeStart = performance.now();
  observer?.onToolStart(treeCallId, "getRepoTree", { owner, repo });

  const metaRes = await client.getRepoMeta(owner, repo, signal);
  if (!metaRes.ok) {
    observer?.onToolResult(
      treeCallId,
      `${metaRes.code}: ${metaRes.message}`,
      Math.round(performance.now() - treeStart),
      "error"
    );
    return metaRes;
  }

  const treeRes = await client.getRepoTree(
    metaRes.data.owner,
    metaRes.data.name,
    metaRes.data.commitSha,
    signal
  );

  if (!treeRes.ok) {
    observer?.onToolResult(
      treeCallId,
      `${treeRes.code}: ${treeRes.message}`,
      Math.round(performance.now() - treeStart),
      "error"
    );
    return treeRes;
  }

  const pinnedRepo: RepoIdentity = {
    ...metaRes.data,
    totalTreeEntries: treeRes.data.totalEntries,
  };

  observer?.onToolResult(
    treeCallId,
    `Pinned SHA ${pinnedRepo.commitSha.slice(0, 7)} · ${treeRes.data.totalEntries} paths indexed`,
    Math.round(performance.now() - treeStart),
    "done"
  );

  const seedTargets = [
    pickRootReadme(treeRes.data.authoritativePaths),
    pickFirstMatchingPath(treeRes.data.authoritativePaths, MANIFEST_CANDIDATES),
  ].filter((p): p is string => Boolean(p));

  const readFiles = new Set<string>();
  const seedFiles: ReadFileResult[] = [];

  if (seedTargets.length > 0) {
    const seedPromises = seedTargets.map(async (targetPath) => {
      const tcId = nextId();
      const start = performance.now();
      observer?.onToolStart(tcId, "readFile", { path: targetPath });

      const res = await client.readFile({
        owner: pinnedRepo.owner,
        repo: pinnedRepo.name,
        commitSha: pinnedRepo.commitSha,
        path: targetPath,
        authoritativePaths: treeRes.data.authoritativePaths,
        maxChars: budget.maxCharsPerFile,
        signal,
      });

      const latency = Math.round(performance.now() - start);
      if (!res.ok) {
        observer?.onToolResult(tcId, `${res.code}: ${res.message}`, latency, "error");
        return null;
      }

      observer?.onToolResult(
        tcId,
        `${res.data.returnedChars.toLocaleString()} chars${res.data.truncated ? " (TRUNCATED)" : ""}`,
        latency,
        "done"
      );
      return res.data;
    });

    const settled = await Promise.all(seedPromises);
    for (const file of settled) {
      if (!file) continue;
      if (budget.filesRead < budget.maxFiles) {
        budget.filesRead += 1;
        budget.charsRead += file.returnedChars;
        readFiles.add(file.path);
        seedFiles.push(file);
      }
    }
  }

  return {
    ok: true,
    repo: pinnedRepo,
    tree: treeRes.data,
    seedFiles,
    readFiles,
    budget,
  };
}
