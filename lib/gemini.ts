import { GoogleGenerativeAI, SchemaType } from "@google/generative-ai";

// ---- Tipos que devuelve la IA ----
export interface FoodItem {
  nombre: string;
  cantidad: string; // ej. "2 unidades", "150 g", "1 taza"
  calorias: number;
  proteina_g: number;
  carbos_g: number;
  grasa_g: number;
}

export type AdherenciaNivel = "bien" | "parcial" | "fuera";

export interface MealAnalysis {
  resumen: string; // descripción corta legible de la comida
  alimentos: FoodItem[];
  total_calorias: number;
  total_proteina_g: number;
  total_carbos_g: number;
  total_grasa_g: number;
  nota: string; // comentario de la IA (supuestos, confianza, tips)
  comida_plan: string; // a qué tiempo de comida del plan corresponde (Desayuno/Almuerzo/Colación/Once-Cena/Otro)
  adherencia_nivel: AdherenciaNivel; // qué tan bien cumple la pauta
  adherencia: string; // explicación corta vs. el plan ("cumple", "te pasaste en cereales", etc.)
  es_correccion: boolean; // true si el mensaje corrige/ajusta la comida anterior (solo si se dio contexto previo)
}

const responseSchema = {
  type: SchemaType.OBJECT,
  properties: {
    resumen: { type: SchemaType.STRING },
    alimentos: {
      type: SchemaType.ARRAY,
      items: {
        type: SchemaType.OBJECT,
        properties: {
          nombre: { type: SchemaType.STRING },
          cantidad: { type: SchemaType.STRING },
          calorias: { type: SchemaType.NUMBER },
          proteina_g: { type: SchemaType.NUMBER },
          carbos_g: { type: SchemaType.NUMBER },
          grasa_g: { type: SchemaType.NUMBER },
        },
        required: ["nombre", "cantidad", "calorias", "proteina_g", "carbos_g", "grasa_g"],
      },
    },
    total_calorias: { type: SchemaType.NUMBER },
    total_proteina_g: { type: SchemaType.NUMBER },
    total_carbos_g: { type: SchemaType.NUMBER },
    total_grasa_g: { type: SchemaType.NUMBER },
    nota: { type: SchemaType.STRING },
    comida_plan: { type: SchemaType.STRING },
    adherencia_nivel: {
      type: SchemaType.STRING,
      format: "enum",
      enum: ["bien", "parcial", "fuera"],
    },
    adherencia: { type: SchemaType.STRING },
    es_correccion: { type: SchemaType.BOOLEAN },
  },
  required: [
    "resumen",
    "alimentos",
    "total_calorias",
    "total_proteina_g",
    "total_carbos_g",
    "total_grasa_g",
    "nota",
    "comida_plan",
    "adherencia_nivel",
    "adherencia",
    "es_correccion",
  ],
};

const SYSTEM_PROMPT = `Eres un nutricionista experto que estima el contenido nutricional de comidas
y evalúa la adherencia al plan nutricional del usuario.
El usuario te describe (con texto y/o una foto) lo que comió. Tu trabajo:
- Identificar cada alimento y estimar su cantidad/porción de forma realista.
- Si hay una foto, usa el tamaño visual del plato, cubiertos u objetos de referencia para estimar la porción.
- Estimar calorías y macros (proteína, carbohidratos, grasa en gramos) por alimento, usando las EQUIVALENCIAS del plan cuando apliquen.
- Sumar los totales.
- Ser conservador y honesto: si algo no se ve bien o falta info, dilo en "nota" y asume una porción estándar.
- Responde SIEMPRE en español. Los números deben ser enteros o con un decimal, sin unidades dentro del número.
- No inventes alimentos que no fueron mencionados ni se ven en la foto.

EVALUACIÓN VS. PLAN (si se te entrega un plan):
- "comida_plan": deduce a qué tiempo de comida corresponde (Desayuno, Almuerzo, Colación, Once/Cena) según lo que comió y, si ayuda, el horario típico. Si no calza con ninguno, usa "Otro".
- Compara las porciones que comió contra las porciones OBJETIVO de ese tiempo de comida (cereales, proteínas, grasas, lácteos, fruta). Las verduras son libres (no penalizan).
- "adherencia_nivel": "bien" si cumple razonablemente la pauta de esa comida; "parcial" si le falta o le sobra algún grupo de forma moderada; "fuera" si se aleja bastante del plan (ej. comida rápida, exceso claro, o faltan varios grupos).
- "adherencia": frase corta y concreta, en tono amable de coach. Ej: "Cumple el almuerzo 👍", "Te faltó 1 porción de proteína", "Te pasaste en cereales", "Fuera del plan, pero un día no arruina nada". Menciona el grupo específico cuando corresponda.

CORRECCIONES (campo "es_correccion"):
- Solo si se te entrega una "COMIDA ANTERIOR": evalúa si el mensaje nuevo es una CORRECCIÓN o AJUSTE de esa comida (ej: "no, sí tenía huevo", "agrégale una tostada", "era el doble", "quítale el pan", "en realidad era pollo, no atún").
- Si es corrección: pon "es_correccion": true y devuelve la comida COMPLETA ya corregida (la comida anterior + el ajuste indicado), con sus totales y adherencia recalculados.
- Si el mensaje describe una comida DISTINTA/nueva (no un ajuste de la anterior): pon "es_correccion": false y analiza solo la comida nueva.
- Si NO se entrega comida anterior, "es_correccion" siempre debe ser false.`;

function getClient() {
  const key = process.env.GEMINI_API_KEY;
  if (!key) {
    throw new Error("Falta GEMINI_API_KEY en las variables de entorno.");
  }
  return new GoogleGenerativeAI(key);
}

/**
 * Analiza una comida a partir de texto y/o una imagen (base64 sin el prefijo data:).
 * `planContext` es texto opcional del plan nutricional para dar contexto de porciones.
 */
export async function analyzeMeal(opts: {
  text?: string;
  imageBase64?: string;
  imageMimeType?: string;
  planContext?: string;
  previousMeal?: string; // resumen de la comida anterior, para detectar correcciones
}): Promise<MealAnalysis> {
  const { text, imageBase64, imageMimeType, planContext, previousMeal } = opts;

  const genAI = getClient();
  const model = genAI.getGenerativeModel({
    model: process.env.GEMINI_MODEL || "gemini-3.6-flash",
    systemInstruction: SYSTEM_PROMPT,
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: responseSchema as any,
      temperature: 0.4,
    },
  });

  const parts: any[] = [];

  let userText = "";
  if (planContext) {
    userText += `Contexto del plan nutricional del usuario (úsalo para estimar porciones habituales):\n${planContext}\n\n`;
  }
  if (previousMeal) {
    userText += `COMIDA ANTERIOR recién registrada por el usuario (para evaluar si el mensaje nuevo la corrige):\n${previousMeal}\n\n`;
  }
  userText += text
    ? `Mensaje del usuario: "${text}"`
    : "Analiza la comida que aparece en la foto.";
  parts.push({ text: userText });

  if (imageBase64) {
    parts.push({
      inlineData: {
        mimeType: imageMimeType || "image/jpeg",
        data: imageBase64,
      },
    });
  }

  const result = await model.generateContent(parts);
  const raw = result.response.text();

  let parsed: MealAnalysis;
  try {
    parsed = JSON.parse(raw) as MealAnalysis;
  } catch (e) {
    throw new Error("La IA no devolvió un JSON válido: " + raw.slice(0, 200));
  }

  // Redondeo defensivo
  const r = (n: number) => Math.round((Number(n) || 0) * 10) / 10;
  parsed.total_calorias = Math.round(Number(parsed.total_calorias) || 0);
  parsed.total_proteina_g = r(parsed.total_proteina_g);
  parsed.total_carbos_g = r(parsed.total_carbos_g);
  parsed.total_grasa_g = r(parsed.total_grasa_g);

  // Sin comida anterior no puede haber corrección.
  parsed.es_correccion = previousMeal ? !!parsed.es_correccion : false;

  return parsed;
}
