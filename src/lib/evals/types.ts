import { z } from "zod";
import {
  BudgetPresetSchema,
  RunPhaseSchema,
  TerminationReasonSchema,
} from "@/lib/contracts";

export const EvalBenchmarkCaseSchema = z.object({
  id: z.string().min(1),
  repoUrl: z.string().url(),
  label: z.string().min(1),
  category: z.string().min(1),
  budgetPreset: BudgetPresetSchema,
  expectedPhase: z.enum(["completed", "budget_exhausted"]),
  purpose: z.string().min(1),
});
export type EvalBenchmarkCase = z.infer<typeof EvalBenchmarkCaseSchema>;

export const EvalBenchmarkManifestSchema = z.object({
  version: z.string().min(1),
  cases: z.array(EvalBenchmarkCaseSchema).min(1),
});
export type EvalBenchmarkManifest = z.infer<typeof EvalBenchmarkManifestSchema>;

export const EvalRepoResultSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  repoUrl: z.string().url(),
  category: z.string().min(1),
  commitSha: z.string().min(7),
  budgetPreset: BudgetPresetSchema,
  expectedPhase: z.enum(["completed", "budget_exhausted"]),
  actualPhase: RunPhaseSchema,
  terminationReason: TerminationReasonSchema.nullable(),
  cardsSubmitted: z.number().int().min(0).max(4),
  verifiedCards: z.number().int().min(0).max(4),
  partialCards: z.number().int().min(0).max(4),
  totalCitations: z.number().int().nonnegative(),
  validCitations: z.number().int().nonnegative(),
  zeroHallucinatedPathRate: z.number().min(0).max(1),
  totalFindings: z.number().int().nonnegative(),
  fileBackedFindings: z.number().int().nonnegative(),
  fileBackedGroundingRate: z.number().min(0).max(1),
  budgetCompliant: z.boolean(),
  filesRead: z.number().int().nonnegative(),
  maxFiles: z.number().int().positive(),
  stepsUsed: z.number().int().nonnegative(),
  maxSteps: z.number().int().positive(),
  verifierRejections: z.number().int().nonnegative(),
  durationMs: z.number().nonnegative(),
  timeToFirstCardMs: z.number().nonnegative().nullable(),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  estimatedCostUsd: z.number().nonnegative().nullable(),
  keyGaps: z.array(z.string()),
  errorMessage: z.string().nullable(),
});
export type EvalRepoResult = z.infer<typeof EvalRepoResultSchema>;

export const EvalSummarySchema = z.object({
  totalRepos: z.number().int().nonnegative(),
  passedExpectedPhaseCount: z.number().int().nonnegative(),
  zeroHallucinatedPathRate: z.number().min(0).max(1),
  avgFileBackedGroundingRate: z.number().min(0).max(1),
  budgetComplianceRate: z.number().min(0).max(1),
  totalVerifierRejections: z.number().int().nonnegative(),
  avgDurationMs: z.number().nonnegative(),
  avgTimeToFirstCardMs: z.number().nonnegative().nullable(),
  avgFilesRead: z.number().nonnegative(),
  totalInputTokens: z.number().int().nonnegative(),
  totalOutputTokens: z.number().int().nonnegative(),
  totalEstimatedCostUsd: z.number().nonnegative().nullable(),
});
export type EvalSummary = z.infer<typeof EvalSummarySchema>;

export const EvalReportSchema = z.object({
  kind: z.enum(["live", "sample"]),
  generatedAt: z.string().min(1),
  modelId: z.string().min(1),
  notes: z.string().optional(),
  summary: EvalSummarySchema,
  results: z.array(EvalRepoResultSchema),
});
export type EvalReport = z.infer<typeof EvalReportSchema>;
