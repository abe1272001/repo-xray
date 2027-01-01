import {
  CopilotRuntime,
  InMemoryAgentRunner,
  createCopilotRuntimeHandler,
} from "@copilotkit/runtime/v2";
import { extractByokConfigFromHeaders } from "@/lib/agent/llm-provider";
import { RepoInspectorAgent } from "@/lib/agent/repo-inspector-agent";

const runtime = new CopilotRuntime({
  runner: new InMemoryAgentRunner(),
  agents: ({ request }) => {
    const byokConfig = extractByokConfigFromHeaders(request.headers);
    const githubToken =
      request.headers.get("x-gh-token")?.trim() ||
      process.env.GITHUB_READONLY_TOKEN ||
      undefined;

    return {
      repo_xray: new RepoInspectorAgent({
        agentId: "repo_xray",
        byokConfig,
        githubToken,
        requestSignal: request.signal,
      }),
    };
  },
});

const handler = createCopilotRuntimeHandler({
  runtime,
  basePath: "/api/copilotkit",
});

export async function GET(request: Request): Promise<Response> {
  return handler(request);
}

export async function POST(request: Request): Promise<Response> {
  return handler(request);
}
