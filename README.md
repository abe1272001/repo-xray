# Repo X-Ray

公開 GitHub Repository 健康度體檢與 Onboarding Agent，基於 **AG-UI 1.0**、**CopilotKit v2（headless）**、**Vercel AI SDK** 與 **Next.js App Router** 建置。

不採用通用聊天框（Chatbox）介面，而是以左右雙欄呈現：左欄即時串流 4 張結構化體檢卡片（附鎖定 commit SHA 的真實 GitHub 檔案連結），右欄以 **X-Ray Execution Trace** 完整透明地呈現每次唯讀工具呼叫、Budget 消耗與機械路徑驗證紀錄。

## 核心特色

- **Single-POST AG-UI 串流**：單次點擊完成 `scan`（確定性 GitHub API 預掃描，0 LLM token）→ `inspect`（有界工具呼叫迴圈）→ `completed` / `budget_exhausted`。
- **X-Ray Execution Trace**：透過 `AgentSubscriber` 即時追蹤 `STEP_*`、`TOOL_CALL_*`、`STATE_DELTA` 與自訂遙測／驗證事件。
- **Zero Hallucinated Path 機械驗證器**：每張體檢卡片輸出的檔案路徑皆須通過鎖定 commit SHA 的目錄樹白名單驗證；偵測到不存在路徑時會攔截卡片並送出結構化工單要求模型修正。
- **可調式 Budget 護欄**：提供 `Quick (8)` / `Standard (12)` / `Deep (20)` 三段讀檔額度（後端硬上限 20 檔），觸頂時乾淨降級為 `budget_exhausted` 並保留既有已驗證證據。
- **免 Key Preset Replay + BYOK**：內建錄製好的 AG-UI 事件回放（走與即時執行完全相同的 reducer）；即時掃描支援瀏覽器 BYOK（金鑰僅經由 HTTP Header 傳遞，不寫入 `agent.state` 或伺服器紀錄）。

## 架構說明

完整的 Single-POST 狀態機、AG-UI 1.0 事件對照、Harness 護欄與安全邊界請見 [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)。

## 本地開發

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

## 驗證指令

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
```
