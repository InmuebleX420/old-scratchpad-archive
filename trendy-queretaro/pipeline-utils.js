const fs = require('fs');
const path = require('path');

if (process.platform === 'win32') {
  const rootModules = path.join(__dirname, '..', 'node_modules');
  if (fs.existsSync(rootModules)) {
    process.env.NODE_PATH = (process.env.NODE_PATH ? process.env.NODE_PATH + path.delimiter : '') + rootModules;
    require('module').Module._initPaths();
  }
}

const { execSync, spawnSync } = require('child_process');
const { getNextLofiTrack } = require('./audio-rotator');
const { getRealPhotoForQuery } = require('./real-photo-downloader');
let ffmpeg = null;
try {
  ffmpeg = require('@ffmpeg-installer/ffmpeg');
} catch (e) {}
const { GoogleGenAI } = require('@google/genai');
const { EdgeTTS } = require('node-edge-tts');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

function getApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^GEMINI_API_KEY=(.+)$/m);
    if (match && match[1]) return match[1].trim();
  }
  return '';
}

function getFfmpegBin() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH;
  const winCandidate = 'Z:\\usb1_1\\Descargas\\New folder\\asistente de redes sociales\\daily-jesus\\node_modules\\@ffmpeg-installer\\win32-x64\\ffmpeg.exe';
  if (fs.existsSync(winCandidate)) return winCandidate;
  try {
    if (ffmpeg && ffmpeg.path && fs.existsSync(ffmpeg.path)) return ffmpeg.path;
  } catch (e) {}
  return 'ffmpeg';
}

function getSystemFont() {
  const candidates = [
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/calibrib.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSansBold.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c.replace(/\\/g, '/').replace(/:/g, '\\:');
    }
  }
  return 'arial';
}

/**
 * Divide un texto largo en líneas de máximo maxChars caracteres respetando palabras.
 */
function wrapText(text, maxChars = 34) {
  if (!text) return [''];
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';

  for (const w of words) {
    if ((currentLine + ' ' + w).trim().length <= maxChars) {
      currentLine = (currentLine + ' ' + w).trim();
    } else {
      if (currentLine) lines.push(currentLine);
      currentLine = w;
    }
  }
  if (currentLine) lines.push(currentLine);
  return lines;
}

let realPhotoDownloader = null;
try {
  realPhotoDownloader = require('./real-photo-downloader');
} catch (e) {}

/**
 * Genera la fotografía base de Querétaro usando Fotos Reales de la Web con fallback a Gemini y banco local
 */
async function generateBaseImage(prompt, destPath, queryHint = null) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 40000) {
    console.log(`[Trendy Qro] Usando imagen existente: ${destPath}`);
    return destPath;
  }

  // 1. Intentar descarga de fotografía real de Internet (Wikimedia, Wikipedia, Flickr)
  if (realPhotoDownloader && realPhotoDownloader.getRealPhotoForQuery) {
    const q = queryHint || prompt.split(',')[0] || 'Queretaro';
    try {
      console.log(`[Trendy Qro] Buscando fotografía real en la web para: "${q}"...`);
      const downloaded = await realPhotoDownloader.getRealPhotoForQuery(q, destPath);
      if (downloaded && fs.existsSync(destPath) && fs.statSync(destPath).size > 40000) {
        return destPath;
      }
    } catch (err) {
      console.warn(`[Trendy Qro] Falló búsqueda web de foto real:`, err.message);
    }
  }

  // 2. Intentar generación con IA Gemini 3.1 Flash Image
  console.log(`[Trendy Qro] Generando fotografía base con Gemini 3.1 Flash Image...`);
  const apiKey = getApiKey();
  if (apiKey) {
    const ai = new GoogleGenAI({ apiKey });
    const enhancedPrompt = `${prompt}. High-end professional editorial photography, authentic Querétaro Mexico cityscape and atmosphere, ultra detailed, crisp focus, photorealistic 8k, vibrant natural colors, no text, no watermarks, no distortions.`;

    try {
      const res = await ai.models.generateContent({
        model: 'gemini-3.1-flash-image',
        config: {
          responseModalities: ['TEXT', 'IMAGE']
        },
        contents: enhancedPrompt
      });

      const parts = res.candidates?.[0]?.content?.parts || [];
      const imgPart = parts.find(p => p.inlineData && p.inlineData.data);

      if (imgPart) {
        const buf = Buffer.from(imgPart.inlineData.data, 'base64');
        fs.writeFileSync(destPath, buf);
        console.log(`✅ [Trendy Qro] Fotografía IA guardada (${(buf.length / 1024).toFixed(1)} KB) -> ${destPath}`);
        return destPath;
      }
    } catch (err) {
      console.warn(`[Trendy Qro] Aviso al generar imagen con Gemini: ${err.message}`);
    }
  }

  // 3. Fallback a banco local de imágenes existentes de Querétaro
  const imgDir = path.dirname(destPath);
  if (fs.existsSync(imgDir)) {
    const existingFiles = fs.readdirSync(imgDir).filter(f => (f.startsWith('scene_') || f.startsWith('raw_scene_')) && f.endsWith('.jpg'));
    if (existingFiles.length > 0) {
      // Tomar una imagen existente aleatoria del banco local
      const pick = existingFiles[Math.floor(Math.random() * existingFiles.length)];
      const source = path.join(imgDir, pick);
      if (fs.existsSync(source) && fs.statSync(source).size > 20000) {
        fs.copyFileSync(source, destPath);
        console.log(`✅ [Trendy Qro] Fallback local: usada imagen existente de Querétaro -> ${pick}`);
        return destPath;
      }
    }
  }

  // 4. Fallback final: Crear fondo estético vertical 1080x1920 con FFmpeg
  const ffmpegBin = getFfmpegBin();
  console.log(`[Trendy Qro] Generando fondo estético vertical 1080x1920 de emergencia...`);
  spawnSync(ffmpegBin, [
    '-y',
    '-f', 'lavfi',
    '-i', 'color=c=#1A0B15:s=1080x1920:d=1',
    '-frames:v', '1',
    '-q:v', '2',
    destPath
  ]);
  return destPath;
}

/**
 * Limpia y normaliza anglicismos para que la voz en español mexicano los pronuncie perfecto
 */
function sanitizeTextForTTS(text) {
  if (!text) return '';
  const phoneticMap = [
    [/\bel vibe\b/gi, 'el ambiente'],
    [/\bun vibe\b/gi, 'una vibra'],
    [/\bvibe\b/gi, 'vibra'],
    [/\bun date\b/gi, 'una cita'],
    [/\btu date\b/gi, 'tu pareja'],
    [/\bdate\b/gi, 'cita'],
    [/\baesthetic\b/gi, 'espectacular'],
    [/\bun spot\b/gi, 'un lugar'],
    [/\bel spot\b/gi, 'el lugar'],
    [/\beste spot\b/gi, 'este lugar'],
    [/\bspot\b/gi, 'lugar'],
    [/\bspots\b/gi, 'lugares'],
    [/\brooftop\b/gi, 'terraza'],
    [/\brooftops\b/gi, 'terrazas'],
    [/\bbiergarten\b/gi, 'jardín cervecero'],
    [/\bbrunch\b/gi, 'almuerzo'],
    [/\bshopping\b/gi, 'compras'],
    [/\bhub\b/gi, 'centro'],
    [/\bhubs\b/gi, 'centros'],
    [/\bpet-friendly\b/gi, 'amigable con mascotas'],
    [/\bpet friendly\b/gi, 'amigable con mascotas'],
    [/\bfoodie\b/gi, 'amante de la comida'],
    [/\bfoodies\b/gi, 'amantes de la comida'],
    [/\blifestyle\b/gi, 'estilo de vida'],
    [/\bcool\b/gi, 'increíble'],
    [/\btrends\b/gi, 'tendencias'],
    [/\btrend\b/gi, 'tendencia'],
    [/\bcheve\b/gi, 'cerveza'],
    [/\bchela\b/gi, 'cerveza']
  ];
  let res = text;
  for (const [pattern, replacement] of phoneticMap) {
    res = res.replace(pattern, replacement);
  }
  return res;
}

/**
 * Genera el audio de locución con Edge TTS
 */
async function generateVoiceover(text, destAudioPath) {
  const sanitizedText = sanitizeTextForTTS(text);
  console.log(`[Trendy Qro] Generando locución en voz neutra mexicana (${config.voiceSettings.voice})...`);
  console.log(`[Trendy Qro] Texto fonético para voz: "${sanitizedText}"`);
  const tts = new EdgeTTS({
    voice: config.voiceSettings.voice,
    rate: config.voiceSettings.rate,
    pitch: config.voiceSettings.pitch
  });

  await tts.ttsPromise(sanitizedText, destAudioPath);
  console.log(`✅ [Trendy Qro] Audio de voz generado en: ${destAudioPath}`);
  return destAudioPath;
}

/**
 * Elimina emojis para que FFmpeg drawtext (Arial/LiberationSans) nunca muestre cuadros vacíos □□
 */
function stripEmojisForOverlay(str) {
  return (str || '')
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}]/gu, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * Renders an ultra-modern Flash News Card (1080x1350 - IG Portrait 4:5)
 */
function renderFlashNewsCard(newsItem, inputImagePath, outputCardPath) {
  console.log(`[Trendy Qro] Componiendo placa de noticia flash 1080x1350...`);
  const fontPath = getSystemFont();

  const tempDir = path.join(__dirname, 'assets');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const badgeText = stripEmojisForOverlay(newsItem.badge || config.editorialStyle.badgeDefault).toUpperCase();
  const zoneText = stripEmojisForOverlay(newsItem.zone || 'Querétaro, Qro.').toUpperCase();
  
  const headlineLines = wrapText(newsItem.headline || 'NOTICIA DE ÚLTIMA HORA', 28);
  const subtitleLines = wrapText(newsItem.subtitle || '', 40);
  const brandFooter = `${config.projectName.toUpperCase()} • ${config.handle}`;

  // Escribir archivos temporales de texto para evitar errores de escape en Windows/FFmpeg
  const badgeFile = path.join(tempDir, 't_badge.txt');
  const zoneFile = path.join(tempDir, 't_zone.txt');
  const head1File = path.join(tempDir, 't_head1.txt');
  const head2File = path.join(tempDir, 't_head2.txt');
  const head3File = path.join(tempDir, 't_head3.txt');
  const subFile = path.join(tempDir, 't_sub.txt');
  const brandFile = path.join(tempDir, 't_brand.txt');

  fs.writeFileSync(badgeFile, badgeText, 'utf8');
  fs.writeFileSync(zoneFile, zoneText, 'utf8');
  fs.writeFileSync(head1File, (headlineLines[0] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(head2File, (headlineLines[1] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(head3File, (headlineLines[2] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(subFile, subtitleLines.join('\n'), 'utf8');
  fs.writeFileSync(brandFile, brandFooter, 'utf8');

  const escapePath = p => p.replace(/\\/g, '/').replace(/:/g, '\\:');

  // Filtros de FFmpeg:
  // 1. Escalar y recortar a 1080x1350
  // 2. Degradado/Caja oscura semitransparente inferior para lectura 100% nítida
  // 3. Barra superior con Badge llamativo
  // 4. Ubicación destacada
  // 5. Titular grande en negrita
  // 6. Subtítulo explicativo
  // 7. Pie de marca con borde estético
  const vf = [
    `scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350`,
    // Barra superior semi-oscura
    `drawbox=y=0:h=120:color=black@0.60:t=fill`,
    // Badge superior
    `drawbox=x=45:y=35:w=440:h=50:color=#800020@0.95:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(badgeFile)}':fontcolor=white:fontsize=22:x=60:y=48`,
    // Watermark superior derecho
    `drawtext=fontfile='${fontPath}':text='QUERÉTARO':fontcolor=white@0.85:fontsize=22:x=w-tw-50:y=48`,
    // Caja inferior con degradado visual / placa oscura
    `drawbox=y=680:h=670:color=black@0.88:t=fill`,
    // Línea de acento color vino
    `drawbox=y=675:h=5:color=#800020@1.0:t=fill`,
    // Tag de zona / ubicación
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(zoneFile)}':fontcolor=#F5C518:fontsize=28:x=55:y=720`,
    // Titular línea 1
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(head1File)}':fontcolor=white:fontsize=48:x=55:y=775`,
    // Titular línea 2
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(head2File)}':fontcolor=white:fontsize=48:x=55:y=835`,
    // Titular línea 3 (si existe)
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(head3File)}':fontcolor=white:fontsize=48:x=55:y=895`,
    // Subtítulo
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(subFile)}':fontcolor=#E0E0E0:fontsize=26:line_spacing=8:x=55:y=975`,
    // Separador sutil
    `drawbox=x=55:y=1220:w=970:h=2:color=white@0.25:t=fill`,
    // Footer con Branding
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(brandFile)}':fontcolor=white@0.75:fontsize=24:x=55:y=1255`,
    `drawtext=fontfile='${fontPath}':text='MÁS DETALLES EN DESCRIPCIÓN':fontcolor=#F5C518@0.9:fontsize=20:x=w-tw-55:y=1258`
  ].join(',');

  const cmd = `"${getFfmpegBin()}" -y -i "${inputImagePath}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputCardPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  console.log(`✅ [Trendy Qro] Placa flash terminada -> ${outputCardPath}`);
  return outputCardPath;
}

/**
 * Descarga una fotografía pública HD desde Wikimedia Commons
 */
async function downloadWebImage(query, destPath) {
  try {
    const searchUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(query)}&gsrlimit=4&prop=imageinfo&iiprop=url|size&format=json`;
    const res = await fetch(searchUrl, { headers: { 'User-Agent': 'TrendyQueretaro/1.0 (info@trendyqueretaro.mx)' } });
    const data = await res.json();
    const pages = Object.values(data.query?.pages || {});
    for (const page of pages) {
      const url = page.imageinfo?.[0]?.url;
      if (url && (url.toLowerCase().endsWith('.jpg') || url.toLowerCase().endsWith('.jpeg') || url.toLowerCase().endsWith('.png'))) {
        const imgRes = await fetch(url, { headers: { 'User-Agent': 'TrendyQueretaro/1.0' } });
        if (imgRes.ok) {
          const buf = await imgRes.arrayBuffer();
          if (buf.byteLength > 50000) {
            fs.writeFileSync(destPath, Buffer.from(buf));
            console.log(`✅ [Trendy Qro] Imagen web HD descargada (${(buf.byteLength / 1024).toFixed(1)} KB) -> ${destPath}`);
            return destPath;
          }
        }
      }
    }
  } catch (err) {
    console.warn('[Trendy Qro] Aviso al buscar imagen web:', err.message);
  }
  return null;
}

function standardizeImage(inputPath, outputPath) {
  const ffmpeg = getFfmpegBin();
  const cmd = `"${ffmpeg}" -y -i "${inputPath}" -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -frames:v 1 -update 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputPath;
}

/**
 * Prepara un pack de 4 imágenes HD sincronizadas con la narrativa del guión (Beat-by-Beat)
 */
/**
 * Descarga una URL real de Wikimedia/Web a disco con User-Agent válido y verificación de tamaño
 */
async function downloadVerifiedPhoto(url, destPath) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'TrendyQueretaro/1.0 (https://trendyqueretaro.mx; info@trendyqueretaro.mx)'
      },
      signal: AbortSignal.timeout(15000)
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length >= 25000) {
      fs.writeFileSync(destPath, buf);
      return true;
    }
  } catch (e) {
    console.warn(`[Trendy Qro] Error descargando foto verificada: ${e.message}`);
  }
  return false;
}

/**
 * Obtiene EXCLUSIVAMENTE 4 fotografías REALES y VERIFICADAS pertenecientes al lugar exacto de newsItem.
 * Jamás mezcla fotos de otros lugares ni imágenes aleatorias.
 */
async function fetchOrGenerateSceneImages(newsItem, baseTimeId) {
  const imgDir = path.join(__dirname, 'images');
  const cacheRoot = path.join(__dirname, 'cache-places');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  if (!fs.existsSync(cacheRoot)) fs.mkdirSync(cacheRoot, { recursive: true });

  const placeId = newsItem.placeId || 'queretaro-general';
  const placeCacheDir = path.join(cacheRoot, placeId);
  if (!fs.existsSync(placeCacheDir)) fs.mkdirSync(placeCacheDir, { recursive: true });

  const verifiedPool = Array.isArray(newsItem.verifiedPhotos) ? [...newsItem.verifiedPhotos] : [];
  if (verifiedPool.length === 0) {
    throw new Error(`El lugar "${newsItem.placeName || newsItem.zone}" no tiene fotografías reales verificadas asignadas.`);
  }

  // Rotar el orden del pool para que si un lugar vuelve a salir días después muestre fotos distintas
  const offset = Math.floor(Math.random() * verifiedPool.length);
  const rotatedPool = [...verifiedPool.slice(offset), ...verifiedPool.slice(0, offset)];

  const collectedImages = [];
  console.log(`[Trendy Qro] Obteniendo 4 fotos REALES verificadas de "${newsItem.placeName || newsItem.zone}" (pool: ${rotatedPool.length})...`);

  for (let i = 0; i < rotatedPool.length && collectedImages.length < 4; i++) {
    const photo = rotatedPool[i];
    const sceneIdx = collectedImages.length + 1;
    const finalDest = path.join(imgDir, `scene_${sceneIdx}_${newsItem.slot}_${baseTimeId}.jpg`);

    // Caso 1: Negocio autorizado con fotos locales reales
    if (photo.localPath && fs.existsSync(photo.localPath)) {
      try {
        standardizeImage(photo.localPath, finalDest);
        console.log(`✅ [Trendy Qro] [${sceneIdx}/4] Foto real autorizada lista: ${photo.title}`);
        collectedImages.push(finalDest);
        continue;
      } catch (err) {
        console.warn(`[Trendy Qro] Error estandarizando foto autorizada ${photo.title}:`, err.message);
        continue;
      }
    }

    // Caso 2: Foto real verificada de Wikimedia Commons (con caché persistente por lugar)
    const safeName = (photo.title || `photo_${i}.jpg`).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const cachedRaw = path.join(placeCacheDir, safeName.endsWith('.jpg') || safeName.endsWith('.png') ? safeName : `${safeName}.jpg`);

    let ready = fs.existsSync(cachedRaw) && fs.statSync(cachedRaw).size >= 25000;
    if (!ready && photo.thumbUrl) {
      ready = await downloadVerifiedPhoto(photo.thumbUrl, cachedRaw);
    }
    if (!ready && photo.url && photo.url !== photo.thumbUrl) {
      ready = await downloadVerifiedPhoto(photo.url, cachedRaw);
    }

    if (ready) {
      try {
        standardizeImage(cachedRaw, finalDest);
        console.log(`✅ [Trendy Qro] [${sceneIdx}/4] Foto real de "${newsItem.placeName}" lista: ${photo.title}`);
        collectedImages.push(finalDest);
      } catch (err) {
        console.warn(`[Trendy Qro] Error procesando foto ${photo.title}:`, err.message);
        try { fs.unlinkSync(cachedRaw); } catch (e) {}
      }
    }
  }

  if (collectedImages.length === 0) {
    throw new Error(`No se pudo descargar ninguna foto real verificada de "${newsItem.placeName || newsItem.zone}".`);
  }

  // Si un lugar solo pudo bajar 2 o 3 fotos por red lenta, repetir SOLO fotos de ese MISMO lugar (nunca de otro)
  const baseCount = collectedImages.length;
  while (collectedImages.length < 4) {
    collectedImages.push(collectedImages[collectedImages.length % baseCount]);
  }

  console.log(`✅ [Trendy Qro] Pack de ${collectedImages.length} fotos REALES verificadas de "${newsItem.placeName}" completado.`);
  return collectedImages;
}

/**
 * Genera un Reel vertical dinámico 1080x1920 (9:16) de ~50 segundos con secuencia multi-escena, locución sin silencios y música cozy lofi
 */
async function renderNewsReelVideo(newsItem, inputImages, destVideoPath) {
  const destDir = path.dirname(destVideoPath);
  if (!fs.existsSync(destDir)) fs.mkdirSync(destDir, { recursive: true });
  const images = Array.isArray(inputImages) ? inputImages : [inputImages];
  console.log(`[Trendy Qro] Creando Reel de video de ~50s con ${images.length} imágenes para slot #${newsItem.slot}...`);
  const fontPath = getSystemFont();
  const ffmpeg = getFfmpegBin();

  const tempDir = path.join(__dirname, 'assets');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });
  const rawAudio = path.join(tempDir, `tts_raw_${newsItem.slot}_${Date.now()}.mp3`);
  const trimmedAudio = path.join(tempDir, `tts_trimmed_${newsItem.slot}_${Date.now()}.mp3`);

  // 1. Generar audio de voz
  await generateVoiceover(newsItem.voiceScript, rawAudio);

  // 2. Recortar silencios y tiempos muertos al inicio y fin (sin cortes bruscos en el habla)
  console.log('[Trendy Qro] Eliminando silencios y tiempos muertos de la locución...');
  try {
    const trimCmd = `"${ffmpeg}" -y -i "${rawAudio}" -af "silenceremove=start_periods=1:start_duration=0.08:start_threshold=-42dB,areverse,silenceremove=start_periods=1:start_duration=0.08:start_threshold=-42dB,areverse" -c:a libmp3lame -q:a 2 "${trimmedAudio}"`;
    execSync(trimCmd, { stdio: 'ignore' });
  } catch (err) {
    console.warn('[Trendy Qro] No se pudo recortar silencios, usando audio original:', err.message);
    try { fs.copyFileSync(rawAudio, trimmedAudio); } catch (e) {}
  }

  // 3. Obtener duración exacta de la voz recortada
  let durationSec = 48;
  try {
    const res = spawnSync(ffmpeg, ['-i', trimmedAudio], { encoding: 'utf8' });
    const fullOut = (res.stderr || '') + (res.stdout || '');
    const m = fullOut.match(/Duration:\s*(\d{2}):(\d{2}):(\d{2}\.\d{2})/i);
    if (m) {
      const sec = parseFloat(m[3]) + parseInt(m[2], 10) * 60 + parseInt(m[1], 10) * 3600;
      durationSec = Math.max(10, parseFloat(sec.toFixed(2)));
    }
  } catch (e) {
    // Fallback duration
  }

  console.log(`[Trendy Qro] Duración limpia de locución (sin tiempos muertos): ${durationSec}s`);

  // 4. Seleccionar pista musical Cozy Lo-Fi de fondo
  const lofiTrack = getNextLofiTrack();
  if (lofiTrack) {
    console.log(`[Trendy Qro] Pista musical Cozy Lo-Fi seleccionada: ${lofiTrack.filename}`);
  }

  const badgeText = stripEmojisForOverlay(newsItem.badge || config.editorialStyle.badgeDefault).toUpperCase();
  const zoneText = stripEmojisForOverlay(newsItem.zone || 'Querétaro, Qro.').toUpperCase();
  const headlineLines = wrapText(newsItem.headline || 'NOTICIA DE ÚLTIMA HORA', 26);
  const brandFooter = `${config.projectName.toUpperCase()} • ${config.handle}`;

  const badgeFile = path.join(tempDir, 'rv_badge.txt');
  const zoneFile = path.join(tempDir, 'rv_zone.txt');
  const head1File = path.join(tempDir, 'rv_head1.txt');
  const head2File = path.join(tempDir, 'rv_head2.txt');
  const head3File = path.join(tempDir, 'rv_head3.txt');
  const brandFile = path.join(tempDir, 'rv_brand.txt');

  fs.writeFileSync(badgeFile, badgeText, 'utf8');
  fs.writeFileSync(zoneFile, zoneText, 'utf8');
  fs.writeFileSync(head1File, (headlineLines[0] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(head2File, (headlineLines[1] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(head3File, (headlineLines[2] || '').toUpperCase(), 'utf8');
  fs.writeFileSync(brandFile, brandFooter, 'utf8');

  const escapePath = p => p.replace(/\\/g, '/').replace(/:/g, '\\:');

  // 5. Crear lista de concatenación multi-imagen con duración exacta para no tener tiempos muertos al final
  const durationPerImage = (durationSec / images.length).toFixed(2);
  const concatListFile = path.join(tempDir, `concat_${Date.now()}.txt`);
  const concatLines = [];
  for (const img of images) {
    concatLines.push(`file '${path.resolve(img).replace(/\\/g, '/')}'`);
    concatLines.push(`duration ${durationPerImage}`);
  }
  concatLines.push(`file '${path.resolve(images[images.length - 1]).replace(/\\/g, '/')}'`);
  fs.writeFileSync(concatListFile, concatLines.join('\n'), 'utf8');

  // 6. Configurar filtros FFmpeg para video y mezcla de audio (Voz 1.0 + Música Lofi 0.16 de fondo)
  let filterComplex;
  let ffmpegArgs;

  if (lofiTrack && fs.existsSync(lofiTrack.path)) {
    filterComplex = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[vbase]`,
      `[vbase]drawbox=y=0:h=160:color=black@0.65:t=fill,` +
      `drawbox=x=50:y=50:w=450:h=55:color=#800020@0.95:t=fill,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(badgeFile)}':fontcolor=white:fontsize=24:x=68:y=65,` +
      `drawtext=fontfile='${fontPath}':text='QUERÉTARO':fontcolor=white@0.85:fontsize=24:x=w-tw-60:y=65,` +
      `drawbox=y=1240:h=480:color=black@0.88:t=fill,` +
      `drawbox=y=1235:h=5:color=#800020@1.0:t=fill,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(zoneFile)}':fontcolor=#F5C518:fontsize=32:x=60:y=1280,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head1File)}':fontcolor=white:fontsize=50:x=60:y=1340,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head2File)}':fontcolor=white:fontsize=50:x=60:y=1405,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head3File)}':fontcolor=white:fontsize=50:x=60:y=1470,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(brandFile)}':fontcolor=white@0.75:fontsize=26:x=60:y=1640[vout]`,
      `[1:a]volume=1.0[voice]`,
      `[2:a]volume=0.16,afade=t=in:st=0:d=1,afade=t=out:st=${Math.max(1, durationSec - 1.2)}:d=1.2[lofi]`,
      `[voice][lofi]amix=inputs=2:duration=first:dropout_transition=0[aout]`
    ].join(';');

    ffmpegArgs = [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatListFile,
      '-i', trimmedAudio,
      '-stream_loop', '-1',
      '-i', lofiTrack.path,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', durationSec.toString(),
      '-r', '25',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      destVideoPath
    ];
  } else {
    filterComplex = [
      `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920[vbase]`,
      `[vbase]drawbox=y=0:h=160:color=black@0.65:t=fill,` +
      `drawbox=x=50:y=50:w=450:h=55:color=#800020@0.95:t=fill,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(badgeFile)}':fontcolor=white:fontsize=24:x=68:y=65,` +
      `drawtext=fontfile='${fontPath}':text='QUERÉTARO':fontcolor=white@0.85:fontsize=24:x=w-tw-60:y=65,` +
      `drawbox=y=1240:h=480:color=black@0.88:t=fill,` +
      `drawbox=y=1235:h=5:color=#800020@1.0:t=fill,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(zoneFile)}':fontcolor=#F5C518:fontsize=32:x=60:y=1280,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head1File)}':fontcolor=white:fontsize=50:x=60:y=1340,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head2File)}':fontcolor=white:fontsize=50:x=60:y=1405,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(head3File)}':fontcolor=white:fontsize=50:x=60:y=1470,` +
      `drawtext=fontfile='${fontPath}':textfile='${escapePath(brandFile)}':fontcolor=white@0.75:fontsize=26:x=60:y=1640[vout]`,
      `[1:a]volume=1.0[aout]`
    ].join(';');

    ffmpegArgs = [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatListFile,
      '-i', trimmedAudio,
      '-filter_complex', filterComplex,
      '-map', '[vout]',
      '-map', '[aout]',
      '-t', durationSec.toString(),
      '-r', '25',
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      destVideoPath
    ];
  }

  const renderProc = spawnSync(ffmpeg, ffmpegArgs, { encoding: 'utf8' });
  if (renderProc.status !== 0) {
    console.error('FFmpeg render error:', renderProc.stderr);
    throw new Error(`FFmpeg error: ${renderProc.stderr}`);
  }

  // Limpiar temporales
  try { fs.unlinkSync(rawAudio); } catch (e) {}
  try { fs.unlinkSync(trimmedAudio); } catch (e) {}
  try { fs.unlinkSync(concatListFile); } catch (e) {}

  console.log(`✅ [Trendy Qro] Video Reel vertical (~${durationSec}s) multi-escena con música Lo-Fi listo -> ${destVideoPath}`);
  return destVideoPath;
}

/**
 * Subida a CDN público para distribución con Buffer
 */
async function uploadToPublicCDN(filePath) {
  const fileName = path.basename(filePath);
  console.log(`[Trendy Qro] Subiendo archivo ${fileName} a CDN para Buffer...`);
  const fileData = fs.readFileSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const mimeType = ext === '.mp4' ? 'video/mp4' : 'image/jpeg';
  const blob = new Blob([fileData], { type: mimeType });

  // 1. Firebase Storage
  try {
    const objectPath = `organizations/trendyqueretaro/${path.basename(filePath, ext)}_${Date.now()}${ext}`;
    const bucket = 'inmueblex-3e5e3.firebasestorage.app';
    const up = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`, {
      method: 'POST', headers: { 'Content-Type': mimeType }, body: fileData
    });
    if (up.ok) {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
      console.log('✅ URL permanente en Firebase Storage:', url);
      return url;
    }
  } catch (err) {
    console.warn('[Trendy Qro] Firebase Storage no disponible, intentando respaldo...', err.message);
  }

  // 2. Uguu.se
  try {
    const form = new FormData();
    form.append('files[]', blob, fileName);
    const res = await fetch('https://uguu.se/upload.php', { method: 'POST', body: form });
    const json = await res.json();
    if (json.success && json.files && json.files[0] && json.files[0].url) {
      const publicUrl = json.files[0].url;
      console.log('✅ URL pública obtenida en Uguu:', publicUrl);
      return publicUrl;
    }
  } catch (err) {
    console.warn('[Trendy Qro] Uguu falló, intentando Tmpfiles...', err.message);
  }

  // 3. Tmpfiles.org
  try {
    const form = new FormData();
    form.append('file', blob, fileName);
    const res = await fetch('https://tmpfiles.org/api/v1/upload', { method: 'POST', body: form });
    const json = await res.json();
    if (json.status === 'success' && json.data && json.data.url) {
      const directUrl = json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      console.log('✅ URL pública en Tmpfiles:', directUrl);
      return directUrl;
    }
  } catch (err) {
    console.warn('[Trendy Qro] Tmpfiles falló:', err.message);
  }

  throw new Error('No se pudo subir a ningún CDN público.');
}

module.exports = {
  config,
  getApiKey,
  getFfmpegBin,
  generateBaseImage,
  downloadWebImage,
  fetchOrGenerateSceneImages,
  generateVoiceover,
  renderFlashNewsCard,
  renderNewsReelVideo,
  uploadToPublicCDN
};
