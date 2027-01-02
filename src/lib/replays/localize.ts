import type { AuditCard, InspectionDimension } from "@/lib/contracts";
import type { Locale } from "@/lib/i18n/messages";

interface CardLocalization {
  title: string;
  headline: string;
  findings: readonly string[];
  gaps: readonly string[];
}

interface PresetLocalization {
  badge: string;
  cards: Partial<Record<InspectionDimension, CardLocalization>>;
}

const ZH_TW_PRESET_OVERLAY: Record<string, PresetLocalization> = {
  "abe-dev": {
    badge: "Verifier 攔截示範",
    cards: {
      architecture: {
        title: "架構與入口 (Architecture)",
        headline:
          "基於 Next.js 16 App Router 的個人網站，採用 content-collections MDX 與 Silk WebGL 主視覺。",
        findings: [
          "Next.js 設定包覆 withContentCollections，並開啟 reactStrictMode 與 typedRoutes（已由 Verifier 自 next.config.js 自動修正為正確副檔名）。",
          "MDX 文章與作者集合透過 Zod 驗證，並搭配 Shiki、KaTeX 與 Schema.org 結構化資料編譯。",
        ],
        gaps: [],
      },
      dependencies: {
        title: "依賴與工具鏈 (Dependencies)",
        headline:
          "現代化 Node 24 + pnpm 技術棧（Next.js 16、React 19、Tailwind v4、TypeScript 6），搭配嚴格的 ESLint flat config。",
        findings: [
          "執行環境鎖定 Node 24.x 與 pnpm@12.31.0，並已以 @content-collections/next 取代 contentlayer2。",
          "ESLint flat config 疊加 core-web-vitals、sonarjs、security 與 tailwindcss 插件；devDependencies 中的 eslint-plugin-simple-import-sort 似乎未使用。",
        ],
        gaps: [],
      },
      docs_config: {
        title: "文件與設定 (Docs & Config)",
        headline:
          "專案 KB（.kb.json + docs/kb/）整理完善，但 README 仍殘留 Contentlayer 描述且缺少 .env.example。",
        findings: [
          "README 清楚記錄了本機開發流程，但技術棧欄位仍列出舊的 Contentlayer 而非 content-collections。",
          "siteMetadata.ts 引用了 NEXT_GA_ID、NEXT_PUBLIC_GISCUS_* 與 /static/images/logo.png，但根目錄沒有 .env.example。",
        ],
        gaps: ["缺少記錄 Analytics 與 Giscus 環境變數的 .env.example 範本檔。"],
      },
      testing_ci: {
        title: "測試與 CI (Testing & CI)",
        headline:
          "已設定本機 lint／format 指令，但尚未建置 GitHub Actions CI 或自動化測試套件。",
        findings: [
          "package.json 提供 build 與 lint 指令，但未整合測試框架或 GitHub Actions workflow。",
        ],
        gaps: [
          ".github/workflows/ 下尚無 GitHub Actions CI workflow。",
          "專案尚未配置 Vitest 或 Playwright 自動化測試。",
        ],
      },
    },
  },
  "nextjs-monorepo": {
    badge: "預算上限示範",
    cards: {
      architecture: {
        title: "架構與入口 (Architecture)",
        headline:
          "大型 pnpm + Turborepo Monorepo，整合 TypeScript 套件與 Rust/SWC crates。",
        findings: [
          "Workspace 透過 Turborepo 協調 packages/*、crates/* 與測試工具鏈。",
        ],
        gaps: ["受限於 Quick（8 檔）預算，尚未抽樣檢視 Rust crates/ 內部實作。"],
      },
      dependencies: {
        title: "依賴與工具鏈 (Dependencies)",
        headline:
          "以 pnpm workspace + Turborepo 編排 Node 與 Rust 建置腳本。",
        findings: [
          "根目錄與核心套件 manifest 負責統籌 lint、typecheck 與 SWC 建置流程。",
        ],
        gaps: ["根目錄 package.json 超過 16,000 字元上限而截斷。"],
      },
      docs_config: {
        title: "文件與設定 (Docs & Config)",
        headline: "根目錄具備完整的 README 與貢獻者指南。",
        findings: [
          "根目錄 Markdown 文件清楚說明了新人上手與 PR 規範。",
        ],
        gaps: ["達到 8/8 讀檔上限後，未再抽樣讀取 docs/ 目錄內容。"],
      },
      testing_ci: {
        title: "測試與 CI (Testing & CI)",
        headline: "檔案樹中偵測到 GitHub workflow 檔案，但因達預算上限未讀取 YAML 內容。",
        findings: [
          ".github/workflows/ 下存在多份 workflow 定義（僅由檔案樹索引驗證存在）。",
        ],
        gaps: ["達到 8/8 檔案上限後，無法進一步檢視 workflow YAML 內部設定。"],
      },
    },
  },
};

export function getPresetBadge(
  presetId: string,
  defaultBadge: string,
  locale: Locale
): string {
  if (locale === "en") return defaultBadge;
  return ZH_TW_PRESET_OVERLAY[presetId]?.badge ?? defaultBadge;
}

export function localizePresetCards(
  presetId: string,
  cards: Partial<Record<InspectionDimension, AuditCard>>,
  locale: Locale
): Partial<Record<InspectionDimension, AuditCard>> {
  if (locale === "en") return cards;
  const overlay = ZH_TW_PRESET_OVERLAY[presetId];
  if (!overlay) return cards;

  const localized: Partial<Record<InspectionDimension, AuditCard>> = {};
  for (const [dimKey, card] of Object.entries(cards) as Array<
    [InspectionDimension, AuditCard | undefined]
  >) {
    if (!card) continue;
    const cardOv = overlay.cards[dimKey];
    if (!cardOv) {
      localized[dimKey] = card;
      continue;
    }
    localized[dimKey] = {
      ...card,
      title: cardOv.title,
      headline: cardOv.headline,
      findings: card.findings.map((finding, idx) => ({
        ...finding,
        claim: cardOv.findings[idx] ?? finding.claim,
      })),
      gaps: cardOv.gaps.length > 0 || card.gaps.length === 0 ? [...cardOv.gaps] : card.gaps,
    };
  }
  return localized;
}
