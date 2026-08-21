import { NextRequest, NextResponse } from "next/server";
import { analyzeMeal } from "@/lib/gemini";
import { appendMeal, getTodayTotals } from "@/lib/sheets";
import { PLAN_CONTEXT } from "@/lib/plan";

export const runtime = "nodejs";
export const maxDuration = 30;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text: string | undefined = body.text?.trim() || undefined;
    const imageBase64: string | undefined = body.imageBase64 || undefined;
    const imageMimeType: string | undefined = body.imageMimeType || undefined;

    if (!text && !imageBase64) {
      return NextResponse.json(
        { error: "Escribe qué comiste o adjunta una foto." },
        { status: 400 }
      );
    }

    const analysis = await analyzeMeal({
      text,
      imageBase64,
      imageMimeType,
      planContext: PLAN_CONTEXT,
    });
    const { fecha, hora } = await appendMeal(analysis);
    const totals = await getTodayTotals();

    return NextResponse.json({ analysis, fecha, hora, totals });
  } catch (e: any) {
    console.error("POST /api/meal error:", e);
    return NextResponse.json(
      { error: e?.message || "Error inesperado procesando la comida." },
      { status: 500 }
    );
  }
}
