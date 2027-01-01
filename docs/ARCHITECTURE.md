# Repo X-Ray — 架構與事件契約規格

## 總覽

Repo X-Ray 是一個採 Single-POST、非 Chatbox 設計的公開 GitHub Repo 體檢與 Onboarding Agent，使用 Next.js App Router、TypeScript、`@ag-ui/core`、`@ag-ui/client`、CopilotKit v2（headless）與 Vercel AI SDK 實作。

- **左欄（主畫面）**：Repo URL 輸入、Budget 檔位切換（`Quick 8` / `Standard 12` / `Deep 20`）、Preset Replay 選擇器，以及 4 張結構化體檢卡片（`architecture`、`dependencies`、`docs_config`、`testing_ci`），每條結論皆附鎖定 commit SHA 的 GitHub 檔案連結。
- **右欄（X-Ray Trace）**：透過 `AgentSubscriber` 即時顯示各階段步驟、工具生命週期（`start` → `end` → `result`）、路徑驗證器攔截紀錄與 Budget 消耗進度條。

## 已驗證技術棧版本

- `next@16.5.3`、`react@19.3.1`、`typescript@5.9`
- `@ag-ui/core@1.0.5`、`@ag-ui/client@1.0.5`
- `@copilotkit/react-core@1.93.2`（`/v2`、`/v2/headless`、`/v2/context`）、`@copilotkit/runtime@1.93.2`（`/v2`）
- `ai@7.1.23`（`@ai-sdk/anthropic`、`@ai-sdk/openai`、`@ai-sdk/google`）、`zod@3.25.76`、`vitest@5.1.2`

## 執行狀態機（Single-POST V1）

```text
idle
  -> scanning          （確定性抓取 repo metadata + tree + README/manifest；0 LLM token）
  -> inspecting        （有界工具呼叫迴圈 + 並行 readFile + 機械 Path Verifier）
  -> completed         （4 張體檢卡片皆通過驗證）
   | budget_exhausted  （觸及硬上限；停用讀檔工具並執行 1 次純綜合回合，保留已驗證證據與 gaps）
   | cancelled         （使用者點擊 Stop -> stopAgent + POST /api/runs/[runId]/cancel）
   | error             （HTTP 200 串流後的事件層 RUN_ERROR）
```

## AG-UI 1.0 事件對照表

| 領域事件 | AG-UI `EventType` | 用途與語意 |
|---|---|---|
| 任務開始 | `RUN_STARTED` | 啟動 X-Ray 計時器並綁定目前作用中的 `runId` |
| 階段邊界 | `STEP_STARTED` / `STEP_FINISHED` | 標記 `scan`、`inspect`、`synthesize` 三個階段 |
| 工具呼叫開始 | `TOOL_CALL_START` + `TOOL_CALL_ARGS` | 於 X-Ray 新增執行列（`streaming_args`） |
| 工具參數傳畢 | `TOOL_CALL_END` | 切換為 `executing`（僅代表參數收齊，非執行完成） |
| 工具結果回傳 | `TOOL_CALL_RESULT` | 記錄摘要、耗時、是否截斷或結構化錯誤碼 |
| 基準／最終狀態同步 | `STATE_SNAPSHOT` | 於 `scan` 完成與 Run 結束時同步完整 `InspectorState` |
| 卡片與預算更新 | `STATE_DELTA` | 以 RFC 6902 JSON Patch 更新 `/cards/<dimension>`（僅限驗證通過後）與 `/budget` |
| 遙測與驗證事件 | `CUSTOM` | 傳遞 `xray.step_metrics` 與 `xray.verifier_reject` payload |
| 任務結束 | `RUN_FINISHED` | 關閉串流；最終狀態以 `state.phase` 與 `state.terminationReason` 為準 |
| 串流層錯誤 | `RUN_ERROR` | 回報 GitHub rate limit、無效 BYOK key、主動中止或上游錯誤 |

## Budget 檔位與後端硬上限

| 檔位 | 最大讀檔數 | 最大步數 | 總字元上限 | 單檔截斷上限 |
|---|---:|---:|---:|---:|
| `quick` | 8 | 10 | 80,000 | 16,000 |
| `standard`（預設） | 12 | 14 | 120,000 | 16,000 |
| `deep` | 20 | 20 | 180,000 | 16,000 |

- 若 LLM 同一回合發出多個 `readFile` 呼叫，後端會透過 `Promise.all` 並行抓取（同時依序嚴格計數 `maxFiles` 與 `maxCharsTotal`）。
- `getRepoTree` 每次 Run 僅呼叫一次以建立完整目錄樹索引，不計入 `maxFiles` 額度。

## Harness 護欄與機械路徑驗證器

1. **唯讀工具集**：僅開放 `getRepoTree`、`readFile`、`listWorkflows`、`getRecentCommits`。二進位檔與 lockfile 預設拒絕並回傳結構化可恢復錯誤碼。
2. **機械路徑驗證器（`src/lib/agent/path-verifier.ts`）**：
   - 每張 `AuditCard` 草稿中的所有 `EvidenceRef.path` 都必須存在於鎖定 `commitSha` 的 `AuthoritativePathSet`。
   - `githubUrl` 由後端依據 `owner`、`name`、`commitSha` 與正規化 `path` 確定性組裝。
   - 若偵測到不存在路徑，直接退回卡片、發出 `CUSTOM("xray.verifier_reject")`，並將結構化工單回傳給模型於下一輪修正。
3. **停滯偵測（Stall Detection）**：連續 2 輪沒有新增任何有效證據，或重複出現相同驗證缺陷時，直接以 `stalled` 安全終止。

## 安全與維運邊界

- **BYOK 金鑰隔離**：金鑰僅透過 HTTP header（`X-BYOK-Provider`、`X-BYOK-Key`、選填 `X-BYOK-Model`）傳送，絕不寫入 `agent.state`、AG-UI 事件、log 或錯誤訊息。
- **GitHub API 速率限制**：未驗證呼叫每小時僅 60 次（Vercel 共用出口 IP 容易觸限）；支援伺服器端選配 `GITHUB_READONLY_TOKEN`（fine-grained public-read PAT，提升至 5,000 req/hr），並以不可變的 `owner/repo@commitSha:path` 快取回應。
- **Cancel 介面擴充點**：前端點擊 Stop 會同時呼叫 `copilotkit.stopAgent({ agent })` 與 `POST /api/runs/[runId]/cancel`，後端以可抽換的 `CancelStore` 介面實作（V1 使用 `InMemoryCancelStore`，V2 可接 Redis 並搭配 Resumable SSE）。
