import { describe, expect, it } from "vitest";
import { RunForwardedPropsSchema } from "@/lib/contracts";
import { buildInspectSystemPrompt } from "@/lib/agent/inspect-loop";
import { PRESET_REPLAYS } from "@/lib/replays/fixtures";
import { getPresetBadge, localizePresetCards } from "@/lib/replays/localize";
import {
  createInitialXRayStore,
  reduceAgUiEvent,
} from "@/lib/xray/event-reducer";

describe("bilingual locale contracts and helpers", () => {
  it("defaults RunForwardedPropsSchema.locale to en and accepts zh-TW", () => {
    const defaultParsed = RunForwardedPropsSchema.parse({
      repoUrl: "https://github.com/abe1272001/abe.dev",
    });
    expect(defaultParsed.locale).toBe("en");

    const zhParsed = RunForwardedPropsSchema.parse({
      repoUrl: "https://github.com/abe1272001/abe.dev",
      locale: "zh-TW",
    });
    expect(zhParsed.locale).toBe("zh-TW");

    const invalid = RunForwardedPropsSchema.safeParse({
      repoUrl: "https://github.com/abe1272001/abe.dev",
      locale: "fr",
    });
    expect(invalid.success).toBe(false);
  });

  it("instructs the LLM to output Traditional Chinese when locale is zh-TW", () => {
    const enPrompt = buildInspectSystemPrompt("en");
    const zhPrompt = buildInspectSystemPrompt("zh-TW");

    expect(enPrompt).not.toContain("Traditional Chinese");
    expect(zhPrompt).toContain("Traditional Chinese");
    expect(zhPrompt).toContain("verbatim repository file paths");
  });

  it("localizes preset replay cards to zh-TW while preserving all verified evidence paths and URLs", () => {
    const fixture = PRESET_REPLAYS[0];
    let store = createInitialXRayStore(fixture.budgetPreset, 1);
    for (const item of fixture.events) {
      store = reduceAgUiEvent(store, item.event, 0);
    }

    const localized = localizePresetCards(
      fixture.id,
      store.inspector.cards,
      "zh-TW"
    );

    expect(getPresetBadge(fixture.id, fixture.badge, "zh-TW")).toBe(
      "Verifier 攔截示範"
    );
    expect(localized.architecture?.title).toContain("架構與入口");
    expect(localized.architecture?.findings[0]?.evidence).toEqual(
      store.inspector.cards.architecture?.findings[0]?.evidence
    );
    expect(
      localizePresetCards(fixture.id, store.inspector.cards, "en")
    ).toBe(store.inspector.cards);
  });
});
