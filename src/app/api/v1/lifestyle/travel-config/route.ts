import { NextResponse } from "next/server";

import { getTravelConfig } from "@/server/services/travel-config-service";

import { handleV1 } from "../../_lib/handler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET(request: Request): Promise<NextResponse> {
  return handleV1(request, async (ctx) => NextResponse.json(await getTravelConfig(ctx)));
}
