import fs from "node:fs";
import path from "node:path";
import {
  ByokProviderSchema,
  createInitialBudget,
  parseGitHubRepoUrl,
  type ByokProvider,
} from "@/lib/contracts";
import { runInspectLoop } from "@/lib/agent/inspect-loop";
import { createAiSdkStepModel } from "@/lib/agent/llm-provider";
import { getModelCatalog, resolveModelId } from "@/lib/agent/model-catalog";
import { runScanBootstrap } from "@/lib/agent/scan-bootstrap";
import { scoreRepoRun, summarizeEvalResults } from "@/lib/evals/scorer";
import {
  EvalBenchmarkManifestSchema,
  EvalReportSchema,
  type EvalRepoResult,
} from "@/lib/evals/types";
import { createGitHubReadOnlyClient } from "@/lib/github/client";

const PROVIDER_KEY_ENV: Record<ByokProvider, string> = {
  google: "GOOGLE_GENERATIVE_AI_API_KEY",
  anthropic: "ANTHROPIC_API_KEY",
  openai: "OPENAI_API_KEY",
};

function loadLocalEnv(): void {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  try {
    process.loadEnvFile(envPath);
  } catch {
    // Ignore malformed optional .env.local lines
  }
}

function parseArgs(argv: string[]) {
  const args: {
    provider?: string;
    model?: string;
    only?: string;
    out: string;
  } = {
    out: path.resolve(process.cwd(), "src/lib/evals/latest-report.json"),
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    const next = argv[i + 1];
    if (token === "--provider" && next) {
      args.provider = next;
      i += 1;
    } else if (token === "--model" && next) {
      args.model = next;
      i += 1;
    } else if (token === "--only" && next) {
      args.only = next;
      i += 1;
    } else if (token === "--out" && next) {
      args.out = path.resolve(process.cwd(), next);
      i += 1;
    }
  }
  return args;
}

function detectProvider(explicit?: string): ByokProvider {
  if (explicit) {
    const parsed = ByokProviderSchema.safeParse(explicit.toLowerCase());
    if (!parsed.success) {
      throw new Error(
        `Invalid --provider "${explicit}". Expected google, anthropic, or openai.`
      );
    }
    return parsed.data;
  }

  for (const p of ["google", "anthropic", "openai"] as const) {
    if (process.env[PROVIDER_KEY_ENV[p]]?.trim()) {
      return p;
    }
  }

  throw new Error(
    "No LLM API key found. Set GOOGLE_GENERATIVE_AI_API_KEY, ANTHROPIC_API_KEY, or OPENAI_API_KEY in .env.local or your shell environment."
  );
}

async function main(): Promise<void> {
  loadLocalEnv();
  const cli = parseArgs(process.argv.slice(2));
  const provider = detectProvider(cli.provider);
  const apiKey = process.env[PROVIDER_KEY_ENV[provider]]?.trim();
  if (!apiKey) {
    throw new Error(
      `Missing ${PROVIDER_KEY_ENV[provider]} for provider "${provider}".`
    );
  }

  const manifestPath = path.resolve(process.cwd(), "evals/benchmarks.json");
  const rawManifest: unknown = JSON.parse(
    fs.readFileSync(manifestPath, "utf8")
  );
  const manifest = EvalBenchmarkManifestSchema.parse(rawManifest);

  const selectedCases = cli.only
    ? manifest.cases.filter((c) => c.id === cli.only)
    : manifest.cases;

  if (selectedCases.length === 0) {
    throw new Error(
      `No benchmark case matched --only "${cli.only}". Available: ${manifest.cases.map((c) => c.id).join(", ")}`
    );
  }

  const catalog = await getModelCatalog();
  const model = resolveModelId({
    provider,
    explicitModel: cli.model,
    catalog,
  });

  if (!model) {
    throw new Error(
      "Could not resolve model ID from models.dev catalog. Pass --model <id> explicitly."
    );
  }

  const stepModel = createAiSdkStepModel({ provider, apiKey, model }, catalog);
  const githubClient = createGitHubReadOnlyClient({
    token: process.env.GITHUB_READONLY_TOKEN,
  });

  console.log(
    `\nRunning Repo X-Ray Eval (${selectedCases.length} repo(s)) with ${stepModel.modelId}\n`
  );

  const results: EvalRepoResult[] = [];

  for (const benchmark of selectedCases) {
    const parsedRepo = parseGitHubRepoUrl(benchmark.repoUrl);
    if (!parsedRepo.ok) {
      throw new Error(`Invalid benchmark URL: ${benchmark.repoUrl}`);
    }

    const startMs = performance.now();
    let firstCardMs: number | null = null;
    process.stdout.write(
      `  -> ${benchmark.label} [${benchmark.budgetPreset}] ... `
    );

    const scanRes = await runScanBootstrap({
      owner: parsedRepo.repo.owner,
      repo: parsedRepo.repo.name,
      client: githubClient,
      initialBudget: createInitialBudget(benchmark.budgetPreset),
    });

    if (!scanRes.ok) {
      const durationMs = performance.now() - startMs;
      console.log(`ERROR (${scanRes.code})`);
      results.push(
        scoreRepoRun({
          benchmark,
          commitSha: "0000000",
          authoritativePaths: new Set(),
          phase: "error",
          terminationReason: "error",
          cards: {},
          budget: createInitialBudget(benchmark.budgetPreset),
          durationMs,
          timeToFirstCardMs: null,
          errorMessage: scanRes.message,
        })
      );
      continue;
    }

    try {
      const loopRes = await runInspectLoop({
        repo: scanRes.repo,
        tree: scanRes.tree,
        seedFiles: scanRes.seedFiles,
        readFiles: scanRes.readFiles,
        initialBudget: scanRes.budget,
        githubClient,
        model: stepModel,
        observer: {
          onToolCallStart() {},
          onToolCallResult() {},
          onStepMetrics() {},
          onVerifierReject() {},
          onCardVerified() {
            if (firstCardMs === null) {
              firstCardMs = performance.now() - startMs;
            }
          },
          onBudgetUpdate() {},
          onEnterSynthesize() {},
        },
      });

      const durationMs = performance.now() - startMs;
      const scored = scoreRepoRun({
        benchmark,
        commitSha: scanRes.repo.commitSha,
        authoritativePaths: scanRes.tree.authoritativePaths,
        phase: loopRes.phase,
        terminationReason: loopRes.terminationReason,
        cards: loopRes.cards,
        budget: loopRes.budget,
        durationMs,
        timeToFirstCardMs: firstCardMs,
      });
      results.push(scored);

      console.log(
        `${scored.actualPhase} | cards=${scored.cardsSubmitted}/4 | paths=${scored.validCitations}/${scored.totalCitations} | files=${scored.filesRead}/${scored.maxFiles} | ${(scored.durationMs / 1000).toFixed(1)}s`
      );
    } catch (err) {
      const durationMs = performance.now() - startMs;
      const msg = err instanceof Error ? err.message : "Unknown eval error";
      console.log(`ERROR (${msg.slice(0, 80)})`);
      results.push(
        scoreRepoRun({
          benchmark,
          commitSha: scanRes.repo.commitSha,
          authoritativePaths: scanRes.tree.authoritativePaths,
          phase: "error",
          terminationReason: "error",
          cards: {},
          budget: scanRes.budget,
          durationMs,
          timeToFirstCardMs: firstCardMs,
          errorMessage: msg,
        })
      );
    }
  }

  const report = EvalReportSchema.parse({
    kind: "live",
    generatedAt: new Date().toISOString(),
    modelId: stepModel.modelId,
    notes: cli.only
      ? `Single-repo live eval (--only ${cli.only})`
      : "Full 6-repo live benchmark run via pnpm eval",
    summary: summarizeEvalResults(results),
    results,
  });

  fs.mkdirSync(path.dirname(cli.out), { recursive: true });
  fs.writeFileSync(cli.out, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log(`\nSaved live eval report to ${cli.out}`);
  console.log(
    `Summary: Zero Hallucinated Path=${(report.summary.zeroHallucinatedPathRate * 100).toFixed(1)}% | Budget Compliance=${(report.summary.budgetComplianceRate * 100).toFixed(1)}% | Avg Latency=${(report.summary.avgDurationMs / 1000).toFixed(1)}s`
  );
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
