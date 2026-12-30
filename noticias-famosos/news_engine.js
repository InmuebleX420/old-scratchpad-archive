const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { getRealCelebrityPhotos } = require('./real_photo_engine');

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

// Cargar API Key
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
  const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash'];
  let lastErr = '';
  for (const model of models) {
    try {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey}`;
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: AbortSignal.timeout(15000)
      });
      if (res.ok) {
        const data = await res.json();
        const candidate = data.candidates?.[0];
        const textPart = candidate?.content?.parts?.find(p => p.text);
        if (textPart?.text) return textPart.text;
      } else {
        lastErr = `Gemini ${model} API error ${res.status}: ${await res.text()}`;
      }
    } catch (err) {
      lastErr = `Gemini ${model} fetch error: ${err.message}`;
    }
  }
  throw new Error(lastErr || 'Gemini API sin respuesta');
}

function decodeHtmlEntities(str) {
  if (!str) return '';
  return str
    .replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/i, '$1')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .trim();
}

/**
 * Consulta Google News RSS de Entretenimiento / Espectáculos (con respaldo automático ante HTTP 429)
 */
async function fetchGoogleEntertainmentNews() {
  console.log('📡 Rastreador: Consultando feeds RSS de Entretenimiento...');
  const sources = [
    { name: 'Google News', url: 'https://news.google.com/rss/headlines/section/topic/ENTERTAINMENT?hl=es-419&gl=MX&ceid=MX:es-419' },
    { name: 'Infobae Entretenimiento', url: 'https://www.infobae.com/arc/outboundfeeds/rss/category/entretenimiento/' },
    { name: 'El Universal Espectáculos', url: 'https://www.eluniversal.com.mx/arc/outboundfeeds/rss/category/espectaculos/' }
  ];

  let xml = '';
  let usedSource = '';

  for (const src of sources) {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetch(src.url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
            'Accept': 'application/rss+xml, application/xml, text/xml, */*'
          }
        });
        if (res.ok) {
          const text = await res.text();
          if (/<item>/i.test(text)) {
            xml = text;
            usedSource = src.name;
            break;
          }
        } else {
          console.warn(`⚠️ ${src.name} respondió HTTP ${res.status} (intento ${attempt + 1}/2).`);
        }
      } catch (err) {
        console.warn(`⚠️ Error consultando ${src.name} (intento ${attempt + 1}/2): ${err.message}`);
      }
      if (attempt === 0) await new Promise(r => setTimeout(r, 1500));
    }
    if (xml) break;
  }

  if (!xml) throw new Error('Error HTTP al consultar todos los feeds RSS de entretenimiento');

  const rawItems = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  console.log(`📡 Se encontraron ${rawItems.length} noticias de espectáculos (${usedSource}).`);
  
  const parsedItems = [];
  for (const item of rawItems) {
    const titleMatch = item.match(/<title>([\s\S]*?)<\/title>/);
    const linkMatch = item.match(/<link>([\s\S]*?)<\/link>/);
    const pubDateMatch = item.match(/<pubDate>([\s\S]*?)<\/pubDate>/);
    const sourceMatch = item.match(/<source[^>]*>([\s\S]*?)<\/source>/);
    
    if (titleMatch) {
      const fullTitle = decodeHtmlEntities(titleMatch[1]);
      let cleanTitle = fullTitle;
      let source = sourceMatch ? decodeHtmlEntities(sourceMatch[1]) : '';
      
      // Separar fuente al final ej: "Titular - El Universal"
      if (cleanTitle.includes(' - ')) {
        const parts = cleanTitle.split(' - ');
        if (!source && parts.length > 1) {
          source = parts.pop().trim();
        } else {
          parts.pop();
        }
        cleanTitle = parts.join(' - ').trim();
      }
      
      parsedItems.push({
        title: cleanTitle,
        fullTitle: fullTitle,
        source: source || 'Agencia de Noticias',
        link: linkMatch ? linkMatch[1].trim() : '',
        pubDate: pubDateMatch ? pubDateMatch[1].trim() : new Date().toISOString()
      });
    }
  }

  // Priorizar noticias con "Efecto México / Conciertos / Boletos / Fandoms / Nostalgia"
  function scoreViralPotential(item) {
    const t = `${item.title || ''} ${item.fullTitle || ''}`.toLowerCase();
    let score = 0;
    if (/m[eé]xico|cdmx|guadalajara|monterrey|[uú]nica\s+sede|latinoam[eé]rica/.test(t)) score += 40;
    if (/concierto|gira|tour|boletos|preventa|estadio|arena|auditorio|festival|vive\s+latino/.test(t)) score += 35;
    if (/confirmado|oficial|regresa|reencuentro|exclusiva|anuncia|estreno|nostalgia|90s|2000s|avengers|shrek|rbd|anah[ií]|backstreet|bad\s+bunny|shakira|karol\s+g|luis\s+miguel/.test(t)) score += 30;
    return score;
  }

  parsedItems.forEach((it, idx) => { it._origIdx = idx; it._viralScore = scoreViralPotential(it); });
  parsedItems.sort((a, b) => (b._viralScore - a._viralScore) || (a._origIdx - b._origIdx));
  
  return parsedItems;
}

/**
 * Usa Gemini 3.8 Flash para transformar una noticia en un paquete editorial para Radar Chismecito
 */
async function processNewsWithAI(newsItem, slotInfo = {}) {
  console.log(`🤖 Redactor IA: Procesando noticia: "${newsItem.title}"...`);
  
  const prompt = `Eres el redactor jefe del medio digital "Radar Chismecito", especializado en noticias de celebridades, farándula, alfombra roja y polémica de influencers y famosos para redes sociales (Facebook, Instagram y TikTok).
  
Analiza la siguiente noticia real:
TITULAR: "${newsItem.title}"
FUENTE: "${newsItem.source}"
HORARIO/PILAR EDITORIAL: "${slotInfo.label || 'Horario regular'}" - ${slotInfo.description || ''}

Tu tarea es redactar el paquete editorial completo.
REGLA DE SEGURIDAD (TIKTOK / META COMMUNITY GUIDELINES):
- PROHIBIDO usar palabras explícitas o gráficas sobre delitos sexuales, abuso infantil, suicidio, tortura o violencia extrema. Si la nota menciona un proceso legal delicado, redáctalo de forma estrictamente neutral sin términos gráficos ni detonantes de censura.

Responde ÚNICAMENTE un objeto JSON estrictamente válido con la siguiente estructura (sin bloques markdown de código, solo el json plano):
{
  "titularGrafico": "Titular de 6 a 8 palabras máximo, en MAYÚSCULAS, directo, impactante y que quepa en 3 líneas sin cortarse.",
  "cintillo": "Texto corto para el cintillo superior de alerta (ej: ÚLTIMA HORA • BODA, ESCÁNDALO • POLÉMICA, EXCLUSIVA • CONFESIÓN, ALFOMBRA ROJA • TENDENCIA)",
  "personaje": "Nombre del famoso o pareja protagonista",
  "copyRedes": "Párrafo 1: Gancho potente y la noticia central en 2 oraciones.\\n\\nPárrafo 2: Detalles concretos, fechas, sedes o declaraciones clave.\\n\\nPárrafo 3: Invitación directa a mandar el video a quien te va a acompañar, guardarlo para no perder el dato, comentar qué opinan y seguir a @radarchismecito 👇",
  "hashtags": ["#RadarChismecito", "#Famosos", "#Farandula", "#ChismeViral"],
  "imagePrompt": "Detailed English photorealistic prompt for generating a high-end paparazzi or red carpet photo of this celebrity event. Style: candid paparazzi photograph, intense camera flashes, night lighting, authentic facial expressions, high detail skin textures, 35mm photograph, editorial entertainment press photo, 8k resolution, no watermark, no CGI, no cartoon."
}`;

  const rawText = await callGeminiText(prompt);
  
  let cleanJsonText = rawText.trim();
  if (cleanJsonText.startsWith('```json')) {
    cleanJsonText = cleanJsonText.replace(/^```json/, '').replace(/```$/, '').trim();
  } else if (cleanJsonText.startsWith('```')) {
    cleanJsonText = cleanJsonText.replace(/^```/, '').replace(/```$/, '').trim();
  }
  
  const editorialPkg = JSON.parse(cleanJsonText);
  editorialPkg.originalNews = newsItem;
  editorialPkg.slot = slotInfo;
  return editorialPkg;
}

/**
 * Genera la fotografía base de la celebridad con Gemini 3.1 Flash Image
 */
async function generateCelebrityPhoto(imagePrompt, destPath) {
  console.log(`📸 Fotógrafo IA: Generando fotografía de prensa hiperrealista...`);
  const apiKey = getApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: imagePrompt }] }] })
  });
  if (!res.ok) throw new Error(`Error Gemini Imagen: ${res.status}`);
  const data = await res.json();
  const candidate = data.candidates?.[0];
  if (candidate?.content?.parts) {
    for (const part of candidate.content.parts) {
      if (part.inlineData && part.inlineData.data) {
        const buf = Buffer.from(part.inlineData.data, 'base64');
        fs.writeFileSync(destPath, buf);
        console.log(`✅ Fotografía base guardada (${(buf.length / 1024).toFixed(1)} KB) -> ${destPath}`);
        return destPath;
      }
    }
  }
  throw new Error('No se pudo obtener imagen de Gemini 3.1 Flash Image');
}

/**
 * Ajusta saltos de línea para el titular gráfico
 */
function wrapText(text, maxCharsPerLine = 22) {
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';
  
  for (const word of words) {
    if ((currentLine + ' ' + word).trim().length <= maxCharsPerLine) {
      currentLine = (currentLine + ' ' + word).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = word;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines.slice(0, 3).join('\n');
}

function getCrossPlatformFontPath(type = 'impact') {
  if (process.platform === 'win32') {
    if (type === 'impact' && fs.existsSync('C:/Windows/Fonts/impact.ttf')) return 'C\\:/Windows/Fonts/impact.ttf';
    return 'C\\:/Windows/Fonts/arialbd.ttf';
  }
  const candidates = [
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c.replace(/:/g, '\\:');
  }
  return 'sans-serif';
}

/**
 * Aplica la plantilla editorial de Radar Chismecito usando FFmpeg
 */
function composeEditorialPostImage(rawPhotoPath, editorialPkg, outputPath) {
  console.log(`🎨 Diseño Editorial: Maquetando post gráfico para "${editorialPkg.personaje}"...`);
  
  const fontImpact = getCrossPlatformFontPath('impact');
  const fontArial = getCrossPlatformFontPath('arial');
  
  const tempDir = path.join(__dirname, '..', 'temp');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
  
  const headlineWrapped = wrapText(editorialPkg.titularGrafico || editorialPkg.originalNews.title, 24);
  const headlineFile = path.join(tempDir, `headline_${Date.now()}.txt`);
  fs.writeFileSync(headlineFile, headlineWrapped, 'utf8');
  
  const cintilloText = (editorialPkg.cintillo || 'ÚLTIMA HORA • RADAR CHISMECITO').toUpperCase();
  const cintilloFile = path.join(tempDir, `cintillo_${Date.now()}.txt`);
  fs.writeFileSync(cintilloFile, cintilloText, 'utf8');
  
  const watermarkText = 'Radar Chismecito • @radarchismecito';
  
  // Escapar barras para FFmpeg textfile
  const headlineFileFf = headlineFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  const cintilloFileFf = cintilloFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  
  // Filtros FFmpeg:
  // 1. Escalar y recortar foto a 1080x1080
  // 2. Cinta superior fucsia/amarilla con texto del cintillo
  // 3. Degradado/sombra oscura en la parte inferior para lectura del titular
  // 4. Titular en mayúsculas Impact blanco con sombra negra
  // 5. Marca de agua en la esquina inferior
  const filters = [
    `scale=1080:1080:force_original_aspect_ratio=increase`,
    `crop=1080:1080`,
    // Barra superior fondo fucsia (#FF007F)
    `drawbox=x=0:y=0:w=1080:h=75:color=0xFF007F@0.95:t=fill`,
    // Cintillo superior texto amarillo volt
    `drawtext=fontfile='${fontArial}':textfile='${cintilloFileFf}':fontcolor=0xFFE600:fontsize=32:x=(w-tw)/2:y=20`,
    // Caja inferior sombreada para el titular
    `drawbox=x=0:y=760:w=1080:h=320:color=black@0.82:t=fill`,
    // Borde decorativo fino fucsia sobre la caja
    `drawbox=x=0:y=755:w=1080:h=6:color=0xFF007F@1.0:t=fill`,
    // Titular en fuente Impact
    `drawtext=fontfile='${fontImpact}':textfile='${headlineFileFf}':fontcolor=white:fontsize=52:line_spacing=12:shadowcolor=black@0.9:shadowx=3:shadowy=3:x=(w-tw)/2:y=780`,
    // Marca de agua / handle en la esquina inferior derecha
    `drawtext=fontfile='${fontArial}':text='${watermarkText}':fontcolor=white@0.85:fontsize=24:shadowcolor=black@0.8:shadowx=2:shadowy=2:x=w-tw-35:y=h-th-25`
  ].join(',');
  
  const cmd = `"${getFfmpegBin()}" -y -i "${rawPhotoPath}" -vf "${filters}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  
  // Limpiar archivos temporales de texto
  try {
    fs.unlinkSync(headlineFile);
    fs.unlinkSync(cintilloFile);
  } catch (e) {}
  
  console.log(`✅ Post gráfico completado con éxito -> ${outputPath}`);
  return outputPath;
}

module.exports = {
  fetchGoogleEntertainmentNews,
  processNewsWithAI,
  generateCelebrityPhoto,
  composeEditorialPostImage
};
