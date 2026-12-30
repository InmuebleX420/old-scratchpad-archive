/**
 * Generador de Guiones y Predicciones Astrales para "Mi Zodiaco Hoy" (@mizodiacohoy)
 * Formato: Ordenado por meses naturales (Enero a Diciembre)
 */

const fs = require('fs');
const path = require('path');

// Asegurar resolución de módulos en entorno local si existen en subproyectos
if (process.platform === 'win32') {
  const localModules = path.join(__dirname, '..', 'daily-jesus', 'node_modules');
  if (fs.existsSync(localModules)) {
    process.env.NODE_PATH = (process.env.NODE_PATH ? process.env.NODE_PATH + path.delimiter : '') + localModules;
    require('module').Module._initPaths();
  }
}

const { GoogleGenAI } = require('@google/genai');

// Cargar variables de entorno si existen
const envPath = path.join(__dirname, '..', '.env');
if (fs.existsSync(envPath)) {
  fs.readFileSync(envPath, 'utf8').split('\n').forEach(line => {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) return;
    const idx = trimmed.indexOf('=');
    if (idx !== -1) {
      const key = trimmed.substring(0, idx).trim();
      const val = trimmed.substring(idx + 1).trim();
      process.env[key] = val;
    }
  });
}

const configPath = path.join(__dirname, 'brand-config.json');
const brandConfig = JSON.parse(fs.readFileSync(configPath, 'utf8'));

// Días y meses en español
const DIAS_SEMANA = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
const NOMBRES_MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

function formatDateInSpanish(d = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short'
  }).formatToParts(d);

  const getPart = (type) => parts.find(p => p.type === type)?.value;
  const weekdayMap = {
    Sun: 'Domingo',
    Mon: 'Lunes',
    Tue: 'Martes',
    Wed: 'Miércoles',
    Thu: 'Jueves',
    Fri: 'Viernes',
    Sat: 'Sábado'
  };

  const diaSem = weekdayMap[getPart('weekday')] || DIAS_SEMANA[d.getDay()];
  const diaNum = parseInt(getPart('day'), 10);
  const mesIdx = parseInt(getPart('month'), 10) - 1;
  const mesNom = NOMBRES_MESES[mesIdx];
  const anio = parseInt(getPart('year'), 10);

  return {
    fullDateText: `${diaSem}, ${diaNum} de ${mesNom} de ${anio}`,
    shortDateText: `${diaSem} ${diaNum} de ${mesNom}`,
    diaSem,
    diaNum,
    mesNom,
    anio
  };
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Obtiene predicciones recientes del historial para evitar repeticiones entre días
 */
function getRecentPredictionsSnippets() {
  const historyPath = path.join(__dirname, 'history_published.json');
  if (!fs.existsSync(historyPath)) return [];
  try {
    const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    const dates = Object.keys(history).sort().slice(-3);
    const snippets = [];
    for (const dt of dates) {
      const entry = history[dt];
      const text = entry?.bufferResults?.[0]?.results?.[0]?.post?.text || '';
      if (text) {
        const firstPred = text.split('\n').find(l => l.includes('ARIES:')) || '';
        if (firstPred) snippets.push(`${dt}: ${firstPred.slice(0, 140)}`);
      }
    }
    return snippets;
  } catch (e) {
    return [];
  }
}

/**
 * Extrae predicciones de los últimos 3 días para comparar similitud y evitar repeticiones
 */
function getRecentPredictionsBySign() {
  const historyPath = path.join(__dirname, 'history_published.json');
  const recentTexts = [];
  if (!fs.existsSync(historyPath)) return recentTexts;
  try {
    const history = JSON.parse(fs.readFileSync(historyPath, 'utf8'));
    const dates = Object.keys(history).sort().slice(-3);
    for (const dt of dates) {
      const results = history[dt]?.bufferResults || [];
      for (const el of results) {
        const text = el?.results?.[0]?.post?.text || '';
        const lines = text.split('\n').filter(l => /^[♈♉♊♋♌♍♎♏♐♑♒♓]/.test(l.trim()));
        for (const line of lines) {
          const idx = line.indexOf(':');
          if (idx !== -1) recentTexts.push(line.slice(idx + 1).trim());
        }
      }
    }
  } catch (e) {}
  return recentTexts;
}

function jaccardSimilarity(a, b) {
  const tokenize = (str) => new Set(
    str.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9\s]/g, '').split(/\s+/).filter(w => w.length > 3)
  );
  const setA = tokenize(a);
  const setB = tokenize(b);
  if (setA.size === 0 || setB.size === 0) return 0;
  let inter = 0;
  for (const w of setA) if (setB.has(w)) inter++;
  return inter / (setA.size + setB.size - inter);
}

/**
 * Valida estrictamente que las 12 predicciones sean únicas, coherentes y distintas a los últimos 3 días
 */
function validateAstralContent(data) {
  if (!data || !Array.isArray(data.signs) || data.signs.length !== 12) {
    throw new Error(`Cantidad inválida de signos generados: ${data?.signs?.length || 0} (se requieren 12)`);
  }

  const BANNED_PATTERNS = [
    'Las vibraciones astrales de hoy potencian tu intuición',
    'determinan nuevas oportunidades en proyectos personales',
    'Lorem ipsum',
    '[insertar',
    'undefined'
  ];
  const recentTexts = getRecentPredictionsBySign();
  const seenPredictions = [];

  for (const s of data.signs) {
    const pred = (s.prediction || '').trim();
    if (pred.length < 70 || pred.length > 360) {
      throw new Error(`Longitud inválida de predicción para ${s.sign} (${pred.length} chars)`);
    }
    for (const banned of BANNED_PATTERNS) {
      if (pred.toLowerCase().includes(banned.toLowerCase())) {
        throw new Error(`Se detectó texto genérico o inválido prohibido en ${s.sign}`);
      }
    }
    // Verificar que no se repita entre signos del mismo día (>55% similitud)
    for (const prev of seenPredictions) {
      if (jaccardSimilarity(pred, prev) > 0.55) {
        throw new Error(`Predicción demasiado similar entre signos del mismo día (${s.sign})`);
      }
    }
    // Verificar que no repita predicciones de los últimos 3 días (>55% similitud)
    for (const oldPred of recentTexts) {
      if (jaccardSimilarity(pred, oldPred) > 0.55) {
        throw new Error(`Predicción repetida respecto a los últimos 3 días en ${s.sign}`);
      }
    }
    seenPredictions.push(pred);

    if (!s.luckyColor || !s.luckyNumber || !s.shortAdvice) {
      throw new Error(`Faltan campos obligatorios (luckyColor/luckyNumber/shortAdvice) en ${s.sign}`);
    }
  }

  if (!data.hook || data.hook.trim().length < 20) {
    throw new Error('Falta hook atractivo en el contenido generado');
  }
  return true;
}

/**
 * Generador con Inteligencia Artificial (Cascada de modelos Gemini 3.x con reintentos y anti-repetición)
 */
async function generateAstralContentWithAI(dateInfo) {
  const apiKey = process.env.GEMINI_API_KEY || brandConfig.geminiApiKey;
  if (!apiKey) {
    throw new Error('CRÍTICO: No se encontró GEMINI_API_KEY. Abortando para no publicar contenido repetido.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const signsList = brandConfig.astrologyRules.signsByMonth;
  const recentSnippets = getRecentPredictionsSnippets();

  // Semilla diaria de ángulos temáticos para máxima frescura y retención en Reels/TikTok
  const dailyAngles = [
    'revelaciones inesperadas en el amor, dinero urgente y señales del universo',
    'decisiones valientes, cierres de ciclos kármicos y golpes de suerte financiera',
    'mensajes ocultos de alguien del pasado, oportunidades laborales y protección energética',
    'abundancia sorpresiva, verdades que salen a la luz y magnetismo personal',
    'cambios de destino, noticias que transforman la semana y claridad emocional',
    'puertas que se abren hoy, alertas contra envidias y alineación con la prosperidad',
    'encuentros destinados, intuición aguda para negocios y renovación interior'
  ];
  const dayAngle = dailyAngles[(dateInfo.diaNum + dateInfo.anio) % dailyAngles.length];

  const prompt = `Actúa como una astróloga profesional, magnética, directa y experta en retención viral para la cuenta oficial "Mi Zodiaco Hoy" (@mizodiacohoy) en Instagram Reels, TikTok y Facebook.
Fecha exacta: ${dateInfo.fullDateText}.
Enfoque energético especial de hoy: ${dayAngle}.

Genera predicciones 100% ORIGINALES, ESPECÍFICAS y TOTALMENTE DISTINTAS entre sí para los 12 signos del zodiaco, ordenados cronológicamente (de Capricornio a Sagitario):
${signsList.map(s => `- ${s.sign} (${s.symbol}, ${s.dates}, Elemento: ${s.element})`).join('\n')}

REGLAS CRÍTICAS DE CALIDAD Y RETENCIÓN:
1. CADA UNO de los 12 signos DEBE tener una predicción completamente única (tema, vocabulario, situación concreta de amor, dinero, trabajo o alerta). PROHIBIDO repetir frases o estructuras idénticas entre signos.
2. Usa ganchos específicos y humanos (ej. "Alguien que te subestimó...", "Un pago o propuesta que esperabas...", "Hoy recibirás una señal clara...", "Cuidado con confiar tus planes a..."). Evita frases genéricas o robóticas como "Las vibraciones astrales de hoy potencian tu intuición".
3. NUNCA menciones la palabra "Mes" ni nombres de meses (Enero, Febrero, etc.) dentro de las predicciones ni en el hook. Anuncia directamente el signo zodiacal.
4. Varía los colores de poder y los números de la suerte (del 1 al 99) para que cada signo tenga uno distinto hoy.
${recentSnippets.length > 0 ? `5. NO repitas ideas ni redacciones usadas en días anteriores:\n${recentSnippets.join('\n')}` : ''}

Requisitos estrictos de formato:
- Devuelve EXCLUSIVAMENTE un objeto JSON válido (sin markdown, sin bloques \`\`\`json).
- Estructura exacta:
{
  "dateTitle": "${dateInfo.shortDateText}",
  "hook": "Gancho místico y atrapante de 2 a 3 segundos específico para este ${dateInfo.shortDateText} invitando a escuchar el mensaje urgente para su signo.",
  "signs": [
    {
      "monthNumber": 1,
      "sign": "Capricornio",
      "symbol": "♑",
      "dates": "22 Dic - 19 Ene",
      "element": "Tierra",
      "prediction": "Predicción clara, específica, atrapante y motivadora de 25 a 35 palabras sobre amor, dinero, trabajo o una señal concreta de hoy.",
      "luckyColor": "Color de poder único del día",
      "luckyNumber": 27,
      "shortAdvice": "Consejo breve de 4 a 6 palabras."
    }
  ],
  "cta": "Llamado a la acción de 1 oración ágil (14 a 20 palabras) invitando a comentar 'Hecho está' con su signo, compartir el video con alguien que necesite esta señal hoy y seguir a Mi Zodiaco Hoy."
}`;

  // Cascada rápida y resiliente de modelos Gemini 3.x: evita esperas largas si un modelo tiene 503
  const modelCascade = [
    'gemini-3.8-flash',
    'gemini-3.5-flash-lite',
    'gemini-3.1-flash-lite',
    'gemini-3.7-flash',
    'gemini-flash-lite-latest'
  ];

  const errors = [];

  for (const modelName of modelCascade) {
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        console.log(`🤖 [Gemini] Solicitando horóscopos únicos a ${modelName} (intento ${attempt}/2)...`);
        const res = await Promise.race([
          ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: {
              responseMimeType: 'application/json',
              temperature: 1.0
            }
          }),
          new Promise((_, reject) => setTimeout(() => reject(new Error(`Timeout 30s esperando a ${modelName}`)), 30000))
        ]);

        let raw = (res.text || '').trim();
        if (raw.startsWith('```json')) {
          raw = raw.replace(/^```json\s*/, '').replace(/```\s*$/, '');
        } else if (raw.startsWith('```')) {
          raw = raw.replace(/^```\s*/, '').replace(/```\s*$/, '');
        }

        const data = JSON.parse(raw);
        validateAstralContent(data);
        console.log(`✅ [Gemini] 12 predicciones 100% únicas y validadas generadas con ${modelName}.`);
        return data;
      } catch (err) {
        const msg = err.message || String(err);
        console.warn(`⚠️ [Gemini] Fallo en ${modelName} (intento ${attempt}/2): ${msg.slice(0, 180)}`);
        errors.push(`${modelName}#${attempt}: ${msg.slice(0, 120)}`);
        if (attempt < 2) {
          await sleep(3500 * attempt);
        }
      }
    }
  }

  // NUNCA publicar texto genérico repetido: abortar el job para que el Watchdog matutino reintente
  throw new Error(`CRÍTICO: Todos los modelos Gemini fallaron tras reintentos. Abortando despacho para evitar publicar contenido repetido.\nDetalles:\n- ${errors.join('\n- ')}`);
}

/**
 * Compila el guion de locución para TTS (Solo menciona el signo, no el mes)
 */
function buildNarrationText(content) {
  let narration = `${content.hook} `;
  
  content.signs.forEach(s => {
    narration += `${s.sign}. ${s.prediction} Tu color de poder es ${s.luckyColor}, y tu número cósmico el ${s.luckyNumber}. `;
  });

  narration += `${content.cta}`;
  return narration;
}

/**
 * Compila el copy para la publicación en redes (Optimizado < 2000 chars para Instagram y TikTok)
 */
function buildSocialCaption(content, dateInfo) {
  let caption = `🔮 PREDICCIÓN CÓSMICA • ${dateInfo.fullDateText.toUpperCase()} ✨\n\n`;
  caption += `El cosmos revela las energías que marcarán tu día. Busca tu signo y decreta tu abundancia 👇\n\n`;

  content.signs.forEach(s => {
    const firstSentence = (s.prediction || '').split('.')[0];
    caption += `${s.symbol} ${s.sign.toUpperCase()}: ${firstSentence}.\n`;
    caption += `🍀 Color: ${s.luckyColor} | Nº: ${s.luckyNumber}\n\n`;
  });

  caption += `💫 DECRETO DE HOY:\n`;
  caption += `💬 Comenta "HECHO ESTÁ" y tu signo para activar tu energía ✨\n`;
  caption += `🔁 Compártelo con alguien que necesite escuchar su señal hoy.\n`;
  caption += `⏰ Síguenos en @mizodiacohoy para tu guía diaria a las 6:00 AM CST.\n\n`;
  caption += `#MiZodiacoHoy #HoroscopoDiario #Astrologia #SignosDelZodiaco #Horoscopo #Zodiaco #PrediccionDiaria`;

  return caption;
}

/**
 * Compila el copy de un elemento específico para Instagram Reels y TikTok (<600 chars, ideal para engagement)
 */
function buildElementSocialCaption(elementName, emoji, signsList, dateInfo) {
  let caption = `${emoji} MENSAJE URGENTE • SIGNOS DE ${elementName.toUpperCase()} ✨\n`;
  caption += `📅 ${dateInfo.shortDateText}\n\n`;
  caption += `El universo tiene revelaciones clave para ${signsList.map(s => s.sign).join(', ')} hoy 👇\n\n`;

  signsList.forEach(s => {
    caption += `${s.symbol} ${s.sign.toUpperCase()}: ${s.prediction}\n`;
    caption += `🍀 Color: ${s.luckyColor} | Nº: ${s.luckyNumber}\n\n`;
  });

  caption += `💫 DECRETO DE ${elementName.toUpperCase()}:\n`;
  caption += `💬 Comenta "HECHO ESTÁ" y tu signo para reclamar tu abundancia ${emoji}✨\n`;
  caption += `🔁 Mándaselo a alguien de ${signsList.map(s => s.sign).join(', ')} que necesite esta señal hoy.\n`;
  caption += `⏰ Síguenos en @mizodiacohoy para tu predicción diaria cada mañana.\n\n`;
  
  const signHashtags = signsList.map(s => `#${s.sign.normalize("NFD").replace(/[\u0300-\u036f]/g, "")}`).join(' ');
  caption += `#SignosDe${elementName} ${signHashtags} #MiZodiacoHoy #HoroscopoDiario #Astrologia #Zodiaco #ReelsZodiaco`;

  return caption;
}

/**
 * Función principal para generar el paquete completo del día
 */
async function generateDailyPackage(targetDate = new Date()) {
  const dateInfo = formatDateInSpanish(targetDate);
  console.log(`🌌 Generando predicciones para: ${dateInfo.fullDateText}...`);

  const astralContent = await generateAstralContentWithAI(dateInfo);
  const narrationText = buildNarrationText(astralContent);
  const socialCaption = buildSocialCaption(astralContent, dateInfo);

  // Generar copies específicos para los 4 elementos
  const elementsConfig = [
    { name: 'Fuego', emoji: '🔥', signs: ['Aries', 'Leo', 'Sagitario'] },
    { name: 'Tierra', emoji: '🌿', signs: ['Tauro', 'Virgo', 'Capricornio'] },
    { name: 'Aire', emoji: '💨', signs: ['Géminis', 'Libra', 'Acuario'] },
    { name: 'Agua', emoji: '🌊', signs: ['Cáncer', 'Escorpio', 'Piscis'] }
  ];

  const elementCaptions = {};
  for (const el of elementsConfig) {
    const elSigns = astralContent.signs.filter(s => el.signs.includes(s.sign));
    elementCaptions[el.name] = buildElementSocialCaption(el.name, el.emoji, elSigns, dateInfo);
  }

  const fullPackage = {
    brand: brandConfig.projectName,
    handle: brandConfig.brandHandle,
    dateInfo,
    astralContent,
    narrationText,
    socialCaption,
    elementCaptions,
    generatedAt: new Date().toISOString()
  };

  return fullPackage;
}

// Ejecución directa por CLI
if (require.main === module) {
  (async () => {
    try {
      const pkg = await generateDailyPackage(new Date());
      const outputPath = path.join(__dirname, 'daily_sample_package.json');
      fs.writeFileSync(outputPath, JSON.stringify(pkg, null, 2), 'utf8');
      console.log(`✅ Guion y paquete astral generado exitosamente en:\n${outputPath}`);
      console.log(`\n--- GANCHO ---`);
      console.log(pkg.astralContent.hook);
      console.log(`\n--- PRIMER SIGNO (${pkg.astralContent.signs[0].monthName} - ${pkg.astralContent.signs[0].sign}) ---`);
      console.log(pkg.astralContent.signs[0].prediction);
      console.log(`\n--- NARRACIÓN (Total caracteres: ${pkg.narrationText.length}) ---`);
    } catch (e) {
      console.error('Error generando paquete:', e);
    }
  })();
}

module.exports = {
  generateDailyPackage,
  formatDateInSpanish,
  buildNarrationText,
  buildSocialCaption,
  buildElementSocialCaption
};
