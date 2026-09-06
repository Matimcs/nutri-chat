import { google } from "googleapis";
import type { MealAnalysis } from "./gemini";

const SHEET_NAME = "Registro";
const HEADER = [
  "Fecha",
  "Hora",
  "Comida",
  "Descripción",
  "Alimentos (detalle)",
  "Calorías",
  "Proteína (g)",
  "Carbos (g)",
  "Grasa (g)",
  "Adherencia",
  "Nota IA",
];
// Índices de columnas (0-based) para lectura
const COL = { fecha: 0, calorias: 5, proteina: 6, carbos: 7, grasa: 8 };

function getAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  if (!email || !rawKey) {
    throw new Error(
      "Faltan GOOGLE_SERVICE_ACCOUNT_EMAIL o GOOGLE_PRIVATE_KEY en las variables de entorno."
    );
  }
  // En .env la private key va con \n escapados; los convertimos a saltos reales.
  const privateKey = rawKey.replace(/\\n/g, "\n");
  return new google.auth.JWT({
    email,
    key: privateKey,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
}

function getSheets() {
  return google.sheets({ version: "v4", auth: getAuth() });
}

function sheetId() {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("Falta GOOGLE_SHEET_ID en las variables de entorno.");
  return id;
}

// Zona horaria Chile para fecha/hora legibles
function nowParts() {
  const tz = process.env.APP_TIMEZONE || "America/Santiago";
  const fmt = (opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat("es-CL", { timeZone: tz, ...opts }).format(new Date());
  const fecha = fmt({ year: "numeric", month: "2-digit", day: "2-digit" }); // dd-mm-aaaa
  const hora = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
  return { fecha, hora };
}

/** Crea la pestaña y el encabezado si no existen. Idempotente. */
async function ensureSheet() {
  const sheets = getSheets();
  const spreadsheetId = sheetId();

  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = meta.data.sheets?.some(
    (s) => s.properties?.title === SHEET_NAME
  );

  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [{ addSheet: { properties: { title: SHEET_NAME } } }],
      },
    });
  }

  // Siempre asegura que el encabezado coincida con el código (idempotente).
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${SHEET_NAME}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [HEADER] },
  });
}

/** Agrega una comida analizada como una fila nueva. Devuelve la fila escrita. */
export async function appendMeal(analysis: MealAnalysis) {
  await ensureSheet();
  const sheets = getSheets();
  const { fecha, hora } = nowParts();

  const res = await sheets.spreadsheets.values.append({
    spreadsheetId: sheetId(),
    range: `${SHEET_NAME}!A1`,
    // RAW = guardar tal cual (texto). Evita que Sheets convierta "21-08-2026"
    // en un número de serie de fecha y rompa la comparación por día.
    valueInputOption: "RAW",
    insertDataOption: "INSERT_ROWS",
    requestBody: { values: [buildRow(analysis, fecha, hora)] },
  });

  const row = parseRowNumber(res.data.updates?.updatedRange);
  return { fecha, hora, row };
}

/** Sobrescribe una fila existente (para correcciones). Conserva fecha/hora originales. */
export async function updateMeal(
  analysis: MealAnalysis,
  rowNumber: number,
  fecha: string,
  hora: string
) {
  await ensureSheet();
  const sheets = getSheets();
  await sheets.spreadsheets.values.update({
    spreadsheetId: sheetId(),
    range: `${SHEET_NAME}!A${rowNumber}:K${rowNumber}`,
    valueInputOption: "RAW",
    requestBody: { values: [buildRow(analysis, fecha, hora)] },
  });
  return { fecha, hora, row: rowNumber };
}

/** Construye la fila del Sheet a partir de un análisis. */
function buildRow(analysis: MealAnalysis, fecha: string, hora: string) {
  const detalle = analysis.alimentos
    .map((a) => `${a.nombre} (${a.cantidad}) — ${a.calorias} kcal`)
    .join(" | ");
  return [
    fecha,
    hora,
    analysis.comida_plan,
    analysis.resumen,
    detalle,
    analysis.total_calorias,
    analysis.total_proteina_g,
    analysis.total_carbos_g,
    analysis.total_grasa_g,
    analysis.adherencia,
    analysis.nota,
  ];
}

/** Extrae el número de fila de un rango tipo "Registro!A5:K5". */
function parseRowNumber(updatedRange?: string | null): number {
  if (!updatedRange) return 0;
  const m = updatedRange.match(/![A-Z]+(\d+):/);
  return m ? Number(m[1]) : 0;
}

export interface DayTotals {
  fecha: string;
  calorias: number; // consumidas
  proteina_g: number;
  carbos_g: number;
  grasa_g: number;
  comidas: number;
  quemadas: number; // calorías quemadas registradas hoy
  neto: number; // consumidas - quemadas
  quemadas_registradas: boolean; // si el usuario ya registró quemadas hoy
}

/** Suma todas las filas de hoy. */
export async function getTodayTotals(): Promise<DayTotals> {
  const { fecha } = nowParts();
  let totals: DayTotals = {
    fecha,
    calorias: 0,
    proteina_g: 0,
    carbos_g: 0,
    grasa_g: 0,
    comidas: 0,
    quemadas: 0,
    neto: 0,
    quemadas_registradas: false,
  };

  try {
    await ensureSheet();
    const sheets = getSheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId(),
      range: `${SHEET_NAME}!A2:K`,
    });
    const rows = res.data.values || [];
    for (const r of rows) {
      if (r[COL.fecha] !== fecha) continue;
      totals.calorias += Number(r[COL.calorias]) || 0;
      totals.proteina_g += Number(r[COL.proteina]) || 0;
      totals.carbos_g += Number(r[COL.carbos]) || 0;
      totals.grasa_g += Number(r[COL.grasa]) || 0;
      totals.comidas += 1;
    }
  } catch (e) {
    // Si aún no hay hoja/credenciales, devolvemos ceros en vez de romper la UI.
    console.error("getTodayTotals error:", e);
  }

  // Calorías quemadas registradas hoy (si hay).
  const burned = await getBurned(fecha);
  totals.quemadas = burned.calorias;
  totals.quemadas_registradas = burned.registrada;

  totals.proteina_g = Math.round(totals.proteina_g * 10) / 10;
  totals.carbos_g = Math.round(totals.carbos_g * 10) / 10;
  totals.grasa_g = Math.round(totals.grasa_g * 10) / 10;
  totals.neto = totals.calorias - totals.quemadas;
  return totals;
}

// ===================== CALORÍAS QUEMADAS =====================
const BURNED_TAB = "Quemadas";
const BURNED_HEADER = ["Fecha", "Calorías quemadas", "Hora registro"];

async function ensureTab(title: string, header: string[]) {
  const sheets = getSheets();
  const spreadsheetId = sheetId();
  const meta = await sheets.spreadsheets.get({ spreadsheetId });
  const exists = meta.data.sheets?.some((s) => s.properties?.title === title);
  if (!exists) {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: { requests: [{ addSheet: { properties: { title } } }] },
    });
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId,
    range: `${title}!A1`,
    valueInputOption: "RAW",
    requestBody: { values: [header] },
  });
}

/** Registra (upsert) las calorías quemadas de hoy. */
export async function setBurned(calorias: number): Promise<DayTotals> {
  await ensureTab(BURNED_TAB, BURNED_HEADER);
  const sheets = getSheets();
  const { fecha, hora } = nowParts();

  // Buscar si ya hay una fila para hoy.
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId(),
    range: `${BURNED_TAB}!A2:C`,
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => r[0] === fecha); // 0-based dentro de datos
  const value = [fecha, Math.round(calorias), hora];

  if (idx >= 0) {
    const rowNum = idx + 2; // +1 header, +1 base-1
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId(),
      range: `${BURNED_TAB}!A${rowNum}:C${rowNum}`,
      valueInputOption: "RAW",
      requestBody: { values: [value] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId(),
      range: `${BURNED_TAB}!A1`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [value] },
    });
  }

  return getTodayTotals();
}

/** Lee las calorías quemadas de una fecha. */
export async function getBurned(
  fecha: string
): Promise<{ calorias: number; registrada: boolean }> {
  try {
    await ensureTab(BURNED_TAB, BURNED_HEADER);
    const sheets = getSheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId(),
      range: `${BURNED_TAB}!A2:C`,
    });
    const rows = res.data.values || [];
    const row = rows.find((r) => r[0] === fecha);
    if (row) return { calorias: Number(row[1]) || 0, registrada: true };
  } catch (e) {
    console.error("getBurned error:", e);
  }
  return { calorias: 0, registrada: false };
}

// ===================== CONFIG (clave/valor) =====================
const CONFIG_TAB = "Config";
const CONFIG_HEADER = ["Clave", "Valor"];

/** Guarda un valor de configuración (upsert). Usado para la suscripción push. */
export async function setConfig(key: string, value: string) {
  await ensureTab(CONFIG_TAB, CONFIG_HEADER);
  const sheets = getSheets();
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: sheetId(),
    range: `${CONFIG_TAB}!A2:B`,
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => r[0] === key);
  if (idx >= 0) {
    const rowNum = idx + 2;
    await sheets.spreadsheets.values.update({
      spreadsheetId: sheetId(),
      range: `${CONFIG_TAB}!A${rowNum}:B${rowNum}`,
      valueInputOption: "RAW",
      requestBody: { values: [[key, value]] },
    });
  } else {
    await sheets.spreadsheets.values.append({
      spreadsheetId: sheetId(),
      range: `${CONFIG_TAB}!A1`,
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [[key, value]] },
    });
  }
}

/** Lee un valor de configuración. */
export async function getConfig(key: string): Promise<string | null> {
  try {
    await ensureTab(CONFIG_TAB, CONFIG_HEADER);
    const sheets = getSheets();
    const res = await sheets.spreadsheets.values.get({
      spreadsheetId: sheetId(),
      range: `${CONFIG_TAB}!A2:B`,
    });
    const rows = res.data.values || [];
    const row = rows.find((r) => r[0] === key);
    return row ? String(row[1] ?? "") : null;
  } catch (e) {
    console.error("getConfig error:", e);
    return null;
  }
}
