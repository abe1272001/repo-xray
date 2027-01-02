import {
  INSPECTION_DIMENSIONS,
  type AuditCard,
  type BudgetState,
  type InspectionDimension,
  type RunPhase,
  type TerminationReason,
} from "@/lib/contracts";
import type {
  EvalBenchmarkCase,
  EvalRepoResult,
  EvalSummary,
} from "@/lib/evals/types";

export interface ScoreRepoRunInput {
  benchmark: EvalBenchmarkCase;
  commitSha: string;
  authoritativePaths: ReadonlySet<string>;
  phase: RunPhase;
  terminationReason: TerminationReason | null;
  cards: Partial<Record<InspectionDimension, AuditCard>>;
  budget: BudgetState;
  durationMs: number;
  timeToFirstCardMs: number | null;
  errorMessage?: string | null;
}

export function scoreRepoRun(input: ScoreRepoRunInput): EvalRepoResult {
  const {
    benchmark,
    commitSha,
    authoritativePaths,
    phase,
    terminationReason,
    cards,
    budget,
    durationMs,
    timeToFirstCardMs,
    errorMessage = null,
  } = input;

  let cardsSubmitted = 0;
  let verifiedCards = 0;
  let partialCards = 0;
  let totalCitations = 0;
  let validCitations = 0;
  let totalFindings = 0;
  let fileBackedFindings = 0;
  const keyGaps: string[] = [];

  for (const dim of INSPECTION_DIMENSIONS) {
    const card = cards[dim];
    if (!card) continue;
    cardsSubmitted += 1;
    if (card.status === "verified") verifiedCards += 1;
    if (card.status === "partial") partialCards += 1;

    for (const finding of card.findings) {
      totalFindings += 1;
      let hasReadFileRef = false;
      for (const ev of finding.evidence) {
        totalCitations += 1;
        if (authoritativePaths.has(ev.path)) {
          validCitations += 1;
        }
        if (ev.verifiedBy === "readFile" || ev.verifiedBy === "workflow") {
          hasReadFileRef = true;
        }
      }
      if (hasReadFileRef) {
        fileBackedFindings += 1;
      }
    }

    for (const gap of card.gaps.slice(0, 2)) {
      if (keyGaps.length < 4) {
        keyGaps.push(gap);
      }
    }
  }

  const zeroHallucinatedPathRate =
    totalCitations === 0 ? 0 : validCitations / totalCitations;
  const fileBackedGroundingRate =
    totalFindings === 0 ? 0 : fileBackedFindings / totalFindings;

  const budgetCompliant =
    budget.filesRead <= budget.maxFiles &&
    budget.stepsUsed <= budget.maxSteps &&
    budget.charsRead <= budget.maxCharsTotal;

  return {
    id: benchmark.id,
    label: benchmark.label,
    repoUrl: benchmark.repoUrl,
    category: benchmark.category,
    commitSha,
    budgetPreset: benchmark.budgetPreset,
    expectedPhase: benchmark.expectedPhase,
    actualPhase: phase,
    terminationReason,
    cardsSubmitted,
    verifiedCards,
    partialCards,
    totalCitations,
    validCitations,
    zeroHallucinatedPathRate,
    totalFindings,
    fileBackedFindings,
    fileBackedGroundingRate,
    budgetCompliant,
    filesRead: budget.filesRead,
    maxFiles: budget.maxFiles,
    stepsUsed: budget.stepsUsed,
    maxSteps: budget.maxSteps,
    verifierRejections: budget.verifierRejections,
    durationMs: Math.round(durationMs),
    timeToFirstCardMs:
      timeToFirstCardMs === null ? null : Math.round(timeToFirstCardMs),
    inputTokens: budget.inputTokens,
    outputTokens: budget.outputTokens,
    estimatedCostUsd: budget.estimatedCostUsd,
    keyGaps,
    errorMessage,
  };
}

export function summarizeEvalResults(results: EvalRepoResult[]): EvalSummary {
  const totalRepos = results.length;
  if (totalRepos === 0) {
    return {
      totalRepos: 0,
      passedExpectedPhaseCount: 0,
      zeroHallucinatedPathRate: 0,
      avgFileBackedGroundingRate: 0,
      budgetComplianceRate: 1,
      totalVerifierRejections: 0,
      avgDurationMs: 0,
      avgTimeToFirstCardMs: null,
      avgFilesRead: 0,
      totalInputTokens: 0,
      totalOutputTokens: 0,
      totalEstimatedCostUsd: null,
    };
  }

  let passedExpectedPhaseCount = 0;
  let totalCitations = 0;
  let validCitations = 0;
  let groundingSum = 0;
  let compliantCount = 0;
  let totalVerifierRejections = 0;
  let durationSum = 0;
  let ttfcSum = 0;
  let ttfcCount = 0;
  let filesReadSum = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let costSum: number | null = 0;

  for (const r of results) {
    if (r.actualPhase === r.expectedPhase) {
      passedExpectedPhaseCount += 1;
    }
    totalCitations += r.totalCitations;
    validCitations += r.validCitations;
    groundingSum += r.fileBackedGroundingRate;
    if (r.budgetCompliant) compliantCount += 1;
    totalVerifierRejections += r.verifierRejections;
    durationSum += r.durationMs;
    if (r.timeToFirstCardMs !== null) {
      ttfcSum += r.timeToFirstCardMs;
      ttfcCount += 1;
    }
    filesReadSum += r.filesRead;
    totalInputTokens += r.inputTokens;
    totalOutputTokens += r.outputTokens;
    if (r.estimatedCostUsd === null || costSum === null) {
      costSum = null;
    } else {
      costSum += r.estimatedCostUsd;
    }
  }

  return {
    totalRepos,
    passedExpectedPhaseCount,
    zeroHallucinatedPathRate:
      totalCitations === 0 ? 0 : validCitations / totalCitations,
    avgFileBackedGroundingRate: groundingSum / totalRepos,
    budgetComplianceRate: compliantCount / totalRepos,
    totalVerifierRejections,
    avgDurationMs: Math.round(durationSum / totalRepos),
    avgTimeToFirstCardMs: ttfcCount > 0 ? Math.round(ttfcSum / ttfcCount) : null,
    avgFilesRead: Math.round((filesReadSum / totalRepos) * 10) / 10,
    totalInputTokens,
    totalOutputTokens,
    totalEstimatedCostUsd:
      costSum === null ? null : Math.round(costSum * 10000) / 10000,
  };
}
