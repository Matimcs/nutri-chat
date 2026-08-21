"use client";

import { useEffect, useRef, useState } from "react";
import type { MealAnalysis } from "@/lib/gemini";

interface Totals {
  fecha: string;
  calorias: number;
  proteina_g: number;
  carbos_g: number;
  grasa_g: number;
  comidas: number;
}

interface LastMeal {
  row: number;
  fecha: string;
  hora: string;
  summary: string;
}

interface ConfirmData {
  analysis: MealAnalysis; // comida corregida propuesta
  originalText: string; // texto original del mensaje (por si dice "es nueva")
  target: LastMeal; // comida anterior a corregir
}

type MealStatus = "saved" | "preview" | "corrected";

type Msg =
  | { role: "user"; text?: string; image?: string }
  | {
      role: "assistant";
      analysis?: MealAnalysis;
      error?: string;
      loading?: boolean;
      status?: MealStatus;
      confirm?: ConfirmData;
    };

function buildSummary(a: MealAnalysis): string {
  const items = a.alimentos.map((x) => `${x.nombre} (${x.cantidad})`).join(", ");
  return `${a.resumen} | Alimentos: ${items} | Total ${a.total_calorias} kcal | Comida del plan: ${a.comida_plan}`;
}

// Meta diaria por defecto (editable luego con el plan nutricional)
const META_KCAL = Number(process.env.NEXT_PUBLIC_META_KCAL) || 2000;

async function fileToCompressedBase64(
  file: File
): Promise<{ base64: string; mime: string; dataUrl: string }> {
  const dataUrl: string = await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = rej;
    r.readAsDataURL(file);
  });

  const img = document.createElement("img");
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = dataUrl;
  });

  const max = 1024;
  let { width, height } = img;
  if (width > max || height > max) {
    const scale = max / Math.max(width, height);
    width = Math.round(width * scale);
    height = Math.round(height * scale);
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  canvas.getContext("2d")!.drawImage(img, 0, 0, width, height);
  const out = canvas.toDataURL("image/jpeg", 0.8);
  return { base64: out.split(",")[1], mime: "image/jpeg", dataUrl: out };
}

export default function Home() {
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [totals, setTotals] = useState<Totals | null>(null);
  const [pending, setPending] = useState(false);
  const [pendingImage, setPendingImage] = useState<{
    base64: string;
    mime: string;
    dataUrl: string;
  } | null>(null);
  const [lastMeal, setLastMeal] = useState<LastMeal | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch("/api/today")
      .then((r) => r.json())
      .then((d) => d.totals && setTotals(d.totals))
      .catch(() => {});
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function handlePickImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const img = await fileToCompressedBase64(file);
      setPendingImage(img);
    } catch {
      alert("No pude leer la imagen.");
    }
    e.target.value = "";
  }

  async function send() {
    if (pending) return;
    const text = input.trim();
    if (!text && !pendingImage) return;

    const userMsg: Msg = {
      role: "user",
      text: text || undefined,
      image: pendingImage?.dataUrl,
    };
    setMessages((m) => [...m, userMsg, { role: "assistant", loading: true }]);
    setInput("");
    const img = pendingImage;
    setPendingImage(null);
    setPending(true);
    const prev = lastMeal; // comida anterior (para detectar corrección)

    try {
      const res = await fetch("/api/meal", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: text || undefined,
          imageBase64: img?.base64,
          imageMimeType: img?.mime,
          previousMeal: prev?.summary,
        }),
      });
      const data = await res.json();
      setMessages((m) => {
        const copy = [...m];
        if (res.ok && data.needsConfirm && prev) {
          copy[copy.length - 1] = {
            role: "assistant",
            confirm: {
              analysis: data.analysis,
              originalText: text,
              target: prev,
            },
          };
        } else if (res.ok) {
          copy[copy.length - 1] = {
            role: "assistant",
            analysis: data.analysis,
            status: "saved",
          };
        } else {
          copy[copy.length - 1] = {
            role: "assistant",
            error: data.error || "Error",
          };
        }
        return copy;
      });
      if (res.ok && !data.needsConfirm) {
        if (data.totals) setTotals(data.totals);
        setLastMeal({
          row: data.row,
          fecha: data.fecha,
          hora: data.hora,
          summary: buildSummary(data.analysis),
        });
      }
    } catch (e: any) {
      setMessages((m) => {
        const copy = [...m];
        copy[copy.length - 1] = {
          role: "assistant",
          error: "No pude conectar con el servidor.",
        };
        return copy;
      });
    } finally {
      setPending(false);
    }
  }

  // Resuelve una confirmación de corrección.
  // decision "update": corrige la fila anterior. "new": guarda como comida nueva.
  async function resolveConfirm(
    index: number,
    c: ConfirmData,
    decision: "update" | "new"
  ) {
    if (pending) return;
    setPending(true);
    setMessages((m) => {
      const copy = [...m];
      copy[index] = { role: "assistant", loading: true };
      return copy;
    });

    try {
      let data: any;
      if (decision === "update") {
        const res = await fetch("/api/meal/apply", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            analysis: c.analysis,
            decision: "update",
            row: c.target.row,
            fecha: c.target.fecha,
            hora: c.target.hora,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error");
        setMessages((m) => {
          const copy = [...m];
          copy[index] = {
            role: "assistant",
            analysis: c.analysis,
            status: "corrected",
          };
          return copy;
        });
        setLastMeal({
          row: c.target.row,
          fecha: c.target.fecha,
          hora: c.target.hora,
          summary: buildSummary(c.analysis),
        });
      } else {
        // "No, es comida nueva": reanaliza el texto original como comida fresca.
        const res = await fetch("/api/meal", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text: c.originalText, forceNew: true }),
        });
        data = await res.json();
        if (!res.ok) throw new Error(data.error || "Error");
        setMessages((m) => {
          const copy = [...m];
          copy[index] = {
            role: "assistant",
            analysis: data.analysis,
            status: "saved",
          };
          return copy;
        });
        setLastMeal({
          row: data.row,
          fecha: data.fecha,
          hora: data.hora,
          summary: buildSummary(data.analysis),
        });
      }
      if (data.totals) setTotals(data.totals);
    } catch (e: any) {
      setMessages((m) => {
        const copy = [...m];
        copy[index] = {
          role: "assistant",
          error: e?.message || "No pude aplicar la acción.",
        };
        return copy;
      });
    } finally {
      setPending(false);
    }
  }

  const kcal = totals?.calorias || 0;
  const pct = Math.min(100, Math.round((kcal / META_KCAL) * 100));

  return (
    <div className="flex flex-col h-[100dvh] bg-neutral-950 text-neutral-100">
      {/* Header con total del día */}
      <header className="shrink-0 px-4 pt-4 pb-3 border-b border-neutral-800 bg-neutral-900/60 backdrop-blur">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold flex items-center gap-2">
              🥗 NutriChat
            </h1>
            <p className="text-xs text-neutral-400">
              {totals?.fecha ? `Hoy · ${totals.fecha}` : "Cargando..."}
            </p>
          </div>
          <div className="text-right">
            <div className="text-2xl font-bold tabular-nums text-emerald-400">
              {kcal}
              <span className="text-sm text-neutral-500 font-normal">
                {" "}/ {META_KCAL} kcal
              </span>
            </div>
            <div className="text-[11px] text-neutral-400 tabular-nums">
              P {totals?.proteina_g ?? 0}g · C {totals?.carbos_g ?? 0}g · G{" "}
              {totals?.grasa_g ?? 0}g · {totals?.comidas ?? 0} comidas
            </div>
          </div>
        </div>
        <div className="mt-2 h-2 rounded-full bg-neutral-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </header>

      {/* Chat */}
      <main className="flex-1 overflow-y-auto px-3 py-4 space-y-3">
        {messages.length === 0 && (
          <div className="text-center text-neutral-500 text-sm mt-10 px-6">
            <p className="mb-2 text-4xl">🍽️</p>
            <p>Escribe lo que comiste o manda una foto del plato.</p>
            <p className="mt-1 text-xs text-neutral-600">
              Ej: “2 huevos revueltos, una tostada con palta y un café con leche”
            </p>
          </div>
        )}

        {messages.map((m, i) =>
          m.role === "user" ? (
            <div key={i} className="flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-emerald-600 px-3 py-2 text-sm">
                {m.image && (
                  <img
                    src={m.image}
                    alt="comida"
                    className="rounded-lg mb-2 max-h-52 object-cover"
                  />
                )}
                {m.text}
              </div>
            </div>
          ) : (
            <div key={i} className="flex justify-start">
              <div className="max-w-[90%] rounded-2xl rounded-bl-sm bg-neutral-800 px-3 py-2 text-sm">
                {m.loading && (
                  <span className="text-neutral-400 animate-pulse">
                    Analizando… 🤔
                  </span>
                )}
                {m.error && <span className="text-red-400">⚠️ {m.error}</span>}
                {m.analysis && <AnalysisCard a={m.analysis} status={m.status} />}
                {m.confirm && (
                  <div>
                    <p className="text-xs text-amber-300 mb-2">
                      ✏️ Parece una corrección de tu comida anterior. Así
                      quedaría:
                    </p>
                    <AnalysisCard a={m.confirm.analysis} status="preview" />
                    <p className="text-xs text-neutral-300 mt-2 mb-1.5">
                      ¿Corrijo la comida anterior?
                    </p>
                    <div className="flex gap-2">
                      <button
                        onClick={() => resolveConfirm(i, m.confirm!, "update")}
                        disabled={pending}
                        className="flex-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium disabled:opacity-40 active:scale-95"
                      >
                        ✓ Sí, corregir
                      </button>
                      <button
                        onClick={() => resolveConfirm(i, m.confirm!, "new")}
                        disabled={pending}
                        className="flex-1 rounded-lg bg-neutral-700 px-3 py-1.5 text-xs font-medium disabled:opacity-40 active:scale-95"
                      >
                        Es comida nueva
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )
        )}
        <div ref={bottomRef} />
      </main>

      {/* Barra de entrada */}
      <footer className="shrink-0 border-t border-neutral-800 bg-neutral-900 px-3 py-2">
        {pendingImage && (
          <div className="mb-2 flex items-center gap-2">
            <img
              src={pendingImage.dataUrl}
              className="h-14 w-14 rounded-lg object-cover"
              alt="preview"
            />
            <button
              onClick={() => setPendingImage(null)}
              className="text-xs text-neutral-400 underline"
            >
              quitar foto
            </button>
          </div>
        )}
        <div className="flex items-end gap-2">
          <button
            onClick={() => fileRef.current?.click()}
            className="shrink-0 h-10 w-10 rounded-full bg-neutral-800 text-lg grid place-items-center active:scale-95"
            aria-label="Adjuntar foto"
          >
            📷
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handlePickImage}
            className="hidden"
          />
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send();
              }
            }}
            rows={1}
            placeholder="¿Qué comiste?"
            className="flex-1 resize-none rounded-2xl bg-neutral-800 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-emerald-500 max-h-32"
          />
          <button
            onClick={send}
            disabled={pending || (!input.trim() && !pendingImage)}
            className="shrink-0 h-10 w-10 rounded-full bg-emerald-600 text-lg grid place-items-center disabled:opacity-40 active:scale-95"
            aria-label="Enviar"
          >
            {pending ? "⏳" : "➤"}
          </button>
        </div>
      </footer>
    </div>
  );
}

const ADH_STYLE: Record<string, { box: string; icon: string }> = {
  bien: { box: "bg-emerald-500/15 text-emerald-300 border-emerald-500/30", icon: "✓" },
  parcial: { box: "bg-amber-500/15 text-amber-300 border-amber-500/30", icon: "⚠️" },
  fuera: { box: "bg-red-500/15 text-red-300 border-red-500/30", icon: "✕" },
};

function AnalysisCard({
  a,
  status = "saved",
}: {
  a: MealAnalysis;
  status?: MealStatus;
}) {
  const adh = ADH_STYLE[a.adherencia_nivel] || ADH_STYLE.parcial;
  return (
    <div>
      <div className="flex items-center justify-between gap-2 mb-1">
        <p className="font-medium">{a.resumen}</p>
        {a.comida_plan && a.comida_plan !== "Otro" && (
          <span className="shrink-0 text-[10px] uppercase tracking-wide text-neutral-500">
            {a.comida_plan}
          </span>
        )}
      </div>
      <div className="rounded-lg bg-neutral-900/70 divide-y divide-neutral-800 my-2">
        {a.alimentos.map((f, i) => (
          <div key={i} className="flex justify-between px-2 py-1 text-xs">
            <span className="text-neutral-300">
              {f.nombre}{" "}
              <span className="text-neutral-500">({f.cantidad})</span>
            </span>
            <span className="tabular-nums text-neutral-400">
              {f.calorias} kcal
            </span>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs">
        <span className="font-semibold text-emerald-400">
          {a.total_calorias} kcal
        </span>
        <span className="text-neutral-400">P {a.total_proteina_g}g</span>
        <span className="text-neutral-400">C {a.total_carbos_g}g</span>
        <span className="text-neutral-400">G {a.total_grasa_g}g</span>
      </div>
      {a.adherencia && (
        <div
          className={`mt-2 flex items-start gap-1.5 rounded-lg border px-2 py-1.5 text-xs ${adh.box}`}
        >
          <span>{adh.icon}</span>
          <span>{a.adherencia}</span>
        </div>
      )}
      {a.nota && (
        <p className="mt-1 text-[11px] text-neutral-500 italic">{a.nota}</p>
      )}
      {status === "saved" && (
        <p className="mt-1 text-[10px] text-emerald-600">
          ✓ Guardado en tu planilla
        </p>
      )}
      {status === "corrected" && (
        <p className="mt-1 text-[10px] text-emerald-500">
          ✓ Corregido en tu planilla
        </p>
      )}
    </div>
  );
}
