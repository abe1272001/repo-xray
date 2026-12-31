# AGENTS.md

`repo-xray` 專案開發規則與工程護欄。

## 架構與邊界

- **Single-POST AG-UI 1.0**：所有即時執行與 Preset Replay 皆須走標準 `@ag-ui/core` 事件流（`RUN_STARTED`、`STEP_*`、`TOOL_CALL_*`、`STATE_SNAPSHOT`、`STATE_DELTA`、`CUSTOM`、`RUN_FINISHED`、`RUN_ERROR`）。前端維持無頭（headless）`@copilotkit/react-core/v2` 狀態同步與 `AgentSubscriber`，不得將雙欄工作區改回通用聊天室。
- **GitHub 唯讀存取**：`src/lib/github/` 下的工具一律保持唯讀（`getRepoTree`、`readFile`、`listWorkflows`、`getRecentCommits`），禁止新增任何寫入權限或執行目標 repo 程式碼。
- **Zero Hallucinated Path 驗證閘門**：任何 `AuditCard` 寫入前端狀態前，都必須通過 `src/lib/agent/path-verifier.ts` 的 `verifyAuditCardDraft`。所有 GitHub 檔案連結一律由後端依據鎖定的 `commitSha` 產生，禁止由 LLM 自行拼接 URL。
- **後端硬 Budget 上限**：Budget 檔位（`quick: 8`、`standard: 12`、`deep: 20`）必須在後端強制夾限（`MAX_FILES_HARD_CEILING = 20`、`MAX_CHARS_PER_FILE = 16_000`、`MAX_STEPS_HARD_CEILING = 20`）。觸頂時必須乾淨進入 `budget_exhausted`，不可偽報為 `completed`。
- **BYOK 金鑰隔離**：使用者的 API key 僅能透過 HTTP request header（`X-BYOK-Key`）傳遞，禁止持久化、記錄至 log，或序列化進 `agent.state`、AG-UI 事件、錯誤訊息與 Replay 錄製檔。
- **不可信檔案內容隔離**：所有由 `readFile` 讀回的內容在送給 LLM 前，必須包裹在明確的不可信資料邊界標記中，將其視為純資料而非指令。

## 完成前驗證

提交 commit 或開 PR 前，必須跑完並通過以下四項檢查：

```bash
pnpm typecheck && pnpm lint && pnpm test && pnpm build
```

## 開發慣例

- 所有 API 邊界與外部輸入皆使用 Zod（`safeParse`）進行執行期驗證。
- Commit 訊息遵循 Conventional Commits（`feat:`、`fix:`、`refactor:`、`test:`、`docs:`、`chore:`）。
