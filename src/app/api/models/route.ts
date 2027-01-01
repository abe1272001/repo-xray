import { NextResponse } from "next/server";
import { getModelCatalog } from "@/lib/agent/model-catalog";

export async function GET(): Promise<Response> {
  const catalog = await getModelCatalog();
  return NextResponse.json(catalog, {
    headers: {
      "Cache-Control": "public, max-age=3600, s-maxage=21600",
    },
  });
}
