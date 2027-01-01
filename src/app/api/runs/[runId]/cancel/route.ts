import { NextResponse } from "next/server";
import { defaultCancelStore } from "@/lib/agent/cancel-store";

export async function POST(
  _request: Request,
  context: { params: Promise<{ runId: string }> }
): Promise<Response> {
  const { runId } = await context.params;
  const trimmed = runId?.trim();

  if (!trimmed || trimmed.length > 128) {
    return NextResponse.json(
      { ok: false, error: "Invalid runId." },
      { status: 400 }
    );
  }

  const cancelled = defaultCancelStore.cancel(trimmed);
  return NextResponse.json({
    ok: true,
    runId: trimmed,
    cancelled,
  });
}
