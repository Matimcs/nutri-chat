import { NextRequest, NextResponse } from "next/server";
import { getTodayTotals } from "@/lib/sheets";
import { sendPush } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Recordatorio diario: si el usuario NO registró calorías quemadas hoy,
// le manda una notificación push preguntándole.
// Vercel Cron llama a este endpoint con "Authorization: Bearer <CRON_SECRET>".
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get("authorization");
    const qs = req.nextUrl.searchParams.get("secret");
    if (auth !== `Bearer ${secret}` && qs !== secret) {
      return NextResponse.json({ error: "No autorizado." }, { status: 401 });
    }
  }

  try {
    const totals = await getTodayTotals();

    if (totals.quemadas_registradas) {
      return NextResponse.json({
        skipped: true,
        reason: "Ya registró calorías quemadas hoy.",
      });
    }

    const sent = await sendPush({
      title: "🔥 ¿Cuánto quemaste hoy?",
      body: "Registra las calorías quemadas de tu reloj para ver tu balance del día.",
      url: "/?ask=burned",
    });

    return NextResponse.json({ sent, quemadas_registradas: false });
  } catch (e: any) {
    console.error("GET /api/cron/remind error:", e);
    return NextResponse.json(
      { error: e?.message || "Error en el recordatorio." },
      { status: 500 }
    );
  }
}
