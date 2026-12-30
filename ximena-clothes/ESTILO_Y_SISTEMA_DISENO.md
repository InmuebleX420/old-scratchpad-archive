# Sistema de Diseño y Producción Gratuita — XIMENA clothes

Resumen técnico y visual extraído de las 4 referencias de moda + referencias de belleza, pensado para producir **posts y Reels originales** en nuestro embudo gratuito (**HTML/CSS/SVG + Google Fonts + Edge Headless + FFmpeg**).

---

## 1. Regla de Oro (por qué falló la prueba anterior)
* **Nunca** pegar la foto de referencia completa dentro de una tarjeta blanca.
* **Nunca** abusar de cajas rectangulares blancas con texto largo encima del diseño.
* Los elementos (prendas, fotos, texto) deben **respirar directamente sobre el fondo** o integrarse en **foto a pantalla completa (*full-bleed*)**, igual que en las referencias.

---

## 2. Identidad Global de la Marca
* **Paleta base:**
  * Fondos claros: Crema cálido `#FAF0DF` / `#F6EFE4`, Marfil `#FFFDF9`, Blush suave `#F3E6E2`.
  * Tinta principal: Borgoña profundo `#4A1C24`, Café espresso `#1E1A17`.
  * Acentos: Oro champán `#C9A96E`, Rosa suave `#E8B4B8`, Azul/Acento pop puntual para burbujas UI (`#2563EB` o `#6D2834`).
* **Tipografías (Google Fonts):**
  * **Editorial Serif:** `Playfair Display` o `Cormorant Garamond` (títulos de revista, etiquetas en mayúsculas con `letter-spacing: 0.12em`).
  * **Script / Cursiva:** `Dancing Script` o `Cormorant Garamond Italic` (palabras clave con personalidad, ej. *"Tchan"*, *"Xime"*).
  * **Manuscrita orgánica:** `Caveat` (etiquetas junto a flechas en *outfit breakdowns*, sin fondo).
  * **Sans-Serif limpia:** `DM Sans` / `Plus Jakarta Sans` (micro-etiquetas superiores, burbujas UI y numeración).

---

## 3. Los 4 Formatos Maestros (para Carruseles `4:5` y Reels `9:16`)

### Formato A: Outfit Breakdown con Stickers (Ref. 1)
* **Fondo:** Cuadrícula fina estilo libreta (`32px × 32px`, línea `1px` sutil sobre `#FAF0DF`).
* **Composición:**
  * Sujeto principal al centro (cuerpo completo, sin fondo) con borde blanco grueso (`8–12px`) y sombra suave.
  * 3 a 5 prendas/accesorios recortados (*die-cut*) flotando en las esquinas alrededor del sujeto.
* **Texto:** Solo nombres cortos en tipografía manuscrita (`Caveat`, `32–40px`) + flechas curvas SVG dibujadas a mano apuntando a cada pieza. Cero párrafos.
* **En el embudo gratuito:** Usar fotos reales de Ximena (con fondo removido) + recortes limpios de prendas/maquillaje.

### Formato B: Mirror Selfie / Interfaz de Cámara (Ref. 2)
* **Fondo:** Foto real *mirror selfie* a pantalla completa (`100% bleed`, `object-fit: cover`).
* **Composición:**
  * Barra superior minimalista con 3 micro-textos espaciados (`20px`, uppercase).
  * Retícula de enfoque de cámara (`+` y esquinas `[ ]`) sobre la zona del espejo/celular.
  * Barra inferior simulando app de cámara (galería, obturador circular blanco, flip).
* **Tipografía:** Titular grande en Sans-Serif bold crema (`#FAF0CA`) + palabra protagonista en Serif itálica blanca (`"Tchan"`) + píldora/burbuja de color sólido debajo.

### Formato C: Street Style + Zoom-In de Detalles (Ref. 3)
* **Fondo:** Foto urbana/editorial de cuerpo completo a pantalla completa (`100% bleed`).
* **Composición:**
  * 3 a 4 recuadros de mira blancos finos (`1.5px`) marcados directamente sobre los detalles del outfit (aretes, bolso, textura de prenda, calzado).
  * Líneas rectas blancas finas (`1.5px`) conectando cada mira con un recuadro flotante ampliado (*close-up*) con borde blanco de `4px`.
* **Tipografía:** Prácticamente nula en la imagen principal (máximo un título discreto o dejar el texto para la lámina de cierre).
* **En el embudo gratuito:** Se calcula por coordenadas `(x%, y%)` sobre la misma foto en alta resolución usando CSS `object-position` + `scale` y líneas SVG exactas.

### Formato D: Cápsula / Guía Comparativa (Ref. 4)
* **Fondo:** Marfil liso (`#F6EFE4`) con pilares/columnas verticales redondeadas en tono arena suave (`#EFE4D6`).
* **Composición:** Grilla limpia de 3 a 5 columnas. Cada columna contiene:
  1. Círculo numerado (`1`, `2`, `3`...) en café/borgoña.
  2. Título corto de 2 líneas en Serif mayúsculas con *tracking* amplio (`CASUAL EVERYDAY`).
  3. Siluetas de prendas apiladas verticalmente sin fondo (lentes + top/abrigo + bottom + bolso + botas).
* **Tipografía:** 100% editorial limpia, sin tarjetas con sombra ni emojis.

---

## 4. Adaptación a Reels (`9:16` — `1080×1920`) en el Embudo Gratuito
* **Safe Zone:** Mantener texto y elementos clave entre `top: 220px` y `bottom: 340px`, con margen derecho de `110px` para no chocar con los botones de TikTok/IG Reels.
* **Movimiento (FFmpeg):** En lugar de láminas estáticas, aplicar *zoom-in* lento (`zoompan` suave `1.0 → 1.06`) o aparición progresiva de cada sticker/zoom-in cada `1.5–2s` con música de `audio-library`.

---

## 5. Reglas Obligatorias para Carruseles (`4:5` — `1080×1350`)
1. **Lámina 1 (Portada):** Ubicar el titular en una zona despejada (ej. arriba a la izquierda o arriba a la derecha) para **no tapar ni el rostro ni la mesa/productos protagonistas**.
2. **Lámina 2 (Desglose / Ingredientes / Pasos):** Mostrar **todos** los elementos clave (ej. Fresa, Frambuesa **y** Aceite de Argán, o los 3 pasos completos), cada uno en su **sticker blanco con sombra** alrededor del *packshot*.
3. **Lámina 3 (Beneficios / Experiencia):** Usar **tipografía grande y muy legible** (`74px` título, `44px` subtítulos, `31px` cuerpo) acompañada de **stickers visuales** en la parte inferior.
4. **Lámina 4 (Cierre + CTA):** Encuadrar la foto **completa sin cortar rostro ni productos** y colocar siempre la píldora de **CTA visible** debajo (ej. *"Consíguelo directo en tu casa en el link de la bio 🔗✨"*).
