import { MAX_CHARS_PER_FILE, type RepoIdentity } from "@/lib/contracts";
import { normalizeRepoPath } from "@/lib/agent/path-verifier";

export type GitHubToolErrorCode =
  | "REPO_NOT_FOUND"
  | "PRIVATE_REPO_FORBIDDEN"
  | "RATE_LIMITED"
  | "PATH_NOT_IN_TREE"
  | "BINARY_OR_LOCKFILE"
  | "FILE_TOO_LARGE"
  | "BUDGET_EXCEEDED"
  | "UPSTREAM_ERROR";

export interface GitHubToolError {
  ok: false;
  code: GitHubToolErrorCode;
  message: string;
  retryable: boolean;
}

export type GitHubToolResult<T> = { ok: true; data: T } | GitHubToolError;

export interface RepoTreeResult {
  commitSha: string;
  totalEntries: number;
  truncatedByGitHub: boolean;
  /** Complete server-side set of blob paths at pinned commitSha. */
  authoritativePaths: Set<string>;
  /** Bounded path list safe to send in LLM context. */
  llmTreePreview: string[];
}

export interface ReadFileResult {
  path: string;
  rawContent: string;
  /** Content wrapped in explicit untrusted-data boundary for LLM prompts. */
  framedContent: string;
  originalChars: number;
  returnedChars: number;
  truncated: boolean;
  fromCache: boolean;
}

export interface WorkflowInfo {
  name: string;
  path: string;
  state: string;
}

export interface CommitInfo {
  sha: string;
  date: string;
  author: string;
  message: string;
}

export interface GitHubReadOnlyClient {
  getRepoMeta(
    owner: string,
    repo: string,
    signal?: AbortSignal
  ): Promise<GitHubToolResult<RepoIdentity>>;
  getRepoTree(
    owner: string,
    repo: string,
    commitSha: string,
    signal?: AbortSignal
  ): Promise<GitHubToolResult<RepoTreeResult>>;
  readFile(params: {
    owner: string;
    repo: string;
    commitSha: string;
    path: string;
    authoritativePaths: ReadonlySet<string>;
    maxChars?: number;
    signal?: AbortSignal;
  }): Promise<GitHubToolResult<ReadFileResult>>;
  listWorkflows(
    owner: string,
    repo: string,
    signal?: AbortSignal
  ): Promise<GitHubToolResult<WorkflowInfo[]>>;
  getRecentCommits(
    owner: string,
    repo: string,
    limit?: number,
    signal?: AbortSignal
  ): Promise<GitHubToolResult<CommitInfo[]>>;
}

const GITHUB_API_BASE = "https://api.github.com";
const LLM_TREE_PREVIEW_LIMIT = 2_000;

const BLOCKED_LOCKFILES = new Set([
  "pnpm-lock.yaml",
  "package-lock.json",
  "yarn.lock",
  "bun.lock",
  "bun.lockb",
  "poetry.lock",
  "cargo.lock",
  "gemfile.lock",
  "composer.lock",
  "uv.lock",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".bmp",
  ".avif",
  ".svgz",
  ".pdf",
  ".zip",
  ".tar",
  ".gz",
  ".tgz",
  ".7z",
  ".rar",
  ".wasm",
  ".woff",
  ".woff2",
  ".ttf",
  ".otf",
  ".eot",
  ".mp3",
  ".mp4",
  ".mov",
  ".webm",
  ".wav",
  ".ogg",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin",
  ".db",
  ".sqlite",
  ".sqlite3",
]);

export function isBinaryOrLockfilePath(normalizedPath: string): boolean {
  const lower = normalizedPath.toLowerCase();
  const base = lower.split("/").pop() ?? lower;
  if (BLOCKED_LOCKFILES.has(base)) {
    return true;
  }
  const dotIdx = base.lastIndexOf(".");
  if (dotIdx > 0) {
    const ext = base.slice(dotIdx);
    if (BINARY_EXTENSIONS.has(ext)) {
      return true;
    }
  }
  return false;
}

export function frameUntrustedRepoFile(
  normalizedPath: string,
  content: string,
  truncated: boolean
): string {
  const safePath = normalizedPath.replace(/"/g, "'");
  // Prevent untrusted file contents from prematurely closing the boundary tag
  const escapedContent = content.replace(
    /<\/\s*untrusted_repo_file/gi,
    "<\\/untrusted_repo_file"
  );
  return [
    `<untrusted_repo_file path="${safePath}" truncated="${truncated}">`,
    escapedContent,
    "</untrusted_repo_file>",
  ].join("\n");
}

/**
 * Sorts repository paths breadth-first (shallowest depth first, then alphabetically)
 * so root manifests, top-level configs, and workspace directories are never pushed
 * out of the LLM preview window by deep nested trees like docs/ or examples/.
 */
export function sortPathsBreadthFirst(paths: Iterable<string>): string[] {
  return Array.from(paths).sort((a, b) => {
    const depthDiff = a.split("/").length - b.split("/").length;
    if (depthDiff !== 0) return depthDiff;
    return a.localeCompare(b);
  });
}

function encodePathSegments(normalizedPath: string): string {
  return normalizedPath
    .split("/")
    .map((seg) => encodeURIComponent(seg))
    .join("/");
}

function mapHttpError(
  status: number,
  headers: Headers,
  context: string
): GitHubToolError {
  const remaining = headers.get("x-ratelimit-remaining");
  if (status === 404) {
    return {
      ok: false,
      code: "REPO_NOT_FOUND",
      message: `${context} not found or repository is private.`,
      retryable: false,
    };
  }
  if (status === 429 || (status === 403 && remaining === "0")) {
    return {
      ok: false,
      code: "RATE_LIMITED",
      message:
        "GitHub API rate limit exceeded. Configure GITHUB_READONLY_TOKEN or provide a GitHub token.",
      retryable: true,
    };
  }
  return {
    ok: false,
    code: "UPSTREAM_ERROR",
    message: `GitHub API returned HTTP ${status} for ${context}.`,
    retryable: status >= 500,
  };
}

export interface CreateGitHubClientOptions {
  token?: string | null;
  fetchImpl?: typeof fetch;
}

/**
 * Bounded LRU-style in-process cache keyed strictly by pinned commitSha so
 * immutable entries never go stale and memory stays capped in long-lived Node runtimes.
 */
export class BoundedCache<K, V> {
  private readonly store = new Map<K, V>();
  private readonly maxEntries: number;

  constructor(maxEntries: number) {
    this.maxEntries = Math.max(1, maxEntries);
  }

  get(key: K): V | undefined {
    const value = this.store.get(key);
    if (value !== undefined) {
      this.store.delete(key);
      this.store.set(key, value);
    }
    return value;
  }

  set(key: K, value: V): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey !== undefined) {
        this.store.delete(oldestKey);
      }
    }
    this.store.set(key, value);
  }

  get size(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }
}

const MAX_TREE_CACHE_ENTRIES = 50;
const MAX_FILE_CACHE_ENTRIES = 500;

interface CachedFileEntry {
  /** Content already capped at MAX_CHARS_PER_FILE to keep process memory bounded. */
  content: string;
  originalChars: number;
}

const treeCache = new BoundedCache<string, RepoTreeResult>(
  MAX_TREE_CACHE_ENTRIES
);
const fileCache = new BoundedCache<string, CachedFileEntry>(
  MAX_FILE_CACHE_ENTRIES
);

export function clearGitHubClientCaches(): void {
  treeCache.clear();
  fileCache.clear();
}

export function createGitHubReadOnlyClient(
  options: CreateGitHubClientOptions = {}
): GitHubReadOnlyClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const token = options.token?.trim() || undefined;

  async function requestJson<T>(
    endpoint: string,
    context: string,
    signal?: AbortSignal
  ): Promise<GitHubToolResult<T>> {
    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "repo-xray-agent",
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let response: Response;
    try {
      response = await fetchImpl(`${GITHUB_API_BASE}${endpoint}`, {
        method: "GET",
        headers,
        signal,
      });
    } catch (err) {
      if (signal?.aborted) {
        throw err;
      }
      return {
        ok: false,
        code: "UPSTREAM_ERROR",
        message: `Network error contacting GitHub API for ${context}.`,
        retryable: true,
      };
    }

    if (!response.ok) {
      return mapHttpError(response.status, response.headers, context);
    }

    const data = (await response.json()) as T;
    return { ok: true, data };
  }

  return {
    async getRepoMeta(owner, repo, signal) {
      const repoRes = await requestJson<{
        name: string;
        owner: { login: string };
        default_branch: string;
        html_url: string;
        description: string | null;
        language: string | null;
        private?: boolean;
        visibility?: string;
      }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`,
        `${owner}/${repo}`,
        signal
      );

      if (!repoRes.ok) {
        return repoRes;
      }

      if (
        repoRes.data.private === true ||
        (repoRes.data.visibility && repoRes.data.visibility !== "public")
      ) {
        return {
          ok: false,
          code: "PRIVATE_REPO_FORBIDDEN",
          message: "Only public GitHub repositories are supported.",
          retryable: false,
        };
      }

      const defaultBranch = repoRes.data.default_branch;
      const commitRes = await requestJson<{ sha: string }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits/${encodeURIComponent(defaultBranch)}`,
        `${owner}/${repo}@${defaultBranch}`,
        signal
      );

      if (!commitRes.ok) {
        return commitRes;
      }

      return {
        ok: true,
        data: {
          owner: repoRes.data.owner.login,
          name: repoRes.data.name,
          defaultBranch,
          commitSha: commitRes.data.sha,
          htmlUrl: repoRes.data.html_url,
          description: repoRes.data.description,
          primaryLanguage: repoRes.data.language,
          totalTreeEntries: 0,
        },
      };
    },

    async getRepoTree(owner, repo, commitSha, signal) {
      const cacheKey = `${owner}/${repo}@${commitSha}`;
      const cached = treeCache.get(cacheKey);
      if (cached) {
        return {
          ok: true,
          data: {
            ...cached,
            authoritativePaths: new Set(cached.authoritativePaths),
            llmTreePreview: [...cached.llmTreePreview],
          },
        };
      }

      const res = await requestJson<{
        sha: string;
        truncated?: boolean;
        tree: Array<{ path?: string; type?: string }>;
      }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/git/trees/${encodeURIComponent(commitSha)}?recursive=1`,
        `${owner}/${repo} tree`,
        signal
      );

      if (!res.ok) {
        return res;
      }

      const authoritativePaths = new Set<string>();
      for (const entry of res.data.tree) {
        if (entry.type === "blob" && entry.path) {
          authoritativePaths.add(normalizeRepoPath(entry.path));
        }
      }

      const allPaths = sortPathsBreadthFirst(authoritativePaths);
      const result: RepoTreeResult = {
        commitSha,
        totalEntries: allPaths.length,
        truncatedByGitHub: Boolean(res.data.truncated),
        authoritativePaths,
        llmTreePreview: allPaths.slice(0, LLM_TREE_PREVIEW_LIMIT),
      };

      treeCache.set(cacheKey, result);
      return {
        ok: true,
        data: {
          ...result,
          authoritativePaths: new Set(result.authoritativePaths),
          llmTreePreview: [...result.llmTreePreview],
        },
      };
    },

    async readFile({
      owner,
      repo,
      commitSha,
      path,
      authoritativePaths,
      maxChars = MAX_CHARS_PER_FILE,
      signal,
    }) {
      const normalized = normalizeRepoPath(path);
      if (!normalized || !authoritativePaths.has(normalized)) {
        return {
          ok: false,
          code: "PATH_NOT_IN_TREE",
          message: `Path "${path}" does not exist in the pinned repository tree.`,
          retryable: false,
        };
      }

      if (isBinaryOrLockfilePath(normalized)) {
        return {
          ok: false,
          code: "BINARY_OR_LOCKFILE",
          message: `Skipped "${normalized}": binary assets and lockfiles are excluded to preserve file-read budget.`,
          retryable: false,
        };
      }

      const safeCap = Math.min(Math.max(1, maxChars), MAX_CHARS_PER_FILE);
      const cacheKey = `public:${owner}/${repo}@${commitSha}:${normalized}`;
      let cachedEntry = fileCache.get(cacheKey);
      let fromCache = true;

      if (cachedEntry === undefined) {
        fromCache = false;
        const res = await requestJson<{
          type?: string;
          size?: number;
          encoding?: string;
          content?: string;
        }>(
          `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${encodePathSegments(normalized)}?ref=${encodeURIComponent(commitSha)}`,
          normalized,
          signal
        );

        if (!res.ok) {
          return res;
        }

        if (res.data.type !== "file" || typeof res.data.content !== "string") {
          return {
            ok: false,
            code: "BINARY_OR_LOCKFILE",
            message: `"${normalized}" is not a readable text file.`,
            retryable: false,
          };
        }

        if (
          (res.data.size ?? 0) > 1_000_000 &&
          res.data.content.trim().length === 0
        ) {
          return {
            ok: false,
            code: "FILE_TOO_LARGE",
            message: `Skipped "${normalized}": exceeds GitHub Contents API 1MB inline limit.`,
            retryable: false,
          };
        }

        const rawBuf =
          res.data.encoding === "base64"
            ? Buffer.from(res.data.content.replace(/\n/g, ""), "base64")
            : Buffer.from(res.data.content, "utf8");

        if (rawBuf.includes(0)) {
          return {
            ok: false,
            code: "BINARY_OR_LOCKFILE",
            message: `Skipped "${normalized}": binary null bytes detected.`,
            retryable: false,
          };
        }

        const decoded = rawBuf.toString("utf8");
        cachedEntry = {
          content:
            decoded.length > MAX_CHARS_PER_FILE
              ? decoded.slice(0, MAX_CHARS_PER_FILE)
              : decoded,
          originalChars: decoded.length,
        };
        fileCache.set(cacheKey, cachedEntry);
      }

      const originalChars = cachedEntry.originalChars;
      const truncated = originalChars > safeCap;
      const rawContent =
        cachedEntry.content.length > safeCap
          ? cachedEntry.content.slice(0, safeCap)
          : cachedEntry.content;

      return {
        ok: true,
        data: {
          path: normalized,
          rawContent,
          framedContent: frameUntrustedRepoFile(
            normalized,
            rawContent,
            truncated
          ),
          originalChars,
          returnedChars: rawContent.length,
          truncated,
          fromCache,
        },
      };
    },

    async listWorkflows(owner, repo, signal) {
      const res = await requestJson<{
        workflows?: Array<{ name: string; path: string; state: string }>;
      }>(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/actions/workflows`,
        `${owner}/${repo} workflows`,
        signal
      );

      if (!res.ok) {
        return res;
      }

      const workflows = (res.data.workflows ?? []).map((w) => ({
        name: w.name,
        path: normalizeRepoPath(w.path),
        state: w.state,
      }));

      return { ok: true, data: workflows };
    },

    async getRecentCommits(owner, repo, limit = 10, signal) {
      const safeLimit = Math.min(Math.max(1, Math.floor(limit)), 10);
      const res = await requestJson<
        Array<{
          sha: string;
          commit: {
            message: string;
            author?: { name?: string; date?: string } | null;
          };
          author?: { login?: string } | null;
        }>
      >(
        `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/commits?per_page=${safeLimit}`,
        `${owner}/${repo} commits`,
        signal
      );

      if (!res.ok) {
        return res;
      }

      const commits: CommitInfo[] = res.data.map((item) => ({
        sha: item.sha.slice(0, 7),
        date: item.commit.author?.date ?? "",
        author: item.author?.login ?? item.commit.author?.name ?? "unknown",
        message: item.commit.message.split("\n")[0] ?? "",
      }));

      return { ok: true, data: commits };
    },
  };
}
