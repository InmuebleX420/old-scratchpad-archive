const fs = require('fs');
const path = require('path');

function getApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/GEMINI_API_KEY=(.*)/);
    if (match) return match[1].trim();
  }
  return '';
}

async function callGeminiText(prompt) {
  const apiKey = getApiKey();
  const models = ['gemini-3.8-flash', 'gemini-3.5-flash', 'gemini-3.1-flash-lite'];
  let lastErr = '';
  for (const model of models) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    if (res.ok) {
      const data = await res.json();
      const candidate = data.candidates?.[0];
      const textPart = candidate?.content?.parts?.find(p => p.text);
      if (textPart?.text) return textPart.text;
    } else {
      lastErr = `Gemini ${model} API error ${res.status}: ${await res.text()}`;
    }
  }
  throw new Error(lastErr || 'Gemini API sin respuesta');
}

function cleanJsonResponse(rawText) {
  let clean = (rawText || '').trim();
  if (clean.startsWith('```json')) {
    clean = clean.replace(/^```json/, '').replace(/```$/, '').trim();
  } else if (clean.startsWith('```')) {
    clean = clean.replace(/^```/, '').replace(/```$/, '').trim();
  }
  return clean;
}

/**
 * Genera N temas satélite (titulares y enfoques distintos) para explotar
 * una misma noticia sin repetir jamás el mismo título ni el mismo ángulo.
 *
 * @param {Object} editorialPkg - Paquete editorial base producido por processNewsWithAI
 * @param {number} count - Cantidad de satélites a generar (por defecto 3)
 * @param {string[]} previousTitles - Títulos ya publicados previamente para evitar repetición
 * @returns {Promise<Array<{satelliteIndex: number, satelliteId: string, angle: string, cintillo: string, headline: string, sub: string, speech: string, copyRedes: string, imagePrompt: string}>>}
 */
async function generateSatelliteHeadlines(editorialPkg, count = 3, previousTitles = []) {
  const safeCount = Math.max(1, Math.min(Number(count) || 3, 5));
  const baseTitle = editorialPkg.originalNews?.title || editorialPkg.titularGrafico || 'Noticia de Celebridades';
  const celebrity = editorialPkg.personaje || 'Famoso';

  console.log(`🛰️ Generador de Satélites: Creando ${safeCount} ángulos distintos para "${celebrity}"...`);

  const avoidBlock = previousTitles.length > 0
    ? `\nTITULARES YA PUBLICADOS QUE ESTÁ PROHIBIDO REPETIR O PARAFRASEAR DE FORMA SIMILAR:\n- ${previousTitles.join('\n- ')}\n`
    : '';

  const prompt = `Eres el director editorial de "Radar Chismecito", medio de espectáculos en español (tono mexicano ágil, directo, entretenido y basado en hechos reales de la nota).

Debes explotar UNA MISMA NOTICIA creando exactamente ${safeCount} TEMAS SATÉLITE independientes para Reels verticales (9:16), de modo que cada publicación tenga un título, enfoque y gancho completamente distinto y nunca se repita el mismo titular.

NOTICIA BASE: "${baseTitle}"
CELEBRIDAD / PROTAGONISTA: "${celebrity}"
RESUMEN BASE: "${editorialPkg.copyRedes || ''}"
${avoidBlock}
SUGERENCIA DE ENFOQUES DISTINTOS (úsalos o adáptalos según la noticia):
1. Noticia principal (qué pasó exactamente y el dato más fuerte).
2. Detalles clave / Declaraciones, fechas, cifras o contexto de la nota.
3. Reacción en redes / Debate real entre fans y opinión pública.
(Si hay más satélites: antecedentes confirmados o lo que viene después).

REGLAS ESTRICTAS DE CALIDAD Y SEGURIDAD:
- Prohibido inventar chismes o frases cliché ("ay comadres", "agárrense", "no nos calienta ni el sol"). Usa datos concretos y verificables de la noticia con estilo moderno.
- PROHIBIDO incluir términos prohibidos por Community Guidelines de TikTok/Meta (abuso sexual infantil, suicidio, violencia física explícita, tortura, drogas ilícitas). Mantén el enfoque apto para todo público.
- Cada "headline" debe ir en MAYÚSCULAS, de **6 a 8 palabras máximo** (para leerse limpio en móvil sin cortarse) y CLARAMENTE distinto entre satélites.
- Todo el texto visible ("headline", "cintillo", "sub", "speech", "copyRedes") debe estar en español natural y directo.
- "imagePrompt" debe estar en inglés describiendo una escena paparazzi/editorial acorde al ángulo específico.
- Responde ÚNICAMENTE con un JSON válido (sin markdown), con la forma:
{
  "satellites": [
    {
      "angle": "Nombre corto del enfoque",
      "cintillo": "CINTILLO CORTO • ALERTA",
      "headline": "TITULAR SATÉLITE EN MAYÚSCULAS DE 6 A 11 PALABRAS",
      "sub": "Subtítulo corto de 4 a 6 palabras",
      "speech": "Frase de gancho inicial (1-2 oraciones) para abrir la locución del Reel con este ángulo.",
      "copyRedes": "Caption completo de 2 párrafos cortos + cierre invitando a comentar su postura, compartirlo con su amix y seguir a @radarchismecito para la continuación.",
      "imagePrompt": "Candid paparazzi photo of ${celebrity}, specific scene matching this angle, 35mm, camera flashes, 8k"
    }
  ]
}`;

  try {
    const raw = await callGeminiText(prompt);
    const parsed = JSON.parse(cleanJsonResponse(raw));
    const list = Array.isArray(parsed.satellites) ? parsed.satellites : [];

    if (list.length > 0) {
      const stamp = Date.now();
      return list.slice(0, safeCount).map((sat, idx) => ({
        satelliteIndex: idx + 1,
        satelliteId: `sat_${stamp}_${idx + 1}`,
        angle: sat.angle || `Ángulo ${idx + 1}`,
        cintillo: (sat.cintillo || editorialPkg.cintillo || 'ÚLTIMA HORA • RADAR CHISMECITO').toUpperCase(),
        headline: (sat.headline || editorialPkg.titularGrafico || baseTitle).toUpperCase(),
        sub: sat.sub || '¡Todos los detalles aquí!',
        speech: sat.speech || `¡Atención amix! Aquí te traemos otro ángulo del chisme de ${celebrity}.`,
        copyRedes: sat.copyRedes || editorialPkg.copyRedes || '',
        imagePrompt: sat.imagePrompt || editorialPkg.imagePrompt || `Candid paparazzi photo of ${celebrity}, 8k`
      }));
    }
  } catch (err) {
    console.warn(`⚠️ Error generando satélites con IA (${err.message}). Usando variantes de respaldo...`);
  }

  return buildFallbackSatellites(editorialPkg, safeCount);
}

function buildFallbackSatellites(editorialPkg, count) {
  const celeb = (editorialPkg.personaje || 'FAMOSOS').toUpperCase();
  const baseHeadline = (editorialPkg.titularGrafico || editorialPkg.originalNews?.title || 'ÚLTIMA HORA').toUpperCase();
  const stamp = Date.now();

  const templates = [
    {
      angle: 'Primicia Principal',
      cintillo: editorialPkg.cintillo || 'ÚLTIMA HORA • EXCLUSIVA',
      headline: baseHeadline,
      sub: 'La bomba que sacude las redes',
      speech: `¡Agárrate amix! Esto es lo que acaba de explotar sobre ${editorialPkg.personaje || 'esta celebridad'}.`
    },
    {
      angle: 'Detalles y Reacciones',
      cintillo: 'REACCIÓN • REDES EN LLAMAS',
      headline: `LO QUE NADIE VIO DEL ESCÁNDALO DE ${celeb}`,
      sub: 'Los detalles que encendieron el chisme',
      speech: `¡Espérate porque hay más! Mira los detalles ocultos que están dando de qué hablar sobre ${editorialPkg.personaje || 'este tema'}.`
    },
    {
      angle: 'Debate y Teorías',
      cintillo: 'POLÉMICA • FANS DIVIDIDOS',
      headline: `LAS REDES ESTALLAN POR LO ÚLTIMO DE ${celeb}`,
      sub: 'Teorías y bandos en comentarios',
      speech: `Internet no perdona y las teorías sobre ${editorialPkg.personaje || 'esta noticia'} están con todo.`
    }
  ];

  return templates.slice(0, count).map((tpl, idx) => ({
    satelliteIndex: idx + 1,
    satelliteId: `sat_${stamp}_${idx + 1}`,
    angle: tpl.angle,
    cintillo: tpl.cintillo,
    headline: tpl.headline,
    sub: tpl.sub,
    speech: tpl.speech,
    copyRedes: editorialPkg.copyRedes || '',
    imagePrompt: editorialPkg.imagePrompt || `Candid paparazzi photograph of ${editorialPkg.personaje || 'celebrity'}, 8k`
  }));
}

module.exports = {
  generateSatelliteHeadlines
};
