import { z } from "zod";

export const MAX_FILES_HARD_CEILING = 20;
export const MAX_STEPS_HARD_CEILING = 20;
export const MAX_CHARS_PER_FILE = 16_000;
export const MAX_CHARS_TOTAL_HARD_CEILING = 180_000;

export const BudgetPresetSchema = z.enum(["quick", "standard", "deep"]);
export type BudgetPreset = z.infer<typeof BudgetPresetSchema>;

export interface BudgetPresetConfig {
  id: BudgetPreset;
  label: string;
  maxFiles: number;
  maxSteps: number;
  maxCharsTotal: number;
  maxCharsPerFile: number;
}

export const BUDGET_PRESETS: Record<BudgetPreset, BudgetPresetConfig> = {
  quick: {
    id: "quick",
    label: "Quick (8 files)",
    maxFiles: 8,
    maxSteps: 10,
    maxCharsTotal: 80_000,
    maxCharsPerFile: MAX_CHARS_PER_FILE,
  },
  standard: {
    id: "standard",
    label: "Standard (12 files)",
    maxFiles: 12,
    maxSteps: 14,
    maxCharsTotal: 120_000,
    maxCharsPerFile: MAX_CHARS_PER_FILE,
  },
  deep: {
    id: "deep",
    label: "Deep (20 files)",
    maxFiles: 20,
    maxSteps: 20,
    maxCharsTotal: 180_000,
    maxCharsPerFile: MAX_CHARS_PER_FILE,
  },
};

export const RunPhaseSchema = z.enum([
  "idle",
  "scanning",
  "inspecting",
  "completed",
  "budget_exhausted",
  "cancelled",
  "error",
]);
export type RunPhase = z.infer<typeof RunPhaseSchema>;

export const InspectionDimensionSchema = z.enum([
  "architecture",
  "dependencies",
  "docs_config",
  "testing_ci",
]);
export type InspectionDimension = z.infer<typeof InspectionDimensionSchema>;

export const INSPECTION_DIMENSIONS: readonly InspectionDimension[] = [
  "architecture",
  "dependencies",
  "docs_config",
  "testing_ci",
] as const;

export const TerminationReasonSchema = z.enum([
  "completed",
  "budget_files_exhausted",
  "budget_steps_exhausted",
  "budget_chars_exhausted",
  "budget_time_exhausted",
  "stalled",
  "cancelled",
  "error",
]);
export type TerminationReason = z.infer<typeof TerminationReasonSchema>;

export const ByokProviderSchema = z.enum(["anthropic", "openai", "google"]);
export type ByokProvider = z.infer<typeof ByokProviderSchema>;

export const RepoIdentitySchema = z.object({
  owner: z.string().min(1),
  name: z.string().min(1),
  defaultBranch: z.string().min(1),
  commitSha: z.string().min(7),
  htmlUrl: z.string().url(),
  description: z.string().nullable(),
  primaryLanguage: z.string().nullable(),
  totalTreeEntries: z.number().int().nonnegative(),
});
export type RepoIdentity = z.infer<typeof RepoIdentitySchema>;

export const EvidenceProvenanceSchema = z.enum(["tree", "readFile", "workflow"]);
export type EvidenceProvenance = z.infer<typeof EvidenceProvenanceSchema>;

export const EvidenceRefSchema = z.object({
  path: z.string().min(1),
  lineStart: z.number().int().positive().optional(),
  lineEnd: z.number().int().positive().optional(),
  githubUrl: z.string().url(),
  verifiedBy: EvidenceProvenanceSchema,
});
export type EvidenceRef = z.infer<typeof EvidenceRefSchema>;

export const EvidenceDraftSchema = z.object({
  path: z.string().min(1),
  lineStart: z.number().int().positive().optional(),
  lineEnd: z.number().int().positive().optional(),
});
export type EvidenceDraft = z.infer<typeof EvidenceDraftSchema>;

export const AuditFindingSchema = z.object({
  claim: z.string().min(1),
  evidence: z.array(EvidenceRefSchema).min(1),
  confidence: z.enum(["verified", "inferred"]),
});
export type AuditFinding = z.infer<typeof AuditFindingSchema>;

export const AuditFindingDraftSchema = z.object({
  claim: z.string().min(1),
  evidence: z.array(EvidenceDraftSchema).min(1),
  confidence: z.enum(["verified", "inferred"]).default("verified"),
});
export type AuditFindingDraft = z.infer<typeof AuditFindingDraftSchema>;

export const AuditCardSchema = z.object({
  dimension: InspectionDimensionSchema,
  title: z.string().min(1),
  status: z.enum(["pending", "verified", "partial"]),
  severity: z.enum(["healthy", "watch", "risk"]),
  headline: z.string().min(1),
  findings: z.array(AuditFindingSchema),
  gaps: z.array(z.string()),
});
export type AuditCard = z.infer<typeof AuditCardSchema>;

export const AuditCardDraftSchema = z.object({
  dimension: InspectionDimensionSchema,
  title: z.string().min(1),
  status: z.enum(["verified", "partial"]).default("verified"),
  severity: z.enum(["healthy", "watch", "risk"]),
  headline: z.string().min(1),
  findings: z.array(AuditFindingDraftSchema).min(1),
  gaps: z.array(z.string()).default([]),
});
export type AuditCardDraft = z.infer<typeof AuditCardDraftSchema>;

export const BudgetStateSchema = z.object({
  preset: BudgetPresetSchema,
  filesRead: z.number().int().nonnegative(),
  maxFiles: z.number().int().min(1).max(MAX_FILES_HARD_CEILING),
  charsRead: z.number().int().nonnegative(),
  maxCharsTotal: z.number().int().min(1).max(MAX_CHARS_TOTAL_HARD_CEILING),
  maxCharsPerFile: z.number().int().min(1).max(MAX_CHARS_PER_FILE),
  stepsUsed: z.number().int().nonnegative(),
  maxSteps: z.number().int().min(1).max(MAX_STEPS_HARD_CEILING),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nonnegative().nullable(),
  verifierRejections: z.number().int().nonnegative(),
});
export type BudgetState = z.infer<typeof BudgetStateSchema>;

export const InspectorStateSchema = z.object({
  phase: RunPhaseSchema,
  runSeq: z.number().int().nonnegative(),
  repo: RepoIdentitySchema.nullable(),
  cards: z.object({
    architecture: AuditCardSchema.optional(),
    dependencies: AuditCardSchema.optional(),
    docs_config: AuditCardSchema.optional(),
    testing_ci: AuditCardSchema.optional(),
  }),
  budget: BudgetStateSchema,
  terminationReason: TerminationReasonSchema.nullable(),
  errorMessage: z.string().nullable(),
});
export type InspectorState = z.infer<typeof InspectorStateSchema>;

export const XRayStepMetricsPayloadSchema = z.object({
  step: z.number().int().positive(),
  phase: z.enum(["inspect", "synthesize"]),
  durationMs: z.number().nonnegative(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nonnegative().nullable(),
  model: z.string().min(1),
});
export type XRayStepMetricsPayload = z.infer<typeof XRayStepMetricsPayloadSchema>;

export const XRayVerifierRejectPayloadSchema = z.object({
  step: z.number().int().positive(),
  dimension: InspectionDimensionSchema,
  invalidPaths: z.array(z.string().min(1)).min(1),
  action: z.enum(["retry_with_work_order", "dropped_claim"]),
  workOrder: z.string().min(1),
});
export type XRayVerifierRejectPayload = z.infer<
  typeof XRayVerifierRejectPayloadSchema
>;

export const ReportLocaleSchema = z.enum(["en", "zh-TW"]);
export type ReportLocale = z.infer<typeof ReportLocaleSchema>;

export const RunForwardedPropsSchema = z.object({
  repoUrl: z.string().min(1),
  budgetPreset: BudgetPresetSchema.default("standard"),
  locale: ReportLocaleSchema.default("en"),
});
export type RunForwardedProps = z.infer<typeof RunForwardedPropsSchema>;

export function createInitialBudget(
  preset: BudgetPreset = "standard"
): BudgetState {
  const cfg = BUDGET_PRESETS[preset];
  return {
    preset,
    filesRead: 0,
    maxFiles: Math.min(cfg.maxFiles, MAX_FILES_HARD_CEILING),
    charsRead: 0,
    maxCharsTotal: Math.min(cfg.maxCharsTotal, MAX_CHARS_TOTAL_HARD_CEILING),
    maxCharsPerFile: Math.min(cfg.maxCharsPerFile, MAX_CHARS_PER_FILE),
    stepsUsed: 0,
    maxSteps: Math.min(cfg.maxSteps, MAX_STEPS_HARD_CEILING),
    inputTokens: 0,
    outputTokens: 0,
    estimatedCostUsd: 0,
    verifierRejections: 0,
  };
}

export function createInitialInspectorState(
  preset: BudgetPreset = "standard",
  runSeq = 0
): InspectorState {
  return {
    phase: "idle",
    runSeq,
    repo: null,
    cards: {},
    budget: createInitialBudget(preset),
    terminationReason: null,
    errorMessage: null,
  };
}

const GITHUB_SLUG_SEGMENT = /^[A-Za-z0-9._-]+$/;

export interface ParsedGitHubRepo {
  owner: string;
  name: string;
  canonicalUrl: string;
}

export function parseGitHubRepoUrl(
  input: string
): { ok: true; repo: ParsedGitHubRepo } | { ok: false; error: string } {
  const trimmed = input.trim();
  if (!trimmed) {
    return { ok: false, error: "Repository URL cannot be empty." };
  }

  let pathname = trimmed;

  if (/^https?:\/\//i.test(trimmed)) {
    let url: URL;
    try {
      url = new URL(trimmed);
    } catch {
      return { ok: false, error: "Invalid URL format." };
    }
    const host = url.hostname.toLowerCase();
    if (host !== "github.com" && host !== "www.github.com") {
      return { ok: false, error: "Only public github.com repositories are supported." };
    }
    pathname = url.pathname;
  } else if (/^(www\.)?github\.com\//i.test(trimmed)) {
    pathname = trimmed.replace(/^(www\.)?github\.com\//i, "");
  } else if (trimmed.includes("://")) {
    return { ok: false, error: "Only https://github.com/owner/repo or owner/repo is supported." };
  }

  const segments = pathname
    .replace(/^\/+/, "")
    .replace(/\/+$/, "")
    .split("/")
    .filter(Boolean);

  if (segments.length < 2) {
    return { ok: false, error: "Expected owner/repo format (e.g. abe1272001/abe.dev)." };
  }

  const owner = segments[0];
  const name = segments[1].replace(/\.git$/i, "");

  if (
    owner === "." ||
    owner === ".." ||
    name === "." ||
    name === ".." ||
    !GITHUB_SLUG_SEGMENT.test(owner) ||
    !GITHUB_SLUG_SEGMENT.test(name)
  ) {
    return { ok: false, error: "Invalid GitHub owner or repository name." };
  }

  return {
    ok: true,
    repo: {
      owner,
      name,
      canonicalUrl: `https://github.com/${owner}/${name}`,
    },
  };
}
