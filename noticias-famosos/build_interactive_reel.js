const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { EdgeTTS } = require('node-edge-tts');

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

const { getRealCelebrityPhotos } = require('./real_photo_engine');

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

function getAudioDuration(filePath) {
  try {
    const cmd = `"${getFfmpegBin()}" -i "${filePath}" 2>&1`;
    const out = execSync(cmd).toString();
    const match = out.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
    if (match) {
      return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseFloat(match[3]);
    }
  } catch (e) {
    const out = (e.stdout || e.stderr || '').toString();
    const match = out.match(/Duration: (\d{2}):(\d{2}):(\d{2}\.\d{2})/);
    if (match) {
      return parseInt(match[1]) * 3600 + parseInt(match[2]) * 60 + parseFloat(match[3]);
    }
  }
  return 4.0;
}

/**
 * Desglosa la noticia en un guion dinámico de 4 escenas interactivas con CTA de compartir y comentar
 */
async function generateMultiSceneScript(newsItem) {
  const titleText = newsItem.titularGrafico || newsItem.title || newsItem.originalNews?.title || 'Noticia de Celebridades';
  const angleText = newsItem.satelliteAngle ? ` (${newsItem.satelliteAngle})` : '';
  console.log(`🤖 Guionista IA: Creando guion multi-escena interactivo para "${titleText}"${angleText}...`);

  const angleGuidance = newsItem.satelliteAngle
    ? `\nENFOQUE SATÉLITE OBLIGATORIO: "${newsItem.satelliteAngle}". Todo el guion de las 4 escenas debe girar específicamente en torno a este ángulo y usar exactamente este titular en la Escena 1: "${titleText}".`
    : '';

  const prompt = `Eres el productor creativo de videos virales en TikTok y Reels para el medio "Radar Chismecito".
Transforma la siguiente noticia de espectáculos en un guion de 4 escenas cortas, informativas y atrapantes para un Reel vertical (9:16).
NOTICIA: "${titleText}"
DETALLES: "${newsItem.copyRedes || newsItem.fullTitle || ''}"${angleGuidance}

REGLAS CRÍTICAS DE CALIDAD Y RETENCIÓN (ANTI-CAÍDA EN 0:02):
- Cero relleno ni frases cliché repetitivas ("ay comadres", "agárrense del asiento"). Ve directo al dato real, nombres, fechas, sedes o declaraciones concretas de la noticia.
- GANCHO HABLADO ANTI-CAÍDA 0:02: La locución ("speech") de la Escena 1 NUNCA debe repetir textualmente el titular de pantalla. Mientras el usuario lee el titular visual, la voz debe arrancar al segundo 0.0 con un dato extra intrigante, contexto exclusivo o pregunta directa que obligue a quedarse a escuchar (ej: "Si eres fan de los noventa no vas a creer quién soltó la exclusiva de su regreso a México...").
- Titulares ("headline") CORTOS y legibles: máximo 6 a 8 palabras en MAYÚSCULAS para que quepan limpios en pantalla móvil.
- Subtítulos ("sub") claros y breves: máximo 5 a 7 palabras.
- Locución ("speech") natural en español mexicano, ágil (12 a 20 palabras por escena), con ritmo de noticiero de espectáculos moderno.
- Escena 1: GANCHO HABLADO DISTINTO AL TITULAR CON EL DATO CLAVE (0-5s).
- Escena 2: CONTEXTO, FECHAS, SEDES Y DETALLES CONCRETOS (5-13s).
- Escena 3: REACCIÓN DEL PÚBLICO / EXCLUSIVIDAD / IMPACTO (13-21s).
- Escena 4: CTA DIRECTO A COMPARTIR, GUARDAR Y COMENTAR (21-27s).

Responde ÚNICAMENTE un JSON válido (sin markdown) con esta estructura:
{
  "scenes": [
    {
      "step": 1,
      "badge": "${(newsItem.cintillo || 'ÚLTIMA HORA • EXCLUSIVA').replace(/"/g, '\\"')}",
      "headline": "${titleText.toUpperCase().replace(/"/g, '\\"')}",
      "sub": "${(newsItem.satelliteSub || 'Subtítulo de 4 a 6 palabras').replace(/"/g, '\\"')}",
      "speech": "Gancho hablado de 12-18 palabras que NO repita el titular visual, sino que arranque con un dato curioso, pregunta o revelación inmediata.",
      "imagePrompt": "Close-up candid paparazzi photograph of the named celebrity at an event under camera flashes, 35mm film, direct paparazzi flash, 8k resolution"
    },
    {
      "step": 2,
      "badge": "ALFOMBRA ROJA • DETALLES",
      "headline": "¡DETALLE PRINCIPAL IMPACTANTE!",
      "sub": "Subtítulo descriptivo",
      "speech": "Locución con los pormenores, fechas, sedes o qué sucedió exactamente.",
      "imagePrompt": "Paparazzi photograph of the celebrity in authentic setting, highly detailed facial expression, editorial photo, 8k"
    },
    {
      "step": 3,
      "badge": "TENDENCIA • INTERNET",
      "headline": "¡REACCIÓN DE LAS REDES!",
      "sub": "La controversia o debate",
      "speech": "Locución sobre cómo reaccionaron los fans, la exclusividad o las posturas divididas.",
      "imagePrompt": "Media press conference or paparazzi crowd with camera lenses and flashes at celebrity event, 8k"
    },
    {
      "step": 4,
      "badge": "GUARDA, COMPARTE Y SÍGUENOS",
      "headline": "¡MÁNDALO Y GUÁRDALO YA!",
      "sub": "Comparte y síguenos en @radarchismecito",
      "speech": "1 frase ágil (14 a 20 palabras) pidiendo mandárselo a alguien, guardar el video para tener el dato y seguir a Radar Chismecito.",
      "imagePrompt": "Atmospheric celebrity party or red carpet VIP scene with bokeh lights, 8k"
    }
  ]
}`;

  try {
    const raw = await callGeminiText(prompt);

    let clean = raw.trim();
    if (clean.startsWith('```json')) clean = clean.replace(/^```json/, '').replace(/```$/, '').trim();
    else if (clean.startsWith('```')) clean = clean.replace(/^```/, '').replace(/```$/, '').trim();
    const parsed = JSON.parse(clean);

    // Asegurar que la Escena 1 conserve el titular y cintillo del satélite si fue provisto
    if (parsed?.scenes?.[0] && newsItem.satelliteAngle) {
      parsed.scenes[0].headline = titleText.toUpperCase();
      if (newsItem.cintillo) parsed.scenes[0].badge = newsItem.cintillo;
      if (newsItem.satelliteSub) parsed.scenes[0].sub = newsItem.satelliteSub;
      if (newsItem.satelliteSpeech) parsed.scenes[0].speech = newsItem.satelliteSpeech;
      if (newsItem.satelliteImagePrompt) parsed.scenes[0].imagePrompt = newsItem.satelliteImagePrompt;
    }

    if (Array.isArray(parsed?.scenes) && parsed.scenes.length > 0) {
      return parsed;
    }
  } catch (err) {
    console.warn(`⚠️ Guionista IA falló o excedió tiempo (${err.message}). Usando guion de respaldo.`);
  }

  return buildFallbackMultiSceneScript(newsItem, titleText);
}

function buildFallbackMultiSceneScript(newsItem, titleText) {
  const celeb = newsItem.personaje || 'esta celebridad';
  const summary = (newsItem.copyRedes || newsItem.fullTitle || titleText || '').replace(/\s+/g, ' ').trim();
  const shortDetail = summary.slice(0, 140) || `Se acaban de filtrar nuevos detalles sobre ${celeb}.`;
  return {
    scenes: [
      {
        step: 1,
        badge: (newsItem.cintillo || 'ÚLTIMA HORA • RADAR CHISMECITO').toUpperCase(),
        headline: titleText.toUpperCase(),
        sub: newsItem.satelliteSub || 'La noticia que sacude las redes',
        speech: newsItem.satelliteSpeech || `¡Última hora! Esto es lo que está pasando ahora mismo con ${celeb}.`,
        imagePrompt: `Close-up candid paparazzi photograph of ${celeb} under camera flashes, 8k`
      },
      {
        step: 2,
        badge: 'DETALLES • EN CONTEXTO',
        headline: `LO QUE SE SABE DE ${celeb.toUpperCase()}`,
        sub: 'Los datos clave de la nota',
        speech: shortDetail,
        imagePrompt: `Editorial press photo of ${celeb} at public event, detailed lighting, 8k`
      },
      {
        step: 3,
        badge: 'TENDENCIA • REDES EN LLAMAS',
        headline: 'REACCIONES EN INTERNET',
        sub: 'El debate ya comenzó',
        speech: `Las redes sociales no tardaron en reaccionar y los comentarios sobre ${celeb} están divididos.`,
        imagePrompt: `Press conference crowd and camera flashes at entertainment event, 8k`
      },
      {
        step: 4,
        badge: 'COMENTA, COMPARTE Y SÍGUENOS',
        headline: '¿TÚ QUÉ OPINAS?',
        sub: 'Comparte y síguenos en @radarchismecito',
        speech: `¿Tú de qué lado estás en este tema de ${celeb}? Coméntalo abajo, pásaselo a tu amix y síguenos en Radar Chismecito.`,
        imagePrompt: `Red carpet VIP event lights with bokeh background, 8k`
      }
    ]
  };
}

/**
 * Genera foto con Gemini 3.1 Flash Image
 */
async function generateScenePhoto(imagePrompt, destPath) {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 40000) {
    return destPath;
  }
  const apiKey = getApiKey();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=${apiKey}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ contents: [{ parts: [{ text: imagePrompt }] }] }),
    signal: AbortSignal.timeout(20000)
  });
  if (!res.ok) throw new Error(`Gemini Image API error ${res.status}`);
  const data = await res.json();
  const candidate = data.candidates?.[0];
  if (candidate?.content?.parts) {
    for (const part of candidate.content.parts) {
      if (part.inlineData && part.inlineData.data) {
        const buf = Buffer.from(part.inlineData.data, 'base64');
        fs.writeFileSync(destPath, buf);
        return destPath;
      }
    }
  }
  throw new Error('No se pudo generar foto para escena');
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

function wrapTextLines(text, maxCharsPerLine = 22, maxLines = 3) {
  const words = (text || '').trim().split(/\s+/).filter(Boolean);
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
  return lines.slice(0, maxLines).join('\n');
}

/**
 * Renderiza una escena individual en 1080x1920 (9:16) respetando la Zona Segura oficial de Meta/TikTok:
 * - X útil: 80..920 px (ancho máximo 840 px)
 * - Y útil: 270..1380 px (alto máximo 1110 px)
 */
function renderSingleSceneVideo(sceneData, photoPath, audioPath, durationSec, outputPath) {
  const fontImpact = getCrossPlatformFontPath('impact');
  const fontArial = getCrossPlatformFontPath('arial');
  
  const tempDir = path.dirname(outputPath);
  const headlineFile = path.join(tempDir, `txt_h_${sceneData.step}_${Date.now()}.txt`);
  const subFile = path.join(tempDir, `txt_s_${sceneData.step}_${Date.now()}.txt`);
  const badgeFile = path.join(tempDir, `txt_b_${sceneData.step}_${Date.now()}.txt`);

  const wrappedHeadline = wrapTextLines(sceneData.headline.toUpperCase(), 22, 3);
  const wrappedSub = wrapTextLines(sceneData.sub || '', 36, 2);
  const cleanBadge = (sceneData.badge || 'RADAR CHISMECITO').toUpperCase().slice(0, 34);

  fs.writeFileSync(headlineFile, wrappedHeadline, 'utf8');
  fs.writeFileSync(subFile, wrappedSub, 'utf8');
  fs.writeFileSync(badgeFile, cleanBadge, 'utf8');

  const headlineFileFf = headlineFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  const subFileFf = subFile.replace(/\\/g, '/').replace(/:/g, '\\:');
  const badgeFileFf = badgeFile.replace(/\\/g, '/').replace(/:/g, '\\:');

  // Dirección de zoom alternada en 1080x1920 estricto (SAR 1:1, DAR 9:16)
  const isZoomIn = sceneData.step % 2 === 1;
  const prep916 = `scale=1200:2133:force_original_aspect_ratio=increase,crop=1200:2133,setsar=1`;
  const zoomFilter = isZoomIn
    ? `${prep916},zoompan=z='min(zoom+0.0018,1.15)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(durationSec * 30)}:s=1080x1920:fps=30,setsar=1`
    : `${prep916},zoompan=z='if(lte(zoom,1.0),1.15,max(1.001,zoom-0.0018))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.ceil(durationSec * 30)}:s=1080x1920:fps=30,setsar=1`;

  // Zona segura Meta/TikTok: x=80..920 (w=840, centro x=500), y=270..1380
  const filterGraph = [
    `[0:v]${zoomFilter},` +
    // Cintillo superior dentro de zona segura (y=270, h=62, x=80, w=840)
    `drawbox=x=80:y=270:w=840:h=62:color=0xFF007F@0.95:t=fill,` +
    `drawbox=x=80:y=330:w=840:h=4:color=0xFFE600@1.0:t=fill,` +
    `drawtext=fontfile='${fontArial}':textfile='${badgeFileFf}':fontcolor=0xFFE600:fontsize=28:x=500-(tw/2):y=288,` +
    // Caja de titular dentro de zona segura inferior (y=1030..1370, x=80, w=840)
    `drawbox=x=80:y=1030:w=840:h=340:color=black@0.80:t=fill,` +
    `drawbox=x=80:y=1030:w=840:h=6:color=0xFF007F@1.0:t=fill,` +
    // Titular principal envuelto en máximo 3 líneas dentro de 840px
    `drawtext=fontfile='${fontImpact}':textfile='${headlineFileFf}':fontcolor=white:fontsize=44:line_spacing=10:shadowcolor=black@0.9:shadowx=3:shadowy=3:x=500-(tw/2):y=1058,` +
    // Subtítulo descriptivo
    `drawtext=fontfile='${fontArial}':textfile='${subFileFf}':fontcolor=0xFFE600:fontsize=26:line_spacing=6:shadowcolor=black@0.8:shadowx=2:shadowy=2:x=500-(tw/2):y=1248,` +
    // Marca de agua limpia sin emojis no soportados
    `drawtext=fontfile='${fontArial}':text='Radar Chismecito  •  @radarchismecito':fontcolor=white@0.85:fontsize=22:x=500-(tw/2):y=1326[vout]`
  ].join('');

  const cmd = `"${getFfmpegBin()}" -y -loop 1 -t ${durationSec} -i "${photoPath}" -i "${audioPath}" -filter_complex "${filterGraph}" -map "[vout]" -map 1:a -r 30 -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });

  try {
    fs.unlinkSync(headlineFile);
    fs.unlinkSync(subFile);
    fs.unlinkSync(badgeFile);
  } catch (e) {}

  return outputPath;
}

/**
 * Concatena los clips de video y añade música de fondo sincronizada
 */
function concatenateScenesWithMusic(clipPaths, finalVideoPath) {
  console.log('🎵 Mezclando clips y agregando música de fondo pop/urbana...');
  const tempDir = path.dirname(finalVideoPath);
  const concatList = path.join(tempDir, `concat_${Date.now()}.txt`);
  
  const fileLines = clipPaths.map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n');
  fs.writeFileSync(concatList, fileLines, 'utf8');

  const rawConcatVideo = path.join(tempDir, `raw_concat_${Date.now()}.mp4`);
  const concatCmd = `"${getFfmpegBin()}" -y -f concat -safe 0 -i "${concatList}" -c copy "${rawConcatVideo}"`;
  execSync(concatCmd, { stdio: 'ignore' });

  // Mezcla de música
  const musicPath = path.join(__dirname, '..', 'background_music.wav');
  if (fs.existsSync(musicPath)) {
    const finalCmd = `"${getFfmpegBin()}" -y -i "${rawConcatVideo}" -stream_loop -1 -i "${musicPath}" -filter_complex "[0:a]volume=1.0[avoice];[1:a]volume=0.10[amusic];[avoice][amusic]amix=inputs=2:duration=first:dropout_transition=2[aout]" -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k -shortest -movflags +faststart "${finalVideoPath}"`;
    execSync(finalCmd, { stdio: 'ignore' });
  } else {
    const fastCmd = `"${getFfmpegBin()}" -y -i "${rawConcatVideo}" -c copy -movflags +faststart "${finalVideoPath}"`;
    execSync(fastCmd, { stdio: 'ignore' });
  }

  try {
    fs.unlinkSync(concatList);
    fs.unlinkSync(rawConcatVideo);
  } catch (e) {}

  console.log(`🎉 ¡Video Reel Interactivo Finalizado con éxito! -> ${finalVideoPath}`);
  return finalVideoPath;
}

const FEMALE_VOICES = ['es-MX-DaliaNeural', 'es-MX-BeatrizNeural', 'es-US-PalomaNeural'];
const MALE_VOICES = ['es-MX-JorgeNeural', 'es-US-AlonsoNeural', 'es-MX-DaliaNeural'];
// Patrón cíclico 60% mujer (3) / 40% hombre (2) alternando
const VOICE_GENDER_PATTERN = ['female', 'male', 'female', 'female', 'male'];

function pickVoiceGender(newsItem = {}) {
  if (newsItem.voiceGender === 'female' || newsItem.voiceGender === 'male') {
    return newsItem.voiceGender;
  }
  if (typeof newsItem.voiceIndex === 'number') {
    return VOICE_GENDER_PATTERN[Math.abs(newsItem.voiceIndex) % VOICE_GENDER_PATTERN.length];
  }
  return Math.random() < 0.6 ? 'female' : 'male';
}

async function synthesizeSpeechWithRetry(text, destPath, gender = 'female') {
  const voices = gender === 'male' ? MALE_VOICES : FEMALE_VOICES;
  for (let attempt = 0; attempt < 4; attempt++) {
    const voice = voices[attempt % voices.length];
    try {
      const tts = new EdgeTTS({
        voice: voice,
        lang: 'es-MX',
        rate: '+8%',
        pitch: '+0Hz',
        outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
      });
      await tts.ttsPromise(text, destPath);
      if (fs.existsSync(destPath) && fs.statSync(destPath).size > 1000) {
        return destPath;
      }
    } catch (err) {
      console.warn(`⚠️ Intento ${attempt + 1} de TTS (${voice}) falló: ${err.message}. Reintentando...`);
      await new Promise(r => setTimeout(r, 1200));
    }
  }
  throw new Error('No se pudo generar audio de locución tras 4 intentos');
}

/**
 * Función principal para crear el Reel Interactivo Multi-Foto
 */
async function buildInteractiveReel(newsItem, outputVideoPath) {
  console.log(`\n======================================================`);
  console.log(`🔥 INICIANDO REEL INTERACTIVO MULTI-FOTO: "${newsItem.titularGrafico || newsItem.title}"`);
  console.log(`======================================================\n`);

  const tempDir = path.join(__dirname, '..', 'temp', `reel_multi_${Date.now()}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  // 1. Guion de 4 escenas y selección de voz (60% mujer / 40% hombre)
  const scriptData = await generateMultiSceneScript(newsItem);
  const voiceGender = pickVoiceGender(newsItem);
  console.log(`🎙️ Locución seleccionada para este Reel: ${voiceGender === 'female' ? 'FEMENINA (60%)' : 'MASCULINA (40%)'}`);

  // 2. Obtener fotografías REALES de la celebridad de bancos de prensa
  const celebrity = newsItem.personaje || 'Miley Cyrus';
  const topic = newsItem.titularGrafico || newsItem.title || '';
  const realPhotos = await getRealCelebrityPhotos(celebrity, topic, 4);

  const clipPaths = [];

  // 3. Procesar cada escena
  for (let i = 0; i < scriptData.scenes.length; i++) {
    const scene = scriptData.scenes[i];
    console.log(`\n🎬 [Escena ${scene.step}/4] ${scene.badge} -> "${scene.headline}"`);
    console.log(`🗣️ Locución: "${scene.speech}"`);

    // Audio TTS con reintento automático y voces de respaldo del género elegido
    const audioPath = path.join(tempDir, `audio_${scene.step}.mp3`);
    await synthesizeSpeechWithRetry(scene.speech, audioPath, voiceGender);
    const audioDur = getAudioDuration(audioPath);
    const sceneDur = Math.max(audioDur + 0.35, 3.2);

    // Selección de fotografía: preferir FOTO REAL del famoso
    let photoPath = realPhotos[i];
    if (photoPath && fs.existsSync(photoPath)) {
      console.log(`⭐ Usando FOTOGRAFÍA REAL auténtica de ${celebrity} -> ${path.basename(photoPath)}`);
    } else {
      photoPath = path.join(tempDir, `photo_ai_${scene.step}.jpg`);
      console.log(`📸 Generando foto de respaldo (${scene.imagePrompt.slice(0, 50)}...)...`);
      await generateScenePhoto(scene.imagePrompt, photoPath);
    }

    // Renderizar clip de video con movimiento y textos
    const clipPath = path.join(tempDir, `clip_${scene.step}.mp4`);
    console.log(`⚡ Renderizando clip de ${sceneDur.toFixed(1)}s...`);
    renderSingleSceneVideo(scene, photoPath, audioPath, sceneDur, clipPath);
    clipPaths.push(clipPath);
  }

  // 3. Ensamblar todo con música
  concatenateScenesWithMusic(clipPaths, outputVideoPath);
  return outputVideoPath;
}

module.exports = {
  buildInteractiveReel,
  generateMultiSceneScript,
  pickVoiceGender
};

// Si se ejecuta directo
if (require.main === module) {
  const catalogPath = path.join(__dirname, 'noticias_del_dia.json');
  const newsList = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const targetNews = newsList[0]; // Miley Cyrus
  const finalReel = path.join(__dirname, 'reel_interactivo_slot_1.mp4');

  buildInteractiveReel(targetNews, finalReel)
    .then(() => console.log('✅ Finalizado en:', finalReel))
    .catch(console.error);
}
