import { NextResponse } from "next/server";
import { getTodayTotals } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const totals = await getTodayTotals();
    return NextResponse.json({ totals });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Error consultando el total del día." },
      { status: 500 }
    );
  }
}
