# Repo X-Ray

- **線上體驗**：https://xray.abechen.com
- **公開 Eval 基準報告**：https://xray.abechen.com/evals

以公開 GitHub Repository 健檢作為載體，展示一套可上線的 **Production Agent Workflow**（**Harness 控管 + AG-UI 狀態同步 + Eval 與上線護欄**），基於 **AG-UI 1.0**、**CopilotKit v2（headless）**、**Vercel AI SDK v7** 與 **Next.js 16 App Router** 建置。

不採用通用聊天框（Chatbox）介面，而是以左右雙欄呈現：左欄即時串流 4 張結構化審查卡片（附鎖定 commit SHA 的真實 GitHub 檔案連結），右欄以 **X-Ray Execution Trace** 完整透明地呈現每次唯讀工具呼叫、預算消耗與機械路徑驗證紀錄。支援 **EN / 繁體中文** 雙語介面與 LLM 輸出語言切換。

## 核心工程設計

- **Harness 硬邊界與優雅降級**：Phase 1 先以 0 LLM token 鎖定 `commitSha` 與廣度優先檔案樹；Phase 2 嚴格控管檔數（`Quick 8` / `Standard 12` / `Deep 20`）、總字元數（並行前原子預留）、最大步數與 45 秒 wall-clock deadline，觸頂自動停用讀取工具並跑 1 輪 `synthesize` 彙整，將未檢視區域誠實寫進 `Gaps`。
- **Mechanical Path Verifier（Post-Verifier Invariant）**：模型提交卡片時須通過鎖定 SHA 的白名單路徑比對、讀檔行數邊界檢查與後端證據等級推導（`readFile` / `workflow` / `tree`）；偵測到不存在路徑時退件並回傳結構化工單要求模型重寫，且由伺服器端組裝 GitHub permalink。
- **Single-POST AG-UI 雙模式架構**：透過單次 POST SSE 推播標準 AG-UI 1.0 事件（`STATE_SNAPSHOT`、`STATE_DELTA`、`TOOL_CALL_*`、`CUSTOM`），讓 **Live BYOK** 與零金鑰 **Preset Replay**（內建靜態 AG-UI 示範事件重播，展示 Verifier 攔截與 Budget 觸頂情境）共用同一套純函式 Event Reducer。
- **公開上線安全與動態目錄**：BYOK 金鑰僅暫存於瀏覽器記憶體並走 HTTP Header 傳遞（不寫入 `agent.state`、storage 或伺服器紀錄）；強制拒絕非公開 GitHub repo；即時抓取 `models.dev` 同步模型清單與定價；搭配 Vercel `supportsCancellation` 與邊緣 Firewall 限流。
- **自動化 Eval 與 `/evals`**：提供 `pnpm eval` CLI 以相同管線跨 6 個公開 repo 量化評測並更新公開報表頁面。

## 已知限制（Known Limits）

- 僅支援公開 GitHub repository（後端於 `getRepoMeta` 強制驗證 `private !== true`）；大於 1MB 的單檔受 GitHub Contents API 限制會自動略過。
- Mechanical Path Verifier 保證**引用路徑真實存在**與**行號不超出已讀範圍**，但不對結論語意正確性做自動證明（仍受限於選用模型的推論能力）。
- Vercel Hobby Serverless Function `maxDuration` 為 60 秒；後端於 45 秒觸發 wall-clock deadline 進入最後彙整以盡量保留成果。跨 instance 取消仰賴 Vercel `supportsCancellation`（client 中斷串流觸發 `request.signal`），未架設外部 Redis 狀態。

## 架構說明

完整的 Single-POST 狀態機、AG-UI 1.0 事件對照、Harness 護欄與安全邊界請見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 本地開發

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

## 驗證與評測指令

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build

# 執行 6-repo Live Eval（需於 .env.local 設定對應 LLM API key）
pnpm eval --provider google --model gemini-3.5-flash-lite
```
