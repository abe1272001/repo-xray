import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createOpenAI } from "@ai-sdk/openai";
import { generateText, tool, type LanguageModel, type ModelMessage } from "ai";
import { z } from "zod";
import {
  AuditCardDraftSchema,
  ByokProviderSchema,
  type ByokProvider,
} from "@/lib/contracts";

export interface ByokConfig {
  provider: ByokProvider;
  apiKey: string;
  model: string;
}

export const FALLBACK_BYOK_MODELS: Record<ByokProvider, string> = {
  anthropic: "claude-sonnet-5-6",
  openai: "gpt-6.1-terra",
  google: "gemini-4-hydrogen",
};

const PROVIDER_DEFAULT_MODEL_ENV: Record<ByokProvider, string> = {
  anthropic: "DEFAULT_ANTHROPIC_MODEL",
  openai: "DEFAULT_OPENAI_MODEL",
  google: "DEFAULT_GOOGLE_MODEL",
};

export function getDefaultModelForProvider(
  provider: ByokProvider,
  env: Record<string, string | undefined> = process.env
): string {
  const envKey = PROVIDER_DEFAULT_MODEL_ENV[provider];
  const configured = env[envKey]?.trim();
  return configured || FALLBACK_BYOK_MODELS[provider];
}

/**
 * Optional reference USD pricing per 1M tokens matched by model prefix (verified 2027-01).
 * Unknown/newer model IDs intentionally return null instead of guessing.
 */
const MODEL_PREFIX_PRICING: ReadonlyArray<{
  prefix: string;
  inputPerMillion: number;
  outputPerMillion: number;
}> = [
  // Anthropic (Claude 5 series)
  { prefix: "claude-fable-5-2", inputPerMillion: 8.0, outputPerMillion: 40.0 },
  { prefix: "claude-opus-5-6", inputPerMillion: 4.0, outputPerMillion: 20.0 },
  { prefix: "claude-sonnet-5-6", inputPerMillion: 2.0, outputPerMillion: 10.0 },
  { prefix: "claude-haiku-5-5", inputPerMillion: 0.1, outputPerMillion: 0.5 },
  // OpenAI (GPT-6 series)
  { prefix: "gpt-6.3-astra", inputPerMillion: 8.0, outputPerMillion: 40.0 },
  { prefix: "gpt-6.2-sol", inputPerMillion: 2.0, outputPerMillion: 10.0 },
  { prefix: "gpt-6.1-terra", inputPerMillion: 1.0, outputPerMillion: 5.0 },
  { prefix: "gpt-6-luna", inputPerMillion: 0.1, outputPerMillion: 0.5 },
  // Google (Gemini 4 & 3.x series)
  { prefix: "gemini-4-carbon", inputPerMillion: 4.0, outputPerMillion: 20.0 },
  { prefix: "gemini-4-argon", inputPerMillion: 4.0, outputPerMillion: 20.0 },
  { prefix: "gemini-4-neon", inputPerMillion: 3.0, outputPerMillion: 15.0 },
  { prefix: "gemini-4-hydrogen", inputPerMillion: 1.5, outputPerMillion: 7.5 },
  { prefix: "gemini-3.8-flash", inputPerMillion: 1.5, outputPerMillion: 7.5 },
  { prefix: "gemini-3.6-flash", inputPerMillion: 1.5, outputPerMillion: 7.5 },
  { prefix: "gemini-3.5-flash-lite", inputPerMillion: 0.3, outputPerMillion: 2.5 },
  { prefix: "gemini-3.1-pro-preview", inputPerMillion: 2.0, outputPerMillion: 12.0 },
];

export function estimateStepCostUsd(
  model: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  const normalized = model.trim().toLowerCase();
  const match = MODEL_PREFIX_PRICING.find((entry) =>
    normalized.startsWith(entry.prefix)
  );
  if (!match) {
    return null;
  }
  return (
    (inputTokens * match.inputPerMillion +
      outputTokens * match.outputPerMillion) /
    1_000_000
  );
}

/**
 * Extracts BYOK credentials exclusively from HTTP headers.
 * Never reads or writes credentials in agent.state, RunAgentInput, or logs.
 */
export function extractByokConfigFromHeaders(
  headers: Headers,
  env: Record<string, string | undefined> = process.env
): ByokConfig | null {
  const rawProvider = headers.get("x-byok-provider")?.trim().toLowerCase();
  const apiKey = headers.get("x-byok-key")?.trim();
  const rawModel = headers.get("x-byok-model")?.trim();

  if (!rawProvider || !apiKey) {
    return null;
  }

  const parsedProvider = ByokProviderSchema.safeParse(rawProvider);
  if (!parsedProvider.success) {
    return null;
  }

  return {
    provider: parsedProvider.data,
    apiKey,
    model: rawModel || getDefaultModelForProvider(parsedProvider.data, env),
  };
}

export function redactSecrets(
  message: string,
  secrets: Array<string | undefined>
): string {
  let result = message;
  for (const secret of secrets) {
    if (secret && secret.length >= 6) {
      result = result.split(secret).join("[REDACTED]");
    }
  }
  return result;
}

export interface AgentToolCallRequest {
  toolCallId: string;
  toolName: "readFile" | "listWorkflows" | "getRecentCommits" | "submitAuditCard";
  input: unknown;
}

export interface InspectStepResponse {
  modelId: string;
  toolCalls: AgentToolCallRequest[];
  text: string;
  inputTokens: number;
  outputTokens: number;
  estimatedCostUsd: number | null;
}

export interface InspectStepModel {
  readonly modelId: string;
  invokeStep(params: {
    system: string;
    messages: ModelMessage[];
    allowReadTools: boolean;
    signal?: AbortSignal;
  }): Promise<InspectStepResponse>;
}

const ReadFileInputSchema = z.object({
  path: z
    .string()
    .min(1)
    .describe("Exact repository file path copied from the tree index."),
});

const ListWorkflowsInputSchema = z.object({});

const GetRecentCommitsInputSchema = z.object({
  limit: z
    .number()
    .int()
    .min(1)
    .max(10)
    .default(5)
    .describe("Number of recent commits to fetch (max 10)."),
});

function buildLanguageModel(config: ByokConfig): LanguageModel {
  switch (config.provider) {
    case "anthropic": {
      const anthropic = createAnthropic({ apiKey: config.apiKey });
      return anthropic(config.model);
    }
    case "openai": {
      const openai = createOpenAI({ apiKey: config.apiKey });
      return openai(config.model);
    }
    case "google": {
      const google = createGoogleGenerativeAI({ apiKey: config.apiKey });
      return google(config.model);
    }
  }
}

export function createAiSdkStepModel(config: ByokConfig): InspectStepModel {
  const model = buildLanguageModel(config);

  const readTools = {
    readFile: tool({
      description:
        "Read a single text file from the pinned GitHub repository commit. Multiple readFile calls in one turn run concurrently.",
      inputSchema: ReadFileInputSchema,
    }),
    listWorkflows: tool({
      description: "List GitHub Actions workflows configured in the repository.",
      inputSchema: ListWorkflowsInputSchema,
    }),
    getRecentCommits: tool({
      description: "Fetch up to 10 recent commits on the default branch.",
      inputSchema: GetRecentCommitsInputSchema,
    }),
  };

  const submitTool = {
    submitAuditCard: tool({
      description:
        "Submit a structured audit card for one of the 4 dimensions (architecture, dependencies, docs_config, testing_ci). Every cited path must exist verbatim in the repository tree.",
      inputSchema: AuditCardDraftSchema,
    }),
  };

  return {
    modelId: `${config.provider}/${config.model}`,

    async invokeStep({ system, messages, allowReadTools, signal }) {
      const tools = allowReadTools ? { ...readTools, ...submitTool } : submitTool;

      const result = await generateText({
        model,
        system,
        messages,
        tools,
        abortSignal: signal,
      });

      const inputTokens = result.usage.inputTokens ?? 0;
      const outputTokens = result.usage.outputTokens ?? 0;

      const toolCalls: AgentToolCallRequest[] = [];
      for (const tc of result.toolCalls) {
        if (
          tc.toolName === "readFile" ||
          tc.toolName === "listWorkflows" ||
          tc.toolName === "getRecentCommits" ||
          tc.toolName === "submitAuditCard"
        ) {
          toolCalls.push({
            toolCallId: tc.toolCallId,
            toolName: tc.toolName,
            input: tc.input,
          });
        }
      }

      return {
        modelId: `${config.provider}/${config.model}`,
        toolCalls,
        text: result.text,
        inputTokens,
        outputTokens,
        estimatedCostUsd: estimateStepCostUsd(
          config.model,
          inputTokens,
          outputTokens
        ),
      };
    },
  };
}
