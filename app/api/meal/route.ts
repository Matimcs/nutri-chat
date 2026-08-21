import { NextRequest, NextResponse } from "next/server";
import { analyzeMeal } from "@/lib/gemini";
import { appendMeal, getTodayTotals } from "@/lib/sheets";
import { PLAN_CONTEXT } from "@/lib/plan";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const text: string | undefined = body.text?.trim() || undefined;
    const imageBase64: string | undefined = body.imageBase64 || undefined;
    const imageMimeType: string | undefined = body.imageMimeType || undefined;
    const previousMeal: string | undefined = body.previousMeal || undefined;
    const forceNew: boolean = body.forceNew === true;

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
      // Solo pasamos la comida anterior si NO estamos forzando comida nueva.
      previousMeal: forceNew ? undefined : previousMeal,
    });

    // Si la IA detectó una corrección, NO guardamos todavía: pedimos confirmación.
    if (analysis.es_correccion && !forceNew) {
      return NextResponse.json({ needsConfirm: true, analysis });
    }

    const { fecha, hora, row } = await appendMeal(analysis);
    const totals = await getTodayTotals();

    return NextResponse.json({ analysis, fecha, hora, row, totals });
  } catch (e: any) {
    console.error("POST /api/meal error:", e);
    return NextResponse.json(
      { error: e?.message || "Error inesperado procesando la comida." },
      { status: 500 }
    );
  }
}
