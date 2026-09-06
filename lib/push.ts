import webpush from "web-push";
import { getConfig, setConfig } from "./sheets";

const SUB_KEY = "push_subscription";

function configureVapid() {
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "https://nutri-chat.vercel.app";
  if (!pub || !priv) throw new Error("Faltan llaves VAPID en el entorno.");
  webpush.setVapidDetails(subject, pub, priv);
}

export async function savePushSubscription(sub: any) {
  await setConfig(SUB_KEY, JSON.stringify(sub));
}

export async function getPushSubscription(): Promise<any | null> {
  const raw = await getConfig(SUB_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Envía una notificación push a la suscripción guardada. Devuelve true si se envió. */
export async function sendPush(payload: {
  title: string;
  body: string;
  url?: string;
}): Promise<boolean> {
  const sub = await getPushSubscription();
  if (!sub) return false;
  configureVapid();
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload));
    return true;
  } catch (e: any) {
    // 404/410 = suscripción expirada: la borramos.
    if (e?.statusCode === 404 || e?.statusCode === 410) {
      await setConfig(SUB_KEY, "");
    }
    console.error("sendPush error:", e?.statusCode, e?.body || e?.message);
    return false;
  }
}
