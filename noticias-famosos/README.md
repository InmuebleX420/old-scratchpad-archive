# 📡 Proyecto: Radar Chismecito (@radarchismecito)

## 📌 Objetivo
Medio digital de entretenimiento, espectáculos y cultura pop enfocado en primicias, alfombra roja, exclusivas y debates de celebridades. Publicación automatizada 3 veces al día en Instagram y Facebook (con adaptación a TikTok/Reels).

---

## 🎨 Identidad Visual & Activos
* **Nombre Oficial:** Radar Chismecito
* **Handle:** `@radarchismecito`
* **Eslogan:** *"El radar 24/7 del espectáculo • Exclusivas, drama y alfombra roja"*
* **Paleta de Colores:**
  * **Fucsia Neón:** `#FF007F` (Color insignia)
  * **Amarillo Volt / Alerta:** `#FFE600` (Cintillos de última hora)
  * **Negro Carbón:** `#111115` (Fondo editorial de alto contraste)
  * **Blanco Titular:** `#FFFFFF`
* **Foto de Perfil / Avatar (1:1):** [profile_avatar.jpg](file:///z:/usb1_1/Descargas/New%20folder/asistente%20de%20redes%20sociales/noticias-famosos/profile_avatar.jpg) (Centrada y optimizada para corte circular en Facebook, Instagram y TikTok).
* **Portada de Facebook (16:9):** [facebook_cover_preview.jpg](file:///z:/usb1_1/Descargas/New%20folder/asistente%20de%20redes%20sociales/noticias-famosos/facebook_cover_preview.jpg).

---

## ⏰ Programación Editorial (3 Publicaciones Diarias)
* **10:30 AM CST:** *Primicia Matutina* — La noticia con la que abre el día el mundo del espectáculo.
* **04:30 PM CST:** *Polémica de la Tarde* — Declaraciones virales, dramas, tendencias o exclusivas.
* **09:30 PM CST:** *Resumen Estelar* — Alfombra roja, eventos, estrenos de música/cine o reflexiones de la comunidad.

---

## 📝 Biografías Oficiales

### Facebook (Página):
> 📡 Tu radar 24/7 del espectáculo. Exclusivas, alfombra roja, dramas virales y todo lo que tus famosos favoritos no quieren que sepas. ¡El chisme con pruebas! ☕✨

### Instagram (@radarchismecito):
> 📡 Tu radar 24/7 del espectáculo y cultura pop  
> 🔥 Exclusivas • Alfombra Roja • Polémica  
> ☕ El chismecito caliente todos los días  
> 👇 ¡Entérate de la última bomba aquí!  

### TikTok (@radarchismecito):
> 📡 El chismecito de tus famosos en 60 segundos. Primicias, drama y alfombra roja 🍿✨

---

## 🛠️ Scripts y Automatización

1. **Modo Automático Desatendido:**
   * Archivo: [run_radar.bat](file:///z:/usb1_1/Descargas/New%20folder/asistente%20de%20redes%20sociales/noticias-famosos/run_radar.bat)
   * Sin pausas (`pause`), ideal para Windows Task Scheduler. Escribe los registros en `cron_output.txt` y finaliza limpiamente.

2. **Modo Manual en Pantalla:**
   * Archivo: [test_radar_manual.bat](file:///z:/usb1_1/Descargas/New%20folder/asistente%20de%20redes%20sociales/noticias-famosos/test_radar_manual.bat)
   * Muestra todo el proceso paso a paso en pantalla y espera al final.

3. **Instalador de Tarea Programada de Windows:**
   * Archivo: [setup_tasks.ps1](file:///z:/usb1_1/Descargas/New%20folder/asistente%20de%20redes%20sociales/noticias-famosos/setup_tasks.ps1)
   * Ejecuta en PowerShell como Administrador para que el despachador corra solo cada mañana a las 08:30 AM y deje listos los 3 Reels del día en Buffer.

---

## 🛰️ Generación de Temas Satélite (`auto-dispatcher.js`)

Para explotar una noticia viral sin repetir el mismo título una y otra vez, `satellite_generator.js` genera múltiples **ángulos satélite** por cada primicia seleccionada (por defecto 3: *Primicia Principal*, *Detalles/Contexto* y *Reacción de Redes*), conservando la regla de **no repetir celebridad en 24 horas** entre ejecuciones:

- **`SATELLITE_COUNT`** (default `3`, configurable también en `brand-config.json` -> `satellites.count`): cantidad de Reels con titulares y enfoques distintos que se crean por noticia.
- **`SATELLITE_DELAY_MINUTES`** (default `10`, configurable en `brand-config.json` -> `satellites.delayMinutes`): intervalo en minutos entre publicaciones. El primer satélite se publica de inmediato (`shareNow`) y los siguientes se programan en Buffer (`customScheduled`).
- **`DRY_RUN=true`**: ejecuta la generación y renderizado local sin subir videos a Firebase Storage ni publicar en Buffer.
