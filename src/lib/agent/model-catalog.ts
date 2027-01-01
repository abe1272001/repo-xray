import { z } from "zod";
import type { ByokProvider } from "@/lib/contracts";

export const DEFAULT_MODEL_CATALOG_URL = "https://models.dev/api.json";
const DEFAULT_CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const FETCH_TIMEOUT_MS = 5_000;

export interface ModelPricing {
  inputPerMillion: number;
  outputPerMillion: number;
  cacheReadPerMillion?: number;
}

export interface CatalogModel {
  id: string;
  name: string;
  provider: ByokProvider;
  releaseDate: string | null;
  contextWindow: number | null;
  pricing: ModelPricing | null;
}

export interface ModelCatalog {
  source: "models.dev" | "unavailable";
  fetchedAt: string | null;
  providers: Record<ByokProvider, CatalogModel[]>;
}

const RawModelEntrySchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1).optional(),
  release_date: z.string().optional(),
  tool_call: z.boolean().optional(),
  cost: z
    .object({
      input: z.number().nonnegative(),
      output: z.number().nonnegative(),
      cache_read: z.number().nonnegative().optional(),
    })
    .optional(),
  limit: z
    .object({
      context: z.number().positive().optional(),
    })
    .optional(),
});

const SUPPORTED_PROVIDERS: readonly ByokProvider[] = [
  "anthropic",
  "openai",
  "google",
];

function emptyProviders(): Record<ByokProvider, CatalogModel[]> {
  return {
    anthropic: [],
    openai: [],
    google: [],
  };
}

export function createUnavailableCatalog(): ModelCatalog {
  return {
    source: "unavailable",
    fetchedAt: null,
    providers: emptyProviders(),
  };
}

export function parseModelsDevPayload(
  raw: unknown,
  fetchedAt = new Date().toISOString()
): ModelCatalog {
  if (typeof raw !== "object" || raw === null) {
    return createUnavailableCatalog();
  }

  const root = raw as Record<string, unknown>;
  const providers = emptyProviders();

  for (const provider of SUPPORTED_PROVIDERS) {
    const providerObj = root[provider];
    if (
      typeof providerObj !== "object" ||
      providerObj === null ||
      !("models" in providerObj)
    ) {
      continue;
    }

    const rawModels = (providerObj as { models?: unknown }).models;
    if (typeof rawModels !== "object" || rawModels === null) {
      continue;
    }

    const parsedList: CatalogModel[] = [];
    for (const entry of Object.values(rawModels as Record<string, unknown>)) {
      const parsed = RawModelEntrySchema.safeParse(entry);
      if (!parsed.success || !parsed.data.tool_call) {
        continue;
      }

      parsedList.push({
        id: parsed.data.id,
        name: parsed.data.name ?? parsed.data.id,
        provider,
        releaseDate: parsed.data.release_date ?? null,
        contextWindow: parsed.data.limit?.context ?? null,
        pricing: parsed.data.cost
          ? {
              inputPerMillion: parsed.data.cost.input,
              outputPerMillion: parsed.data.cost.output,
              cacheReadPerMillion: parsed.data.cost.cache_read,
            }
          : null,
      });
    }

    parsedList.sort((a, b) =>
      (b.releaseDate ?? "").localeCompare(a.releaseDate ?? "")
    );
    providers[provider] = parsedList;
  }

  return {
    source: "models.dev",
    fetchedAt,
    providers,
  };
}

let cachedCatalog: { data: ModelCatalog; expiresAt: number } | null = null;
let inFlightFetch: Promise<ModelCatalog> | null = null;

export function clearModelCatalogCache(): void {
  cachedCatalog = null;
  inFlightFetch = null;
}

export async function getModelCatalog(options?: {
  fetchImpl?: typeof fetch;
  catalogUrl?: string;
  ttlMs?: number;
  forceRefresh?: boolean;
}): Promise<ModelCatalog> {
  const now = Date.now();
  const useSharedCache = !options?.fetchImpl && !options?.catalogUrl;

  if (
    useSharedCache &&
    !options?.forceRefresh &&
    cachedCatalog &&
    now < cachedCatalog.expiresAt
  ) {
    return cachedCatalog.data;
  }

  if (useSharedCache && !options?.forceRefresh && inFlightFetch) {
    return inFlightFetch;
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const catalogUrl =
    options?.catalogUrl ??
    process.env.MODEL_CATALOG_URL?.trim() ??
    DEFAULT_MODEL_CATALOG_URL;
  const ttlMs = options?.ttlMs ?? DEFAULT_CACHE_TTL_MS;

  const task = (async (): Promise<ModelCatalog> => {
    try {
      const response = await fetchImpl(catalogUrl, {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      });
      if (!response.ok) {
        return cachedCatalog?.data ?? createUnavailableCatalog();
      }
      const json: unknown = await response.json();
      const parsed = parseModelsDevPayload(json);
      if (useSharedCache && parsed.source === "models.dev") {
        cachedCatalog = {
          data: parsed,
          expiresAt: Date.now() + ttlMs,
        };
      }
      return parsed;
    } catch {
      return cachedCatalog?.data ?? createUnavailableCatalog();
    } finally {
      if (useSharedCache) {
        inFlightFetch = null;
      }
    }
  })();

  if (useSharedCache) {
    inFlightFetch = task;
  }

  return task;
}

const PROVIDER_DEFAULT_MODEL_ENV: Record<ByokProvider, string> = {
  anthropic: "DEFAULT_ANTHROPIC_MODEL",
  openai: "DEFAULT_OPENAI_MODEL",
  google: "DEFAULT_GOOGLE_MODEL",
};

/**
 * Resolves a model ID without hardcoding specific model versions in code:
 * 1. Explicit model from caller (X-BYOK-Model)
 * 2. Environment override (DEFAULT_<PROVIDER>_MODEL)
 * 3. Newest general tool-calling model from live models.dev catalog
 * 4. null if unavailable (caller should prompt user for an explicit model ID)
 */
export function resolveModelId(params: {
  provider: ByokProvider;
  explicitModel?: string;
  catalog: ModelCatalog;
  env?: Record<string, string | undefined>;
}): string | null {
  const explicit = params.explicitModel?.trim();
  if (explicit) {
    return explicit;
  }

  const env = params.env ?? process.env;
  const envConfigured = env[PROVIDER_DEFAULT_MODEL_ENV[params.provider]]?.trim();
  if (envConfigured) {
    return envConfigured;
  }

  const candidates = params.catalog.providers[params.provider];
  if (candidates.length === 0) {
    return null;
  }

  // Prefer general-purpose models over narrow vertical variants (e.g. *-healthcare)
  const general = candidates.find(
    (m) => !/(healthcare|realtime|audio|transcribe|tts|image)/i.test(m.id)
  );
  return (general ?? candidates[0]).id;
}

/**
 * Looks up reference pricing from the live catalog using exact match first,
 * then longest prefix match (e.g. dated snapshot matching base model ID).
 */
export function findModelPricing(
  catalog: ModelCatalog,
  provider: ByokProvider,
  modelId: string
): ModelPricing | null {
  const normalized = modelId.trim().toLowerCase();
  if (!normalized) {
    return null;
  }

  const models = catalog.providers[provider];
  const exact = models.find((m) => m.id.toLowerCase() === normalized);
  if (exact) {
    return exact.pricing;
  }

  let bestMatch: CatalogModel | null = null;
  for (const m of models) {
    const candidateId = m.id.toLowerCase();
    if (
      normalized.startsWith(`${candidateId}-`) ||
      normalized.startsWith(`${candidateId}:`) ||
      normalized.startsWith(`${candidateId}@`)
    ) {
      if (!bestMatch || candidateId.length > bestMatch.id.length) {
        bestMatch = m;
      }
    }
  }

  return bestMatch?.pricing ?? null;
}

export function calculateCostFromCatalog(
  catalog: ModelCatalog,
  provider: ByokProvider,
  modelId: string,
  inputTokens: number,
  outputTokens: number
): number | null {
  const pricing = findModelPricing(catalog, provider, modelId);
  if (!pricing) {
    return null;
  }
  return (
    (inputTokens * pricing.inputPerMillion +
      outputTokens * pricing.outputPerMillion) /
    1_000_000
  );
}
