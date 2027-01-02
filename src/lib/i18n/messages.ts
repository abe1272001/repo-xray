import type { InspectionDimension } from "@/lib/contracts";

export type Locale = "en" | "zh-TW";

export interface UiMessages {
  brandSubtitle: string;
  modeReplay: string;
  modeReplayHint: string;
  modeLive: string;
  navEvals: string;
  navWorkspace: string;
  toggleThemeAria: string;
  toggleThemeTitle: string;
  toggleLocaleAria: string;
  speedInstant: string;
  btnReplay: string;
  btnStop: string;
  btnTryLiveByok: string;
  liveBannerTitle: string;
  liveBannerDesc: string;
  btnConfigureByok: string;
  repoInputPlaceholder: string;
  repoInputAria: string;
  btnInspectLive: string;
  btnInspecting: string;
  fillUrlLabel: string;
  budgetQuick: string;
  budgetStandard: string;
  budgetDeep: string;
  mobileTabReport: string;
  mobileTabXRay: (count: number) => string;
  agentInitializingError: string;
  replayStoppedMessage: string;
  liveRequestFailed: string;

  // AuditCardGrid
  dimensions: Record<InspectionDimension, string>;
  repoFetchingHint: string;
  repoIdleHint: string;
  pathsCountSuffix: string;
  verifiedCitationsLabel: (count: number) => string;
  bannerBudgetExhaustedPrefix: string;
  bannerBudgetExhaustedBody: string;
  bannerCancelledTitle: string;
  bannerCancelledFallback: string;
  bannerErrorTitle: string;
  bannerErrorFallback: string;
  cardInspecting: string;
  cardPending: string;
  cardPartial: string;
  cardGapsTitle: string;
  evidenceTitle: (verifiedBy: string) => string;

  // XRayPanel
  xrayBudgetTitle: string;
  xrayCostNA: string;
  xrayFilesRead: (preset: string) => string;
  xraySteps: string;
  xrayChars: string;
  xrayVerifierRejects: string;
  xrayCaughtAndRetried: (n: number) => string;
  xrayZeroCaught: string;
  xrayTraceTitle: string;
  xrayTabTimeline: string;
  xrayEmptyTimeline: string;
  xrayEmptyRaw: string;

  // ByokModal
  byokTitle: string;
  byokDescBeforeKey: string;
  byokDescBetween: string;
  byokDescAfterState: string;
  byokProviderLabel: string;
  byokModelLabel: string;
  byokCatalogLoading: string;
  byokCatalogCount: (n: number) => string;
  byokCatalogOffline: string;
  byokModelAutoPlaceholder: string;
  byokModelAutoOption: (id: string) => string;
  byokCustomModelPlaceholder: string;
  byokApiKeyLabel: string;
  byokGithubTokenLabel: string;
  byokGithubTokenPlaceholder: string;
  byokMemoryNotice: string;
  byokClearKeys: string;
  byokCancel: string;
  byokSave: string;

  // Evals page
  evalsLiveBadge: string;
  evalsSampleBadge: string;
  evalsTitle: string;
  evalsSubtitle: (totalRepos: number) => string;
  evalsGeneratedPrefix: string;
  evalsSampleNoticeTitle: string;
  evalsSampleNoticeFallback: string;
  evalsKpiZeroHallucination: string;
  evalsKpiZeroHallucinationDesc: (rejects: number) => string;
  evalsKpiBudgetCompliance: string;
  evalsKpiBudgetComplianceDesc: (
    passed: number,
    total: number,
    avgFiles: number
  ) => string;
  evalsKpiGrounding: string;
  evalsKpiGroundingDesc: (backed: number, total: number) => string;
  evalsKpiLatencyCost: string;
  evalsBreakdownTitle: (count: number) => string;
  evalsExpectedPrefix: string;
  evalsVerifierCatch: (n: number) => string;
  evalsValidSuffix: string;
  evalsCardsSuffix: string;
  evalsFilesSuffix: string;
  evalsPathsSuffix: string;
  evalsReportedGaps: string;
  evalsNoGaps: string;
  evalsReproTitle: string;
  evalsReproDescPrefix: string;
  evalsReproDescSuffix: string;
}

export const MESSAGES: Record<Locale, UiMessages> = {
  en: {
    brandSubtitle:
      "Single-POST GitHub repo inspection with live X-Ray trace & Zero Hallucinated Path verification.",
    modeReplay: "Preset Replay",
    modeReplayHint: "Zero-Key",
    modeLive: "Live BYOK",
    navEvals: "Evals",
    navWorkspace: "Workspace",
    toggleThemeAria: "Toggle color theme",
    toggleThemeTitle: "Toggle light / dark theme",
    toggleLocaleAria: "Switch language between English and Traditional Chinese",
    speedInstant: "Instant",
    btnReplay: "Replay",
    btnStop: "Stop",
    btnTryLiveByok: "Try Live BYOK",
    liveBannerTitle:
      "Add your own LLM API key to inspect any public GitHub repo live",
    liveBannerDesc:
      "Supports Anthropic, OpenAI, and Google Gemini (Free Tier available via Google AI Studio). Key stays in browser memory only.",
    btnConfigureByok: "Configure BYOK Key",
    repoInputPlaceholder: "https://github.com/owner/repo or owner/repo",
    repoInputAria: "GitHub repository URL",
    btnInspectLive: "Inspect Live",
    btnInspecting: "Inspecting...",
    fillUrlLabel: "Fill URL:",
    budgetQuick: "Quick · 8",
    budgetStandard: "Standard · 12",
    budgetDeep: "Deep · 20",
    mobileTabReport: "Audit Report (4 Cards)",
    mobileTabXRay: (count) => `X-Ray Trace (${count})`,
    agentInitializingError:
      "CopilotKit agent is still initializing. Please try again.",
    replayStoppedMessage: "Preset replay stopped by user.",
    liveRequestFailed: "Live agent request failed.",

    dimensions: {
      architecture: "Architecture & Entrypoints",
      dependencies: "Dependencies & Tooling",
      docs_config: "Docs & Config",
      testing_ci: "Testing & CI",
    },
    repoFetchingHint: "Fetching pinned repo tree via GitHub REST API...",
    repoIdleHint: "Pick a Preset Replay or switch to Live BYOK.",
    pathsCountSuffix: "paths",
    verifiedCitationsLabel: (count) =>
      count > 0
        ? `${count} verified path citations (100% in pinned SHA)`
        : "0 verified path citations yet",
    bannerBudgetExhaustedPrefix: "TERMINAL STATE: budget_exhausted",
    bannerBudgetExhaustedBody:
      "Read tools were disabled at the budget ceiling. The agent ran 1 synthesis-only pass from already-collected evidence and recorded uninspected areas under Gaps instead of fabricating claims.",
    bannerCancelledTitle: "RUN CANCELLED BY USER",
    bannerCancelledFallback:
      "Aborted client stream and notified server Cancel API. Previously verified cards remain visible below.",
    bannerErrorTitle: "RUN ERROR",
    bannerErrorFallback: "An unexpected error occurred during inspection.",
    cardInspecting: "inspecting...",
    cardPending: "pending",
    cardPartial: "partial",
    cardGapsTitle: "Gaps / Not Verified",
    evidenceTitle: (verifiedBy) =>
      `Verified via ${verifiedBy} against pinned SHA`,

    xrayBudgetTitle: "X-Ray Harness Budget",
    xrayCostNA: "cost N/A",
    xrayFilesRead: (preset) => `Files Read (${preset})`,
    xraySteps: "Steps",
    xrayChars: "Chars",
    xrayVerifierRejects: "Path Verifier Rejects",
    xrayCaughtAndRetried: (n) => `${n} caught & retried`,
    xrayZeroCaught: "0 caught",
    xrayTraceTitle: "Execution Trace",
    xrayTabTimeline: "Timeline",
    xrayEmptyTimeline:
      "Run a Preset Replay or Live BYOK inspection to stream AG-UI 1.0 events...",
    xrayEmptyRaw: "No AG-UI events emitted yet.",

    byokTitle: "BYOK Settings",
    byokDescBeforeKey:
      "Your API key stays in browser memory only and travels via the",
    byokDescBetween: "HTTP header — never written to",
    byokDescAfterState: ", storage, or server logs.",
    byokProviderLabel: "LLM Provider",
    byokModelLabel: "Model (Live via models.dev)",
    byokCatalogLoading: "loading...",
    byokCatalogCount: (n) => `${n} tool models`,
    byokCatalogOffline: "offline",
    byokModelAutoPlaceholder: "Auto-select latest model",
    byokModelAutoOption: (id) => `Auto (${id})`,
    byokCustomModelPlaceholder:
      "Or type any custom Model ID (leave blank for auto)",
    byokApiKeyLabel: "API Key (Required for Live BYOK)",
    byokGithubTokenLabel: "Optional GitHub Read-Only Token (5,000 req/hr)",
    byokGithubTokenPlaceholder:
      "github_pat_... (leave blank for server default / 60 req/hr)",
    byokMemoryNotice:
      "Refreshing this tab clears all keys immediately. Zero keys are persisted.",
    byokClearKeys: "Clear Keys",
    byokCancel: "Cancel",
    byokSave: "Save in Memory",

    evalsLiveBadge: "Live Benchmark Run",
    evalsSampleBadge: "Baseline Sample Report",
    evalsTitle: "Repo X-Ray Eval Benchmarks",
    evalsSubtitle: (totalRepos) =>
      `Automated evaluation across ${totalRepos} public repositories measuring Zero Hallucinated Path compliance, file-backed grounding, budget guardrails, and latency.`,
    evalsGeneratedPrefix: "Generated:",
    evalsSampleNoticeTitle:
      "Showing baseline sample report (not a live CI run)",
    evalsSampleNoticeFallback:
      "Run `pnpm eval` locally with your own API key to replace src/lib/evals/latest-report.json with verified live metrics.",
    evalsKpiZeroHallucination: "Post-Verifier Path Invariant",
    evalsKpiZeroHallucinationDesc: (rejects) =>
      `Mechanical gate: 100% of published paths exist in pinned SHA · ${rejects} verifier rejects intercepted`,
    evalsKpiBudgetCompliance: "Budget Ceiling Compliance",
    evalsKpiBudgetComplianceDesc: (passed, total, avgFiles) =>
      `Expected phase matched: ${passed}/${total} · avg ${avgFiles} files read`,
    evalsKpiGrounding: "File-Backed Grounding (Macro Avg)",
    evalsKpiGroundingDesc: (backed, total) =>
      `${backed}/${total} findings (${total > 0 ? Math.round((backed / total) * 100) : 0}% micro) backed by readFile / workflow`,
    evalsKpiLatencyCost: "Avg Latency & Total Cost",
    evalsBreakdownTitle: (count) => `Benchmark Breakdown (${count} Repositories)`,
    evalsExpectedPrefix: "expected",
    evalsVerifierCatch: (n) => `${n} verifier catch`,
    evalsValidSuffix: "valid",
    evalsCardsSuffix: "/4 cards",
    evalsFilesSuffix: "files",
    evalsPathsSuffix: "paths",
    evalsReportedGaps: "Reported Gaps",
    evalsNoGaps: "No gaps reported.",
    evalsReproTitle: "Reproduce Locally",
    evalsReproDescPrefix:
      "The eval runner executes the exact production Scan + Bounded Inspect Loop + Mechanical Path Verifier pipeline and updates",
    evalsReproDescSuffix: ".",
  },

  "zh-TW": {
    brandSubtitle:
      "單次 POST GitHub Repo 健檢 Agent：即時 X-Ray 執行軌跡與 Zero Hallucinated Path 機械式路徑驗證。",
    modeReplay: "Preset Replay",
    modeReplayHint: "免 Key 重播",
    modeLive: "Live BYOK",
    navEvals: "Evals",
    navWorkspace: "工作區",
    toggleThemeAria: "切換淺色／深色主題",
    toggleThemeTitle: "切換淺色／深色主題",
    toggleLocaleAria: "切換繁體中文與英文介面",
    speedInstant: "即時",
    btnReplay: "重播",
    btnStop: "停止",
    btnTryLiveByok: "試用 Live BYOK",
    liveBannerTitle: "填入你自己的 LLM API Key，即時健檢任何公開 GitHub Repo",
    liveBannerDesc:
      "支援 Anthropic、OpenAI 與 Google Gemini（Google AI Studio 提供免費額度）。Key 只留在瀏覽器記憶體中，不會落地或寫入 log。",
    btnConfigureByok: "設定 BYOK Key",
    repoInputPlaceholder: "https://github.com/owner/repo 或 owner/repo",
    repoInputAria: "GitHub Repository 網址",
    btnInspectLive: "開始即時健檢",
    btnInspecting: "健檢中...",
    fillUrlLabel: "快速填入：",
    budgetQuick: "Quick · 8 檔",
    budgetStandard: "Standard · 12 檔",
    budgetDeep: "Deep · 20 檔",
    mobileTabReport: "健檢報告（4 張卡片）",
    mobileTabXRay: (count) => `X-Ray 軌跡 (${count})`,
    agentInitializingError: "CopilotKit agent 仍在初始化中，請稍後再試。",
    replayStoppedMessage: "使用者已停止 Preset Replay。",
    liveRequestFailed: "Live agent 請求失敗。",

    dimensions: {
      architecture: "架構與入口 (Architecture)",
      dependencies: "依賴與工具鏈 (Dependencies)",
      docs_config: "文件與設定 (Docs & Config)",
      testing_ci: "測試與 CI (Testing & CI)",
    },
    repoFetchingHint: "正在透過 GitHub REST API 抓取鎖定 SHA 的檔案樹...",
    repoIdleHint: "選擇一個 Preset Replay 體驗，或切換到 Live BYOK 即時分析。",
    pathsCountSuffix: "個路徑",
    verifiedCitationsLabel: (count) =>
      count > 0
        ? `已驗證引用路徑：${count} 個（100% 存在於鎖定 SHA）`
        : "尚未有已驗證引用路徑",
    bannerBudgetExhaustedPrefix: "終止狀態：budget_exhausted",
    bannerBudgetExhaustedBody:
      "已達讀檔預算上限，系統自動停用讀取工具並改以已蒐集證據執行 1 次彙整（synthesis），未檢視區域誠實記錄在 Gaps 中，不杜撰結論。",
    bannerCancelledTitle: "使用者已取消執行",
    bannerCancelledFallback:
      "已中斷串流並通知後端 Cancel API，先前已通過驗證的卡片仍保留於下方。",
    bannerErrorTitle: "執行發生錯誤",
    bannerErrorFallback: "健檢過程中發生非預期錯誤。",
    cardInspecting: "檢視中...",
    cardPending: "等待中",
    cardPartial: "部分完成",
    cardGapsTitle: "Gaps / 未驗證缺口",
    evidenceTitle: (verifiedBy) =>
      `已透過 ${verifiedBy} 比對鎖定 SHA 驗證存在`,

    xrayBudgetTitle: "X-Ray Harness 預算",
    xrayCostNA: "無定價資料",
    xrayFilesRead: (preset) => `已讀檔案 (${preset})`,
    xraySteps: "步數 (Steps)",
    xrayChars: "字元數 (Chars)",
    xrayVerifierRejects: "Path Verifier 攔截數",
    xrayCaughtAndRetried: (n) => `攔截 ${n} 次並重試修正`,
    xrayZeroCaught: "0 次違規",
    xrayTraceTitle: "執行軌跡 (Execution Trace)",
    xrayTabTimeline: "時間軸",
    xrayEmptyTimeline:
      "執行 Preset Replay 或 Live BYOK 後，這裡會即時串流 AG-UI 1.0 事件...",
    xrayEmptyRaw: "尚未收到 AG-UI 事件。",

    byokTitle: "BYOK 金鑰與模型設定",
    byokDescBeforeKey: "API Key 只存在瀏覽器記憶體中，僅透過",
    byokDescBetween: "HTTP header 傳送——絕不寫入",
    byokDescAfterState: "、瀏覽器儲存空間或伺服器 log。",
    byokProviderLabel: "LLM Provider",
    byokModelLabel: "模型（即時同步自 models.dev）",
    byokCatalogLoading: "載入中...",
    byokCatalogCount: (n) => `${n} 個 tool 模型`,
    byokCatalogOffline: "離線",
    byokModelAutoPlaceholder: "自動選擇最新通用模型",
    byokModelAutoOption: (id) => `自動 (${id})`,
    byokCustomModelPlaceholder: "或自行輸入任意 Model ID（留空代表自動）",
    byokApiKeyLabel: "API Key（Live BYOK 必填）",
    byokGithubTokenLabel: "選填 GitHub 只讀 Token（5,000 req/hr）",
    byokGithubTokenPlaceholder:
      "github_pat_...（留空將使用伺服器預設／公開 API）",
    byokMemoryNotice: "重新整理分頁會立即清除所有金鑰，零持久化儲存。",
    byokClearKeys: "清除金鑰",
    byokCancel: "取消",
    byokSave: "暫存於記憶體",

    evalsLiveBadge: "Live Benchmark 實測",
    evalsSampleBadge: "基準範例報告",
    evalsTitle: "Repo X-Ray Eval 基準評測",
    evalsSubtitle: (totalRepos) =>
      `跨 ${totalRepos} 個真實公開 GitHub Repo 的自動化評測，量化 Zero Hallucinated Path 合規率、readFile 證據落地率、預算護欄與延遲成本。`,
    evalsGeneratedPrefix: "產出時間：",
    evalsSampleNoticeTitle: "目前顯示的是基準範例報告（非線上實跑）",
    evalsSampleNoticeFallback:
      "可在本機帶自己的 API Key 執行 `pnpm eval` 以更新 src/lib/evals/latest-report.json。",
    evalsKpiZeroHallucination: "事後路徑驗證不變量 (Post-Verifier)",
    evalsKpiZeroHallucinationDesc: (rejects) =>
      `機械門檻保證輸出 100% 路徑存在於鎖定 SHA · 本輪攔截 ${rejects} 次違規提交`,
    evalsKpiBudgetCompliance: "預算上限合規率",
    evalsKpiBudgetComplianceDesc: (passed, total, avgFiles) =>
      `符合預期終止態：${passed}/${total} · 平均僅讀 ${avgFiles} 個檔案`,
    evalsKpiGrounding: "檔案證據落地率（Macro 平均）",
    evalsKpiGroundingDesc: (backed, total) =>
      `${backed}/${total} 條結論（Micro ${total > 0 ? Math.round((backed / total) * 100) : 0}%）具 readFile / workflow 證據`,
    evalsKpiLatencyCost: "平均耗時與總成本",
    evalsBreakdownTitle: (count) => `各 Repo 評測明細（共 ${count} 個）`,
    evalsExpectedPrefix: "預期",
    evalsVerifierCatch: (n) => `Verifier 攔截 ${n} 次`,
    evalsValidSuffix: "合法",
    evalsCardsSuffix: "/4 張卡片",
    evalsFilesSuffix: "檔",
    evalsPathsSuffix: "路徑",
    evalsReportedGaps: "回報缺口 (Reported Gaps)",
    evalsNoGaps: "無回報缺口。",
    evalsReproTitle: "本機重現評測",
    evalsReproDescPrefix:
      "Eval Runner 會執行與正式環境完全相同的 Scan + Bounded Inspect Loop + Mechanical Path Verifier 管線，並更新",
    evalsReproDescSuffix: "。",
  },
};
