import { NextRequest, NextResponse } from "next/server";
import { setBurned } from "@/lib/sheets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const calorias = Math.round(Number(body.calorias));
    if (!Number.isFinite(calorias) || calorias < 0 || calorias > 20000) {
      return NextResponse.json(
        { error: "Número de calorías quemadas no válido." },
        { status: 400 }
      );
    }
    const totals = await setBurned(calorias);
    return NextResponse.json({ totals });
  } catch (e: any) {
    console.error("POST /api/burned error:", e);
    return NextResponse.json(
      { error: e?.message || "Error registrando las calorías quemadas." },
      { status: 500 }
    );
  }
}
