import { NextRequest, NextResponse } from "next/server";
import type { MealAnalysis } from "@/lib/gemini";
import { appendMeal, updateMeal, getTodayTotals } from "@/lib/sheets";

export const runtime = "nodejs";
export const maxDuration = 30;

// Persiste una decisión de corrección ya confirmada por el usuario.
// decision "update": sobrescribe la fila anterior con la comida corregida.
// decision "new": guarda el análisis como una comida nueva (append).
export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const analysis: MealAnalysis = body.analysis;
    const decision: "update" | "new" = body.decision;

    if (!analysis || !decision) {
      return NextResponse.json(
        { error: "Faltan datos (analysis/decision)." },
        { status: 400 }
      );
    }

    let result;
    if (decision === "update") {
      const row = Number(body.row);
      const fecha: string = body.fecha;
      const hora: string = body.hora;
      if (!row || !fecha || !hora) {
        return NextResponse.json(
          { error: "Faltan datos de la fila a corregir (row/fecha/hora)." },
          { status: 400 }
        );
      }
      result = await updateMeal(analysis, row, fecha, hora);
    } else {
      result = await appendMeal(analysis);
    }

    const totals = await getTodayTotals();
    return NextResponse.json({ ...result, analysis, totals });
  } catch (e: any) {
    console.error("POST /api/meal/apply error:", e);
    return NextResponse.json(
      { error: e?.message || "Error aplicando la corrección." },
      { status: 500 }
    );
  }
}
