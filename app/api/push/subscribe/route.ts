import { NextRequest, NextResponse } from "next/server";
import { savePushSubscription } from "@/lib/push";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const sub = body.subscription;
    if (!sub || !sub.endpoint) {
      return NextResponse.json(
        { error: "Suscripción inválida." },
        { status: 400 }
      );
    }
    await savePushSubscription(sub);
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    console.error("POST /api/push/subscribe error:", e);
    return NextResponse.json(
      { error: e?.message || "Error guardando la suscripción." },
      { status: 500 }
    );
  }
}
