"use client";

import { useEffect, useState } from "react";
import { KeyRound, ShieldCheck, Sparkles } from "lucide-react";
import type { ByokProvider } from "@/lib/contracts";
import type { CatalogModel, ModelCatalog } from "@/lib/agent/model-catalog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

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

const AUTO_MODEL_SENTINEL = "__auto__";

const PROVIDER_TABS: ReadonlyArray<{ id: ByokProvider; label: string }> = [
  { id: "anthropic", label: "Anthropic" },
  { id: "openai", label: "OpenAI" },
  { id: "google", label: "Google Gemini" },
];

export function ByokModal({
  open,
  value,
  onSave,
  onClear,
  onClose,
}: ByokModalProps) {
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

  const selectValue =
    !draft.model
      ? AUTO_MODEL_SENTINEL
      : providerModels.some((m) => m.id === draft.model)
        ? draft.model
        : AUTO_MODEL_SENTINEL;

  const handleProviderChange = (provider: string) => {
    setDraft((prev) => ({
      ...prev,
      provider: provider as ByokProvider,
      model: "",
    }));
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !nextOpen && onClose()}>
      <DialogContent className="max-h-[90dvh] overflow-x-hidden overflow-y-auto p-4 sm:max-w-lg sm:p-6">
        <DialogHeader className="pr-6 text-left">
          <DialogTitle className="flex items-center gap-2 text-base">
            <KeyRound className="size-4 shrink-0 text-emerald-500" />
            <span>BYOK Settings</span>
          </DialogTitle>
          <DialogDescription className="text-xs leading-relaxed">
            Your API key stays in browser memory only and travels via the{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
              X-BYOK-Key
            </code>{" "}
            HTTP header — never written to{" "}
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-foreground">
              agent.state
            </code>
            , storage, or server logs.
          </DialogDescription>
        </DialogHeader>

        <div className="min-w-0 space-y-4 py-1">
          {/* Provider Segmented Tabs */}
          <div className="min-w-0 space-y-1.5">
            <Label className="text-xs">LLM Provider</Label>
            <Tabs
              value={draft.provider}
              onValueChange={handleProviderChange}
              className="w-full"
            >
              <TabsList className="grid w-full grid-cols-3">
                {PROVIDER_TABS.map((p) => (
                  <TabsTrigger
                    key={p.id}
                    value={p.id}
                    className="px-1.5 text-xs sm:px-3"
                  >
                    {p.id === "google" ? (
                      <>
                        <span className="sm:hidden">Gemini</span>
                        <span className="hidden sm:inline">Google Gemini</span>
                      </>
                    ) : (
                      p.label
                    )}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </div>

          {/* Dynamic Model Select + Custom Override */}
          <div className="min-w-0 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <Label className="text-xs">Model (Live via models.dev)</Label>
              <Badge variant="secondary" className="font-mono text-[11px]">
                <Sparkles className="size-3" />
                {loadingCatalog
                  ? "loading..."
                  : catalog?.source === "models.dev"
                    ? `${providerModels.length} tool models`
                    : "offline"}
              </Badge>
            </div>

            {providerModels.length > 0 && (
              <Select
                value={selectValue}
                onValueChange={(val) =>
                  setDraft((prev) => ({
                    ...prev,
                    model: val === AUTO_MODEL_SENTINEL ? "" : val,
                  }))
                }
              >
                <SelectTrigger className="w-full min-w-0 overflow-hidden font-mono text-xs *:data-[slot=select-value]:block *:data-[slot=select-value]:min-w-0 *:data-[slot=select-value]:flex-1 *:data-[slot=select-value]:truncate *:data-[slot=select-value]:text-left">
                  <SelectValue placeholder="Auto-select latest model" />
                </SelectTrigger>
                <SelectContent
                  position="popper"
                  className="max-h-72 w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-2rem)]"
                >
                  <SelectItem
                    value={AUTO_MODEL_SENTINEL}
                    className="font-mono text-xs leading-snug whitespace-normal break-words"
                  >
                    Auto ({providerModels[0]?.id})
                  </SelectItem>
                  {providerModels.map((m) => {
                    const priceTag = m.pricing
                      ? ` ($${m.pricing.inputPerMillion}/$${m.pricing.outputPerMillion} per 1M)`
                      : "";
                    return (
                      <SelectItem
                        key={m.id}
                        value={m.id}
                        className="font-mono text-xs leading-snug whitespace-normal break-words"
                      >
                        {m.id}
                        {priceTag}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            )}

            <Input
              type="text"
              value={draft.model}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, model: e.target.value }))
              }
              placeholder="Or type any custom Model ID (leave blank for auto)"
              className="font-mono text-base sm:text-xs"
            />
          </div>

          {/* API Key */}
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="byok-api-key" className="text-xs">
              API Key (Required for Live BYOK)
            </Label>
            <Input
              id="byok-api-key"
              type="password"
              autoComplete="off"
              value={draft.apiKey}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, apiKey: e.target.value }))
              }
              placeholder={
                draft.provider === "google"
                  ? "AIza... (Google AI Studio)"
                  : draft.provider === "anthropic"
                    ? "sk-ant-..."
                    : "sk-..."
              }
              className="font-mono text-base sm:text-xs"
            />
          </div>

          {/* Optional GitHub Read-Only Token */}
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="byok-gh-token" className="text-xs">
              Optional GitHub Read-Only Token (5,000 req/hr)
            </Label>
            <Input
              id="byok-gh-token"
              type="password"
              autoComplete="off"
              value={draft.githubToken}
              onChange={(e) =>
                setDraft((prev) => ({ ...prev, githubToken: e.target.value }))
              }
              placeholder="github_pat_... (leave blank for 60 req/hr public API)"
              className="font-mono text-base sm:text-xs"
            />
          </div>

          <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-500" />
            <span>
              Refreshing this tab clears all keys immediately. Zero keys are
              persisted.
            </span>
          </div>
        </div>

        <DialogFooter className="flex-col-reverse gap-2 pt-1 sm:flex-row sm:items-center sm:justify-between">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => {
              onClear();
              onClose();
            }}
            className="w-full text-muted-foreground hover:text-destructive sm:w-auto"
          >
            Clear Keys
          </Button>
          <div className="flex w-full items-center gap-2 sm:w-auto">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onClose}
              className="flex-1 sm:flex-initial"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={() => {
                onSave({
                  provider: draft.provider,
                  apiKey: draft.apiKey.trim(),
                  model: draft.model.trim(),
                  githubToken: draft.githubToken.trim(),
                });
                onClose();
              }}
              className="flex-1 sm:flex-initial"
            >
              Save in Memory
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
