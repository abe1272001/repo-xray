import type { BaseEvent } from "@ag-ui/core";
import type { BudgetPreset } from "@/lib/contracts";

export type PlaybackSpeed = 1 | 2 | 0;

export interface RecordedAgUiEvent {
  delayMs: number;
  event: BaseEvent;
}

export interface PresetReplayFixture {
  id: string;
  label: string;
  badge: string;
  repoUrl: string;
  commitSha: string;
  budgetPreset: BudgetPreset;
  events: RecordedAgUiEvent[];
}
