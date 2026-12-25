import { MaintenanceService } from "@muschio/api";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  const status = await MaintenanceService.getStatus();
  return NextResponse.json(status, { headers: { "Cache-Control": "no-store" } });
}
