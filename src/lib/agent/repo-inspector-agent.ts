import { AbstractAgent } from "@ag-ui/client";
import {
  EventType,
  type BaseEvent,
  type RunAgentInput,
} from "@ag-ui/core";
import { Observable } from "rxjs";
import {
  RunForwardedPropsSchema,
  createInitialInspectorState,
  parseGitHubRepoUrl,
  type InspectorState,
} from "@/lib/contracts";
import {
  defaultCancelStore,
  type CancelStore,
} from "@/lib/agent/cancel-store";
import { runInspectLoop } from "@/lib/agent/inspect-loop";
import {
  createAiSdkStepModel,
  redactSecrets,
  type ByokHeaderConfig,
  type InspectStepModel,
} from "@/lib/agent/llm-provider";
import {
  getModelCatalog,
  resolveModelId,
  type ModelCatalog,
} from "@/lib/agent/model-catalog";
import { runScanBootstrap } from "@/lib/agent/scan-bootstrap";
import {
  createGitHubReadOnlyClient,
  type GitHubReadOnlyClient,
} from "@/lib/github/client";

export interface RepoInspectorAgentOptions {
  agentId?: string;
  byokConfig?: ByokHeaderConfig | null;
  githubToken?: string | null;
  requestSignal?: AbortSignal;
  /** Optional dependency injection for unit/eval tests. */
  githubClient?: GitHubReadOnlyClient;
  stepModel?: InspectStepModel;
  modelCatalog?: ModelCatalog;
  cancelStore?: CancelStore;
}

function isAbortError(err: unknown): boolean {
  if (err instanceof DOMException && err.name === "AbortError") {
    return true;
  }
  if (err instanceof Error && err.name === "AbortError") {
    return true;
  }
  return false;
}

function classifyUpstreamError(
  err: unknown,
  secrets: Array<string | undefined>
): { code: string; message: string } {
  const raw = err instanceof Error ? err.message : "Unexpected agent error.";
  const safe = redactSecrets(raw, secrets);

  if (
    /quota|rate.?limit|429|resource_exhausted|too many requests/i.test(safe)
  ) {
    const modelHint = safe.match(/model:\s*([A-Za-z0-9._-]+)/i)?.[1];
    return {
      code: "QUOTA_EXCEEDED",
      message: modelHint
        ? `Provider quota or rate limit exceeded for model "${modelHint}". Switch to a model with available quota (e.g. a Free Tier model) or check provider billing.`
        : "Provider quota or rate limit exceeded. Switch models or check your API billing/rate limits.",
    };
  }

  if (
    /invalid.?api.?key|incorrect api key|authentication|unauthorized|401/i.test(
      safe
    )
  ) {
    return {
      code: "INVALID_BYOK_KEY",
      message:
        "Provider rejected the API key (401/Unauthorized). Check your BYOK settings.",
    };
  }

  return {
    code: "UPSTREAM_ERROR",
    message: safe.length > 360 ? `${safe.slice(0, 360)}...` : safe,
  };
}

export class RepoInspectorAgent extends AbstractAgent {
  private readonly options: RepoInspectorAgentOptions;
  private activeAbortController: AbortController | null = null;

  constructor(options: RepoInspectorAgentOptions = {}) {
    super({
      agentId: options.agentId ?? "repo_xray",
      description:
        "Public GitHub repository health & onboarding inspector with X-Ray execution trace.",
    });
    this.options = options;
  }

  run(input: RunAgentInput): Observable<BaseEvent> {
    return new Observable<BaseEvent>((subscriber) => {
      const { threadId, runId } = input;
      const cancelStore = this.options.cancelStore ?? defaultCancelStore;
      const abortController = new AbortController();
      this.activeAbortController = abortController;
      cancelStore.register(runId, abortController);

      const onRequestAbort = () => {
        if (!abortController.signal.aborted) {
          abortController.abort(new Error("Client disconnected."));
        }
      };

      if (this.options.requestSignal) {
        if (this.options.requestSignal.aborted) {
          onRequestAbort();
        } else {
          this.options.requestSignal.addEventListener("abort", onRequestAbort, {
            once: true,
          });
        }
      }

      const emit = (event: Record<string, unknown>) => {
        if (!subscriber.closed) {
          subscriber.next({
            timestamp: Date.now(),
            ...event,
          } as BaseEvent);
        }
      };

      const emitToolLifecycle = (
        toolCallId: string,
        toolCallName: string,
        args: unknown
      ) => {
        emit({
          type: EventType.TOOL_CALL_START,
          toolCallId,
          toolCallName,
        });
        emit({
          type: EventType.TOOL_CALL_ARGS,
          toolCallId,
          delta: JSON.stringify(args ?? {}),
        });
        emit({
          type: EventType.TOOL_CALL_END,
          toolCallId,
        });
      };

      const emitToolResult = (
        toolCallId: string,
        summary: string,
        latencyMs: number,
        status: "done" | "error"
      ) => {
        emit({
          type: EventType.TOOL_CALL_RESULT,
          messageId: `tool-msg-${toolCallId}`,
          toolCallId,
          role: "tool",
          content: JSON.stringify({ summary, latencyMs, status }),
        });
      };

      const secretsToRedact = [
        this.options.byokConfig?.apiKey,
        this.options.githubToken ?? undefined,
      ];

      const execute = async () => {
        emit({
          type: EventType.RUN_STARTED,
          threadId,
          runId,
        });

        const parsedProps = RunForwardedPropsSchema.safeParse(
          input.forwardedProps
        );
        if (!parsedProps.success) {
          emit({
            type: EventType.RUN_ERROR,
            code: "INVALID_INPUT",
            message: "Missing or invalid forwardedProps (expected repoUrl and optional budgetPreset).",
          });
          subscriber.complete();
          return;
        }

        const parsedRepo = parseGitHubRepoUrl(parsedProps.data.repoUrl);
        if (!parsedRepo.ok) {
          emit({
            type: EventType.RUN_ERROR,
            code: "INVALID_REPO_URL",
            message: parsedRepo.error,
          });
          subscriber.complete();
          return;
        }

        let stepModel = this.options.stepModel ?? null;

        if (!stepModel) {
          if (!this.options.byokConfig) {
            emit({
              type: EventType.RUN_ERROR,
              code: "MISSING_BYOK_KEY",
              message:
                "BYOK provider and API key headers (X-BYOK-Provider, X-BYOK-Key) are required for live inspection.",
            });
            subscriber.complete();
            return;
          }

          const catalog =
            this.options.modelCatalog ?? (await getModelCatalog());
          const resolvedModel = resolveModelId({
            provider: this.options.byokConfig.provider,
            explicitModel: this.options.byokConfig.model,
            catalog,
          });

          if (!resolvedModel) {
            emit({
              type: EventType.RUN_ERROR,
              code: "MISSING_BYOK_MODEL",
              message:
                "Could not resolve a default model from live catalog. Pass X-BYOK-Model header explicitly.",
            });
            subscriber.complete();
            return;
          }

          stepModel = createAiSdkStepModel(
            {
              provider: this.options.byokConfig.provider,
              apiKey: this.options.byokConfig.apiKey,
              model: resolvedModel,
            },
            catalog
          );
        }

        const githubClient =
          this.options.githubClient ??
          createGitHubReadOnlyClient({ token: this.options.githubToken });

        const state: InspectorState = createInitialInspectorState(
          parsedProps.data.budgetPreset
        );
        state.phase = "scanning";

        emit({
          type: EventType.STEP_STARTED,
          stepName: "scan",
        });

        const scanRes = await runScanBootstrap({
          owner: parsedRepo.repo.owner,
          repo: parsedRepo.repo.name,
          client: githubClient,
          initialBudget: state.budget,
          signal: abortController.signal,
          observer: {
            onToolStart: emitToolLifecycle,
            onToolResult: emitToolResult,
          },
        });

        if (!scanRes.ok) {
          state.phase = "error";
          state.terminationReason = "error";
          state.errorMessage = redactSecrets(scanRes.message, secretsToRedact);
          emit({
            type: EventType.STATE_SNAPSHOT,
            snapshot: structuredClone(state),
          });
          emit({
            type: EventType.STEP_FINISHED,
            stepName: "scan",
          });
          emit({
            type: EventType.RUN_ERROR,
            code: scanRes.code,
            message: state.errorMessage,
          });
          subscriber.complete();
          return;
        }

        state.phase = "inspecting";
        state.repo = scanRes.repo;
        state.budget = scanRes.budget;

        emit({
          type: EventType.STATE_SNAPSHOT,
          snapshot: structuredClone(state),
        });
        emit({
          type: EventType.STEP_FINISHED,
          stepName: "scan",
        });

        emit({
          type: EventType.STEP_STARTED,
          stepName: "inspect",
        });

        let inSynthesizePhase = false;
        const loopResult = await runInspectLoop({
          repo: scanRes.repo,
          tree: scanRes.tree,
          seedFiles: scanRes.seedFiles,
          readFiles: scanRes.readFiles,
          initialBudget: scanRes.budget,
          githubClient,
          model: stepModel,
          locale: parsedProps.data.locale,
          deadlineMs: 45_000,
          signal: abortController.signal,
          observer: {
            onToolCallStart: emitToolLifecycle,
            onToolCallResult: emitToolResult,
            onStepMetrics(payload) {
              emit({
                type: EventType.CUSTOM,
                name: "xray.step_metrics",
                value: payload,
              });
            },
            onVerifierReject(payload) {
              emit({
                type: EventType.CUSTOM,
                name: "xray.verifier_reject",
                value: payload,
              });
            },
            onCardVerified(card) {
              state.cards[card.dimension] = card;
              emit({
                type: EventType.STATE_DELTA,
                delta: [
                  {
                    op: "add",
                    path: `/cards/${card.dimension}`,
                    value: card,
                  },
                ],
              });
            },
            onBudgetUpdate(budget) {
              state.budget = { ...budget };
              emit({
                type: EventType.STATE_DELTA,
                delta: [
                  {
                    op: "replace",
                    path: "/budget",
                    value: { ...budget },
                  },
                ],
              });
            },
            onEnterSynthesize() {
              inSynthesizePhase = true;
              emit({
                type: EventType.STEP_FINISHED,
                stepName: "inspect",
              });
              emit({
                type: EventType.STEP_STARTED,
                stepName: "synthesize",
              });
            },
          },
        });

        emit({
          type: EventType.STEP_FINISHED,
          stepName: inSynthesizePhase ? "synthesize" : "inspect",
        });

        state.phase = loopResult.phase;
        state.terminationReason = loopResult.terminationReason;
        state.cards = loopResult.cards;
        state.budget = loopResult.budget;

        emit({
          type: EventType.STATE_SNAPSHOT,
          snapshot: structuredClone(state),
        });
        emit({
          type: EventType.RUN_FINISHED,
          threadId,
          runId,
        });
        subscriber.complete();
      };

      execute().catch((err: unknown) => {
        if (abortController.signal.aborted || isAbortError(err)) {
          emit({
            type: EventType.RUN_ERROR,
            code: "ABORTED",
            message: "Inspection run was cancelled.",
          });
        } else {
          const classified = classifyUpstreamError(err, secretsToRedact);
          emit({
            type: EventType.RUN_ERROR,
            code: classified.code,
            message: classified.message,
          });
        }
        subscriber.complete();
      }).finally(() => {
        cancelStore.unregister(runId);
        this.options.requestSignal?.removeEventListener("abort", onRequestAbort);
        if (this.activeAbortController === abortController) {
          this.activeAbortController = null;
        }
      });

      return () => {
        if (!abortController.signal.aborted) {
          abortController.abort(new Error("Subscriber unsubscribed."));
        }
        cancelStore.unregister(runId);
        this.options.requestSignal?.removeEventListener("abort", onRequestAbort);
      };
    });
  }

  abortRun(): void {
    if (this.activeAbortController && !this.activeAbortController.signal.aborted) {
      this.activeAbortController.abort(new Error("Run aborted."));
    }
  }

  clone(): this {
    return new RepoInspectorAgent({ ...this.options }) as this;
  }
}
