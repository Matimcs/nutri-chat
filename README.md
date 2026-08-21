# 🥗 NutriChat

App personal tipo chat: escribes (o mandas foto de) lo que comiste, la IA (Gemini)
estima calorías y macros, y lo guarda automáticamente en **Google Sheets**.

Stack: Next.js 14 + Gemini (gratis) + Google Sheets API. Desplegable en Vercel (gratis).

---

## Puesta en marcha (necesitas 2 claves gratuitas)

Todo lo que rellenes va en el archivo **`.env.local`** (ya existe con plantilla).

### 1) Clave de Gemini (IA) — 2 minutos, sin tarjeta

1. Entra a https://aistudio.google.com/app/apikey
2. Botón **"Create API key"** → copia la clave.
3. Pégala en `.env.local`:
   ```
   GEMINI_API_KEY=la_clave_que_copiaste
   ```

### 2) Google Sheets (guardar el registro)

**a) Crea la planilla**
1. Ve a https://sheets.google.com y crea una hoja nueva (nombre libre, ej. "NutriChat").
2. En la URL copia el ID:
   `https://docs.google.com/spreadsheets/d/`**`ESTE_ES_EL_ID`**`/edit`
3. Pégalo en `.env.local` → `GOOGLE_SHEET_ID=...`

**b) Crea una "cuenta de servicio" (la que escribe por ti)**
1. Ve a https://console.cloud.google.com/ (con tu cuenta Google).
2. Arriba, crea un proyecto nuevo (ej. "nutrichat") o usa uno existente.
3. Menú → **APIs y servicios → Biblioteca** → busca **"Google Sheets API"** → **Habilitar**.
4. Menú → **APIs y servicios → Credenciales** → **Crear credenciales → Cuenta de servicio**.
   - Ponle un nombre (ej. "nutrichat-bot") → Crear y continuar → Listo.
5. Entra a la cuenta de servicio recién creada → pestaña **Claves** → **Agregar clave → Crear clave nueva → JSON**. Se descarga un archivo `.json`.

**c) Pega los datos del JSON en `.env.local`**
Abre el `.json` descargado y copia estos dos campos:
```
GOOGLE_SERVICE_ACCOUNT_EMAIL=  (campo "client_email", termina en @...iam.gserviceaccount.com)
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\n....\n-----END PRIVATE KEY-----\n"  (campo "private_key" tal cual, con comillas)
```

**d) Comparte la planilla con la cuenta de servicio** ⚠️ (paso que casi todos olvidan)
- Abre tu Google Sheet → botón **Compartir** → pega el email de `client_email` → dale rol **Editor** → Enviar.

---

## Correr en tu PC

```bash
cd nutri-chat
npm run dev
```
Abre http://localhost:3000. La primera comida crea sola la pestaña "Registro" con encabezados.

## Subir a internet (Vercel) — para usarla desde el celular

1. Sube el proyecto a un repo de GitHub.
2. En https://vercel.com → Import Project → elige el repo.
3. En **Settings → Environment Variables** pega las mismas variables de `.env.local`.
4. Deploy. Te da una URL https:// que abres en el celular y puedes **"Agregar a pantalla de inicio"** (queda como app).

---

## Fases del proyecto

- ✅ **Fase 1** — Chat de texto → calorías/macros → Google Sheets.
- ✅ **Fase 2** — Foto del plato → estimación de porción con IA.
- ⏳ **Fase 3** — Cargar el PDF del plan nutricional como contexto (porciones reales + "vas bien / te pasaste").
- ⏳ **Fase 4** — Reloj Huawei (calorías quemadas) vía Health Sync → Google Fit.
