"use client";

import { useEffect, useState } from "react";
import type { ByokProvider } from "@/lib/contracts";
import type { CatalogModel, ModelCatalog } from "@/lib/agent/model-catalog";

export interface ByokSettings {
  provider: ByokProvider;
  apiKey: string;
  model: string;
  githubToken: string;
}

interface ByokModalProps {
  open: boolean;
  value: ByokSettings;
  onSave: (next: ByokSettings) => void;
  onClear: () => void;
  onClose: () => void;
}

const PROVIDER_LABELS: Record<ByokProvider, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI (GPT)",
  google: "Google (Gemini)",
};

export function ByokModal({
  value,
  onSave,
  onClear,
  onClose,
}: Omit<ByokModalProps, "open">) {
  const [draft, setDraft] = useState<ByokSettings>(value);
  const [catalogState, setCatalogState] = useState<{
    status: "loading" | "ready" | "error";
    data: ModelCatalog | null;
  }>({ status: "loading", data: null });

  useEffect(() => {
    let cancelled = false;
    fetch("/api/models")
      .then((res) => (res.ok ? (res.json() as Promise<ModelCatalog>) : null))
      .then((data) => {
        if (!cancelled) {
          setCatalogState({ status: data ? "ready" : "error", data });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCatalogState({ status: "error", data: null });
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const catalog = catalogState.data;
  const loadingCatalog = catalogState.status === "loading";

  const providerModels: CatalogModel[] =
    catalog?.providers[draft.provider] ?? [];

  const handleProviderChange = (provider: ByokProvider) => {
    setDraft((prev) => ({
      ...prev,
      provider,
      model: "",
    }));
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4"
    >
      <div className="w-full max-w-lg space-y-4 rounded-2xl border border-zinc-200 bg-white p-5 shadow-xl dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2
              id="byok-modal-title"
              className="text-sm font-semibold text-zinc-900 dark:text-zinc-100"
            >
              BYOK Settings (Live Inspection)
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400">
              Kept in browser memory only. Sent via{" "}
              <code className="font-mono">X-BYOK-Key</code> HTTP header, never
              written to <code className="font-mono">agent.state</code> or logs.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-lg border border-zinc-200 px-2.5 py-1 text-xs text-zinc-500 hover:text-zinc-900 dark:border-zinc-700 dark:text-zinc-400 dark:hover:text-zinc-100"
          >
            Close
          </button>
        </div>

        <div className="space-y-3 text-xs">
          <label className="block space-y-1">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              LLM Provider
            </span>
            <select
              value={draft.provider}
              onChange={(e) =>
                handleProviderChange(e.target.value as ByokProvider)
              }
              className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            >
              {(Object.keys(PROVIDER_LABELS) as ByokProvider[]).map((key) => (
                <option key={key} value={key}>
                  {PROVIDER_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <span className="font-medium text-zinc-700 dark:text-zinc-300">
                Model ID (Live from models.dev or custom)
              </span>
              <span className="font-mono text-xs text-zinc-500">
                {loadingCatalog
                  ? "loading catalog..."
                  : catalog?.source === "models.dev"
                    ? `${providerModels.length} tool-calling models`
                    : "catalog offline"}
              </span>
            </div>

            {providerModels.length > 0 && (
              <select
                value={
                  providerModels.some((m) => m.id === draft.model)
                    ? draft.model
                    : ""
                }
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, model: e.target.value }))
                }
                className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                <option value="">
                  Auto-select latest general model ({providerModels[0]?.id})
                </option>
                {providerModels.map((m) => {
                  const priceTag = m.pricing
                    ? ` ($${m.pricing.inputPerMillion}/$${m.pricing.outputPerMillion} per 1M)`
                    : "";
                  return (
                    <option key={m.id} value={m.id}>
                      {m.id}
                      {priceTag}
                    </option>
                  );
                })}
              </select>
            )}

            <input
              type="text"
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              placeholder="Or type any custom Model ID (leave blank for auto)"
              className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </div>

          <label className="block space-y-1">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              API Key (Required for live runs)
            </span>
            <input
              type="password"
              autoComplete="off"
              value={draft.apiKey}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, apiKey: e.target.value }))
              }
              placeholder="sk-... / AIza..."
              className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-medium text-zinc-700 dark:text-zinc-300">
              Optional GitHub Read-Only Token (5,000 req/hr)
            </span>
            <input
              type="password"
              autoComplete="off"
              value={draft.githubToken}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, githubToken: e.target.value }))
              }
              placeholder="github_pat_... (optional)"
              className="w-full rounded-lg border border-zinc-300 bg-zinc-50 px-3 py-2 font-mono text-xs text-zinc-900 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
            />
          </label>
        </div>

        <div className="flex items-center justify-between border-t border-zinc-200 pt-3 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => {
              onClear();
              onClose();
            }}
            className="cursor-pointer rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 hover:text-rose-600 dark:border-zinc-700 dark:text-zinc-400"
          >
            Clear Keys
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-zinc-200 px-3 py-1.5 text-xs text-zinc-600 dark:border-zinc-700 dark:text-zinc-400"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => {
                onSave({
                  provider: draft.provider,
                  apiKey: draft.apiKey.trim(),
                  model: draft.model.trim(),
                  githubToken: draft.githubToken.trim(),
                });
                onClose();
              }}
              className="cursor-pointer rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-sky-500"
            >
              Save in Memory
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
