// Plan nutricional del usuario (Pauta N°1 - Valentina Blaessinger, 13/08/2026).
// Objetivo: disminución de masa grasa. Se usa como contexto para que la IA
// estime porciones según estas equivalencias y evalúe adherencia por comida.

export const PLAN_NAME = "Lucas Soria Galvarro";

export const PLAN_CONTEXT = `
# PLAN NUTRICIONAL DEL USUARIO
Objetivo: disminución de masa grasa. Preferir preparaciones cocidas, al vapor, a la plancha o al limón.

## ESTRUCTURA DE COMIDAS (porciones objetivo por tiempo de comida)
- **Desayuno (9:00–10:00):** 1 porción de cereales + 1 fruta + 1 porción de lácteo proteico + creatina (1 scoop).
  Ejemplo: ¾ taza granola + manzana + 1 yogurt protein.
- **Almuerzo (13:00–13:40):** 2 porciones de cereales + 3 porciones de proteína + verduras libres (incluir 1 verde) + ½ porción de aceites/grasas.
  Ejemplo: 1½ taza quinoa + 150 g pollo a la plancha + espinaca/tomate + aceite oliva.
- **Colación (16:00–16:30):** 1 porción de cereales + 1 porción de alimento rico en lípidos + 1 fruta.
  Ejemplo: 2 fajitas M + 2 cditas mantequilla de maní + plátano.
- **Once/Cena (20:00–21:00):** 1.5 porciones de cereales + 3 porciones de proteína + verduras libres + ½ porción de aceites/grasas.
  Ejemplo: 1 taza quinoa + 1 lata de atún + 1 huevo duro + lechuga/tomate.
- **Batido proteico (whey, 1 scoop):** solo días de entrenamiento.

## TABLA DE EQUIVALENCIAS (1 porción equivale a)
### Cereales (1 porción)
Arroz/fideos/puré/quinoa/couscous = ¾ taza; papa = 1 unidad; marraqueta = ½ unidad; pan integral = 2 rebanadas; pan pita/libanés = 1½ unidad; tortillas/fajitas M = 2 unidades; avena/granola = ½ taza (o 3 cdas); choclo/habas = 1 taza; arvejas = 1½ taza; galletas de arroz/salmas = 6 unidades; barras de cereal = 2 unidades; pop corn = ¾ taza. (1 taza = 200 cc.)

### Proteínas (1 porción)
Pollo/pavo/carne magra = 1 trozo (50 g); pescado = 80 g; atún en agua = ½ tarro pequeño; huevo = 2 unidades pequeñas o 1 mediano; carne molida = 2½ cdas. Vegetal: legumbres cocidas = ¾ taza; tofu = ¾ taza (70 g); hummus = ½ taza; hamburguesa de legumbres = 1 unidad; bebida de soya = 1 taza. (1 trozo de 50 g ≈ palma de la mano.)

### Aceites y grasas (1 porción)
Aceite (oliva/canola/maravilla/sésamo/coco) = 4 cucharaditas. Ricos en lípidos: palta = 3 cdas; mantequilla de maní = 3–4 cditas; almendra = 26 u; nuez = 5 u; maní = 30 u; castañas cajú = 22 u; aceitunas = 11 u; (frutos secos ≈ 1 puñado cerrado).

### Lácteos (1 porción)
Leche descremada = 1 taza; yogurt descremado/proteico = 1 unidad (175 g); quesillo 0% = 2 rebanadas; queso fresco = 2 rebanadas.

### Frutas: 1 porción = 1 unidad estándar (manzana, plátano, pera, naranja, kiwi, taza de berries, etc.).

### Verduras: LIBRES, no tienen porción (no medir). Referencia: al menos ½ plato grande al día.

## REGLAS
- Si un alimento no tiene cantidad asignada, no se mide.
- Comida rápida: máximo 1 cada 30 días. Bebidas azucaradas: solo 1 vaso (350 cc) el fin de semana.
- Hidratación: 2 litros de agua al día.
- "Salirse" del plan de vez en cuando es normal; no es un fracaso.
`;
