# Rich Girl Club (`@richgirlclub_xime`) — Sistema Creativo y Operativo V2

Documento maestro de dirección visual, paleta cromática, biblioteca de plantillas, línea editorial y flujo técnico **100% gratuito** para producir una colección variada de posts, carruseles y Reels coherentes con las referencias aprobadas.

---

## 1. Evolución de Identidad (De V1 a V2)

| Dimensión | Antes (V1) | Ahora (V2 — Nueva Dirección) |
| :--- | :--- | :--- |
| **Estética** | Tumblr glitter fucsia/neón (`#D63384`), destellos artificiales | **Quiet Luxury Cálido + Soft Sakura + Modern Founder Editorial** |
| **Diseño gráfico** | 1 sola plantilla rígida en FFmpeg (`drawbox` negro + borde rosa) | **8 plantillas editoriales rotativas** en HTML/CSS/SVG (Edge Headless) |
| **Tipografía** | Solo `Futura` uniforme | Mezcla editorial: **Serif + *Itálica***, **Sans Bold**, **Script manuscrita** y **UI iOS** |
| **Fotografía** | Escenas con brillos y estética sintética | **Fotografía 35mm orgánica**, luz natural de ventana, POV reales, tonos café/crema/sakura |
| **Formatos** | Solo Reels estáticos de 10s | Mix de **Reels 9:16 (1080×1920)** + **Posts / Carruseles 4:5 (1080×1350)** |
| **Tono de copy** | Plantilla repetida idéntica en todos los posts | **Voz cercana, inteligente y editorial** (amiga estratega + diario de fundadora) |

---

## 2. Sistema Cromático Modular (4 Sub-Paletas Armónicas)

En lugar de usar un solo color para todo, el feed rota entre **4 sub-paletas compatibles entre sí** para lograr variedad sin perder identidad:

### Paleta A — **Dark Chocolate & Sakura** *(Firma Principal)*
*Base lujosa cálida con acento rosa cerezo elegante (sustituye al negro puro y al fucsia neón).*
- **Dark Chocolate:** `#443025` *(textos oscuros, fondos profundos, marcos)*
- **Aloewood:** `#7F5836` *(acentos cálidos, sombras madera/caramelo)*
- **Milk Tea:** `#AA7F66` *(neutro medio, etiquetas suaves, bordes)*
- **Sakura:** `#EC9C9D` *(acento rosa principal, highlights, íconos, botones)*
- **Misty Rose:** `#F4D5D7` *(fondos sólidos limpios, tarjetas suaves — corrige el typo `F2CF2A` del pin original)*

### Paleta B — **Twilight Clouds / Dusty Rose** *(Mentalidad & Reflexión Romántica)*
*Ideal para frases guardables, atardeceres, journaling y contenido emocional.*
- **Twilight Mauve:** `#7E7285` *(títulos suaves sobre fondos claros / overlays nocturnos)*
- **Dusty Mauve:** `#B38D98` *(acentos secundarios, subtítulos)*
- **Antique Rose:** `#C98A91` *(destacados editoriales)*
- **Blush Cloud:** `#E8B2B8` *(fondos pastel y pills)*
- **Soft Petal:** `#E8C6C8` *(tarjetas minimalistas)*
- **Rose Mist:** `#F5DCDE` *(fondos ultra-limpios)*

### Paleta C — **Espresso & Cream** *(Quiet Luxury / Café Editorial)*
*Para fotos lifestyle cálidas, doodles en blanco crema y posts minimalistas con serif.*
- **Espresso:** `#2C1E18` *(texto de alto contraste y gradientes sutiles)*
- **Warm Taupe:** `#8C7260` *(detalles editoriales y micro-headers)*
- **Oat Beige:** `#E8DFD5` *(fondos tipo papel / libreta)*
- **Warm Cream:** `#F7F1E8` *(tarjetas limpias tipo revista)*
- **Off-White:** `#FAF8F5` *(tipografía sobre foto oscura y doodles SVG)*

### Paleta D — **Modern Founder Accents** *(Contrastes de Ritmo para el Grid)*
*Usada en 20–25% de los posts para dar frescura moderna tipo creadora digital y evitar monotonía.*
- **Soft Sky Blue:** `#DCEBF7` *(fondo limpio para tarjetas tipográficas y Polaroids)* / `#A7C7E7` *(acento)*
- **Deep Burgundy:** `#5C212C` *(titulares de alto impacto sobre fondos claros o retratos editoriales)*
- **Butter Yellow:** `#F7F1A9` *(titulares bold y resaltados tipo marcador sobre fotos)*
- **Soft Pink UI:** `#F4B8D4` *(burbujas de chat, botones iMessage y titulares Gen-Z)*
- **Warm Charcoal:** `#181615` *(fondos oscuros editoriales para mockups de teléfono)*

---

## 3. Sistema Tipográfico (100% Google Fonts Gratuitas)

Se cargan automáticamente al renderizar con HTML/CSS en Microsoft Edge Headless:

1. **Editorial Serif (Lujo & Reflexión):** `Playfair Display` o `Cormorant Garamond`
   - Regla clave: usar peso `400/500` y resaltar **1 o 2 palabras emocionales en *itálica*** (ej.: *"La pregunta **correcta** cambia el camino."*).
2. **Modern Sans Bold (Impacto Founder & Digital):** `Plus Jakarta Sans` o `DM Sans` (`700–800`, `letter-spacing: -0.03em`, interlineado apretado `1.02–1.10`).
3. **Manuscrita / Script (Anotaciones & Doodles):** `Caveat` o `La Belle Aurore` para notas íntimas alrededor de las fotos (*"guarda esto"*, *"hábito diario"*, *"let's dive in"*).
4. **UI / Micro-Headers:** `Inter` (`400–600`) para encabezados editoriales de 3 columnas (`RICH GIRL CLUB` · `2026` · `@RICHGIRLCLUB_XIME`), etiquetas pill y burbujas estilo iOS.

---

## 4. Colección de 8 Plantillas Visuales Rotativas

Todas las plantillas se construyen en HTML/CSS/SVG en dos variantes: **4:5 (`1080×1350`)** para Posts/Carruseles de Instagram y **9:16 (`1080×1920`)** para Reels/TikTok respetando estrictamente la **Zona Segura** (`META_SAFE_ZONE_SPECIFICATION.md`: `X: 80–920px`, `Y: 270–1380px`).

| # | Nombre de Plantilla | Referencia | Anatomía Visual (HTML/CSS/SVG) | Ideal para... |
| :-: | :--- | :--- | :--- | :--- |
| **T1** | **Editorial Serif Reflexiva** | Ref 3 | Foto POV cálida 35mm + degradado suave solo donde va el texto + micro-header 3 columnas arriba + titular Serif con palabra en *itálica* + subtítulo corto en cursiva. | Mentalidad, hábitos, identidad financiera (alto ratio de guardados). |
| **T2** | **Espresso & Doodles** | Ref 1 | Foto lifestyle (café, trench, espejo, flores, lentes) + **flechas curvas, corazones y subrayados SVG hechos a mano** en `#FAF8F5` + texto en arco alrededor de tazas/objetos. | Consejos cotidianos, rutinas de riqueza, estética aspiracional. |
| **T3** | **Silueta Recortada / About Me** | Ref 1 (*Anne*) | Retrato lifestyle con **contorno blanco trazado a mano** alrededor del sujeto + 4–6 etiquetas manuscritas con flechas señalando atributos, reglas o hábitos. | Presentación, "Perfil de una Rich Girl", desglose de hábitos o gastos. |
| **T4** | **Tarjeta Limpia + Resaltador** | Ref 2 (*no niche*) | Fondo sólido suave (`#F7F1E8`, `#F4D5D7` o `#DCEBF7`) + titular Sans Bold en `#443025` o `#5C212C` + **resaltado tipo marcador** (`#F7F1A9` / `#EC9C9D`) + subtítulo minimalista + `@richgirlclub_xime` abajo. | Verdades incómodas de dinero, frases virales y **respiro visual en el grid**. |
| **T5** | **Polaroid / Mini-Feed Collage** | Ref 2 | Fondo sólido crema o azul cielo + (a) **Polaroid inclinada con clip metálico**, (b) **3 mini-tarjetas estilo post de IG** en fila, o (c) **tira de fotomatón B&N** con estrellitas SVG. | Portadas de carrusel, listas de 3 pasos, storytelling, comunidad. |
| **T6** | **iOS "New Message" Card** | Ref 4 | Foto cenital de escritorio/café con laptop y libro + tarjeta blanca flotante estilo iMessage (`New Message` + ícono flecha en `#EC9C9D`) con mensaje breve y potente. | Recordatorios de paz mental, frases compartibles en Stories. |
| **T7** | **iOS Text Selection Highlight** | Ref 4 | Retrato cercano con luz natural + barra flotante estilo iOS (`Copiar \| Seleccionar todo \| Buscar`) + líneas seleccionadas con bloque translúcido en Butter Yellow `#F7F1A9` o Sakura `#EC9C9D`. | Hooks de negocios digitales, ventas, freelancers, "si estás intentando...". |
| **T8** | **Escalonada + Pills Flotantes** | Ref 4 (*my services*) | Foto lifestyle en movimiento o espejo + titular grande asimétrico en `#F7F1A9` o `#EC9C9D` + **etiquetas pill blancas redondeadas** listando 3–5 pasos, pilares o ingresos. | "Un día en mi vida", fuentes de ingreso, guías rápidas, servicios/habilidades. |

### Regla de Ritmo para el Grid 3×3
Para que el perfil se vea curado como revista y nunca saturado:
- **Cada fila de 3 posts** debe mezclar:
  1. **1 foto lifestyle cálida/editorial** (`T1`, `T2` o `T3`)
  2. **1 tarjeta limpia o collage de respiro** (`T4` o `T5`)
  3. **1 pieza moderna/UI dinámica o retrato con acento** (`T6`, `T7` o `T8`)
- Nunca publicar 2 tarjetas de color sólido seguidas ni 2 fotos con exactamente el mismo encuadre.

---

## 5. Dirección Fotográfica para Prompts de IA (Nano Banana)

Todas las fotografías se generan gratis con `gemini-2.5-flash-image` siguiendo estas reglas estrictas:

### Estilo Base Obligatorio
- **Sí:** `candid 35mm film photography, natural window light, soft organic shadows, warm neutral color grading, subtle Kodak Portra 400 grain, effortless quiet luxury aesthetic, editorial magazine composition with clean negative space for typography, authentic natural textures.`
- **Prohibido:** `glitter, fairy sparkles, neon pink, lens flare stickers, plastic airbrushed skin, stock photo cheesy smiles, cluttered backgrounds, text inside the image.`

### 6 Bancos de Escenas Rotativos
1. **Morning Ritual & Café:** Taza de cerámica con latte/matcha en mesa de madera oscura, manos sosteniendo café, rayos de sol entrando por cortina de lino.
2. **POV Journaling & Orden:** Cuaderno abierto con pluma elegante, bowl de desayuno con fruta, laptop minimalista en escritorio de madera, tenis blancos caminando sobre banqueta.
3. **Quiet Luxury Fashion & Objetos:** Mujer de espaldas con trench beige y bolso café oscuro, lentes carey sobre sábanas de lino, espejo de marco orgánico en madera, sofá capitoné chocolate, teléfono vintage.
4. **Founder / Work From Anywhere:** Mujer trabajando con laptop en cafetería luminosa (camisa azul celeste oversized o suéter mantequilla), notas y libreta al lado, ventanilla de avión al atardecer.
5. **Naturaleza Urbana Poética:** Canasta de bicicleta con flores blancas y libro, ramo de margaritas en mano bajo luz de tarde, atardecer escuchando música con audífonos.
6. **Cielos & Texturas de Respiro:** Nubes suaves al atardecer en tonos rosa antiguo y malva (`Paleta B`), arquitectura cálida minimalista.

---

## 6. Línea Editorial, Pilares y Copy Renovado

### Voz de Marca
- **Arquetipo:** La amiga brillante, tranquila y financieramente despierta que ya ordenó sus números y te comparte sus sistemas sin sermones ni clichés.
- **Idioma:** Español natural y cercano (tuteo elegante, limpio, con máximo 2–4 emojis discretos por caption — adiós al exceso de `💸✨💖👑`).
- **Prohibido:** Reutilizar el mismo bloque de texto en todos los posts.

### 4 Pilares de Contenido (Distribución Equilibrada)
1. **Mentalidad & Identidad (30%):** Creencias sobre dinero, calma financiera, límites, disciplina como amor propio, toma de decisiones. *(Plantillas T1, T4, T6)*
2. **Finanzas Personales & Patrimonio (30%):** Fondo de paz mental, regla de 3 cuentas en pareja, presupuesto real, impuestos/RESICO sin miedo, inversiones simples. *(Plantillas T1, T4, T5, T8)*
3. **Negocios Digitales & Carrera Remota (25%):** Portafolio sólido, habilidades monetizables, cobrar en USD, productos digitales, tarifas de alto valor. *(Plantillas T2, T5, T7, T8)*
4. **Founder Diaries & Estilo de Vida (15%):** Rutinas diarias, hábitos que sostienen tu energía, balance descanso/ambición, comunidad. *(Plantillas T2, T3, T8)*

### Estructura de Caption (Variada según tipo de post)
- **Posts Reflexivos (`T1`, `T4`, `T6`):** 1 línea gancho + 2–3 líneas de reflexión honesta + 1 pregunta abierta para comentarios + 5 hashtags curados.
- **Posts Educativos / Tutorial (`T2`, `T5`, `T7`, `T8`):** Gancho directo + contexto breve (2 líneas) + 3 puntos concretos accionables + CTA suave (*"Guárdalo para cuando revises tus finanzas este domingo."* / *"Comenta GUÍA si quieres la plantilla."*) + 6–8 hashtags rotativos.

---

## 7. Embudo 100% Gratuito Existente (Mapeo Técnico al Workspace)

Todo el nuevo sistema corre **sin pagar licencias de Canva Pro, stock ni APIs de video**, aprovechando exactamente la infraestructura ya instalada en este repositorio:

```text
[1. Catálogo JSON V2]
   (pilar + plantilla T1-T8 + paleta A-D + prompt foto + textos + caption único)
          │
          ▼
[2. Fotografía IA — $0]
   @google/genai → gemini-2.5-flash-image (Nano Banana) usando GEMINI_API_KEY de .env
   (y/o fondos sólidos/texturas CSS en T4/T5 con 0 llamadas de imagen)
          │
          ▼
[3. Motor Editorial HTML/CSS/SVG — $0]
   Microsoft Edge Headless ya verificado en el equipo:
   C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe
   → Renderiza PNG/JPG exactos a 1080×1350 (4:5) o 1080×1920 (9:16 Safe Zone)
     con Google Fonts, doodles SVG, Polaroids, burbujas iOS y pills
          │
          ▼
[4. Video & Audio (solo para Reels 9:16) — $0]
   FFmpeg local ya incluido en el repo:
   tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe
   + Rotador de 15 melodías Lo-Fi/Aesthetic: rich-girl-club/audio-rotator.js
   + Zoom suave / Ken Burns (7–10s) + fade in/out
   + Opcional: locución neuronal gratis con node-edge-tts (es-MX-DaliaNeural)
          │
          ▼
[5. CDN Permanente — $0]
   rich-girl-club/cdn-uploader.js
   → Firebase Storage (inmueblex-3e5e3.firebasestorage.app/rich-girl-club/...)
   → Respaldo automático: Uguu.se / Litterbox
          │
          ▼
[6. Publicación & Piloto Automático — $0]
   rich-girl-club/antigravity-dispatcher.js + rich-girl-club/cloud_schedule.json
   → Buffer MCP (cuenta saraximena.pacheco@gmail.com en brand-config.json)
   → GitHub Actions (.github/workflows/rich-girl-club-cloud-dispatcher.yml)
```

### Notas Operativas para el Siguiente Paso
1. **Canales en Buffer:** Instagram (`@richgirlclub_xime`) y TikTok (`@richgirlclub_xime`) están conectados; **Facebook (`Rich Girl Club Xime`) aparece desconectado** (`isDisconnected: true`) y conviene reconectarlo en Buffer antes de reactivar envíos masivos.
2. **Protección de límites de TikTok:** Publicar máximo **1 a 2 Reels por día** en TikTok (y reservar los posts estáticos/carruseles 4:5 para Instagram y Facebook) para evitar el bloqueo de 24h por API.
3. **Actualización técnica recomendada:** Al implementar el motor V2 (`rich-girl-club/render-editorial.js`), corregir la ruta hardcoded de macOS (`/System/Library/Fonts/Supplemental/Futura.ttc` y `/tmp/ffmpeg`) para usar dinámicamente **Edge Headless + `tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe`** en Windows y `ffmpeg` estándar en GitHub Actions Ubuntu.
