# 🚀 Guía de Despliegue 24/7 — Webhook Radar Chismecito (Instagram + Facebook)

Este proyecto responde **en vivo y con la PC apagada** los **DMs y Comentarios** de Instagram (`@radarchismecito`) y Facebook (`Radar Chismecito`) usando **Gemini 3.8 Flash** y **Meta Graph API**.

---

## Paso 1: Desplegar el Webhook en Vercel (Gratis, HTTPS automático)
1. Entra a [https://vercel.com](https://vercel.com) con tu cuenta de GitHub.
2. Haz clic en **Add New → Project** e importa el repositorio `InmuebleX420/social-media-autopilot`.
3. En **Root Directory**, selecciona la carpeta:
   `noticias-famosos/meta-webhook`
4. En **Environment Variables**, agrega:
   - `META_VERIFY_TOKEN`: una clave inventada por ti (ej. `radar_chismecito_2026_secreto`).
   - `GEMINI_API_KEY`: tu API Key de Gemini.
   - `META_PAGE_ACCESS_TOKEN`: (lo obtendrás en el Paso 2).
   - `META_APP_SECRET`: el App Secret de tu app en Meta (recomendado).
   - `FB_PAGE_ID` / `IG_ACCOUNT_ID` / `IG_USERNAME=radarchismecito`: para que nunca responda sus propios mensajes.
5. Haz clic en **Deploy**. Vercel te dará una URL pública, por ejemplo:
   `https://radar-chismecito-webhook.vercel.app`
   - Verifica salud en: `https://tu-url.vercel.app/api/health`

---

## Paso 2: Conectar Meta for Developers
1. Entra a [https://developers.facebook.com/apps](https://developers.facebook.com/apps) → **Crear app** → tipo **Empresa / Business**.
2. Agrega los productos **Webhooks**, **Messenger** e **Instagram**.
3. En **Configuración de Webhooks**:
   - **URL de devolución de llamada:** `https://tu-url.vercel.app/api/webhook`
   - **Token de verificación:** el mismo valor de `META_VERIFY_TOKEN`.
   - Haz clic en **Verificar y guardar**.
4. Suscribe estos eventos:
   - En objeto **Instagram:** `messages` y `comments`.
   - En objeto **Page:** `messages` y `feed` (comentarios).
5. Genera el **Page Access Token** para tu página `Radar Chismecito` con los permisos:
   - `pages_messaging`
   - `instagram_manage_messages`
   - `pages_manage_engagement`
   - `instagram_manage_comments`
   - `pages_read_engagement`
6. Pega ese token en `META_PAGE_ACCESS_TOKEN` en Vercel y haz **Redeploy**.

---

## Notas importantes
- **DMs:** Siempre cierran con una pregunta abierta para mantener la conversación activa.
- **Anti-bucles:** El webhook ignora `is_echo: true` y mensajes/comentarios propios.
- **Moderación:** Bloquea automáticamente enlaces spam y lenguaje ofensivo grave.
