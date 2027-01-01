import {
  AuditCardDraftSchema,
  type AuditCard,
  type AuditCardDraft,
  type EvidenceProvenance,
  type EvidenceRef,
  type InspectionDimension,
  type RepoIdentity,
} from "@/lib/contracts";

export interface PathVerificationContext {
  repo: Pick<RepoIdentity, "owner" | "name" | "commitSha">;
  authoritativePaths: ReadonlySet<string>;
  readFiles: ReadonlySet<string>;
  workflowPaths?: ReadonlySet<string>;
}

export interface VerifierWorkOrder {
  code: "HALLUCINATED_PATH" | "INVALID_CARD_SCHEMA";
  dimension?: InspectionDimension;
  invalidPaths: string[];
  action: string;
}

export type VerifyCardResult =
  | { ok: true; card: AuditCard }
  | { ok: false; workOrder: VerifierWorkOrder };

export function normalizeRepoPath(rawPath: string): string {
  return rawPath
    .trim()
    .replace(/\\/g, "/")
    .replace(/^(\.\/)+/, "")
    .replace(/^\/+/, "")
    .replace(/\/+$/, "");
}

export function buildGitHubBlobUrl(
  repo: Pick<RepoIdentity, "owner" | "name" | "commitSha">,
  normalizedPath: string,
  lineStart?: number,
  lineEnd?: number
): string {
  const encodedPath = normalizedPath
    .split("/")
    .map((segment) => encodeURIComponent(segment))
    .join("/");

  const base = `https://github.com/${encodeURIComponent(repo.owner)}/${encodeURIComponent(repo.name)}/blob/${encodeURIComponent(repo.commitSha)}/${encodedPath}`;

  if (lineStart && lineEnd && lineEnd >= lineStart) {
    return `${base}#L${lineStart}-L${lineEnd}`;
  }
  if (lineStart) {
    return `${base}#L${lineStart}`;
  }
  return base;
}

function resolveProvenance(
  normalizedPath: string,
  ctx: PathVerificationContext
): EvidenceProvenance {
  if (ctx.readFiles.has(normalizedPath)) {
    return "readFile";
  }
  if (
    ctx.workflowPaths?.has(normalizedPath) ||
    normalizedPath.startsWith(".github/workflows/")
  ) {
    return "workflow";
  }
  return "tree";
}

export function verifyAuditCardDraft(
  input: unknown,
  ctx: PathVerificationContext
): VerifyCardResult {
  const parsed = AuditCardDraftSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      workOrder: {
        code: "INVALID_CARD_SCHEMA",
        invalidPaths: [],
        action: `Fix card schema errors: ${parsed.error.issues
          .map((issue) => `${issue.path.join(".") || "root"}: ${issue.message}`)
          .join("; ")}`,
      },
    };
  }

  const draft: AuditCardDraft = parsed.data;
  const invalidPaths = new Set<string>();

  const verifiedFindings = draft.findings.map((finding) => {
    const verifiedEvidence: EvidenceRef[] = [];

    for (const ev of finding.evidence) {
      const normalized = normalizeRepoPath(ev.path);
      if (!normalized || !ctx.authoritativePaths.has(normalized)) {
        invalidPaths.add(ev.path);
        continue;
      }

      verifiedEvidence.push({
        path: normalized,
        ...(ev.lineStart !== undefined ? { lineStart: ev.lineStart } : {}),
        ...(ev.lineEnd !== undefined ? { lineEnd: ev.lineEnd } : {}),
        githubUrl: buildGitHubBlobUrl(
          ctx.repo,
          normalized,
          ev.lineStart,
          ev.lineEnd
        ),
        verifiedBy: resolveProvenance(normalized, ctx),
      });
    }

    return {
      claim: finding.claim,
      confidence: finding.confidence,
      evidence: verifiedEvidence,
    };
  });

  if (invalidPaths.size > 0) {
    const list = Array.from(invalidPaths);
    return {
      ok: false,
      workOrder: {
        code: "HALLUCINATED_PATH",
        dimension: draft.dimension,
        invalidPaths: list,
        action: `Paths not found in pinned repo tree (${list.join(", ")}). Cite exact paths returned by getRepoTree/readFile or remove the unsupported claim.`,
      },
    };
  }

  return {
    ok: true,
    card: {
      dimension: draft.dimension,
      title: draft.title,
      status: draft.status,
      severity: draft.severity,
      headline: draft.headline,
      findings: verifiedFindings,
      gaps: draft.gaps,
    },
  };
}
