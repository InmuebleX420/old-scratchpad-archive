/**
 * Motor de Renderizado de Video para "Mi Zodiaco Hoy" (@mizodiacohoy)
 * Formato Oficial: Video Vertical 9:16 (1080x1920) optimizado para Reels, TikTok y YouTube Shorts
 * Cumplimiento estricto de Safe Zones para plataformas móviles y compatibilidad faststart.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');

let ffmpegExecutable = process.env.FFMPEG_PATH;
if (!ffmpegExecutable) {
  const localTools = path.join(__dirname, '..', 'tools', 'ffmpeg-9.0.2-essentials_build', 'bin', 'ffmpeg.exe');
  if (fs.existsSync(localTools)) {
    ffmpegExecutable = localTools;
  } else {
    try {
      const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
      ffmpegExecutable = ffmpegInstaller.path;
    } catch (e) {
      ffmpegExecutable = 'ffmpeg';
    }
  }
}

const LOCAL_FONT_PATH = path.join(__dirname, 'assets', 'font_bold.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
const FONT_PATH = fs.existsSync(path.join(__dirname, 'assets', 'font_bold.ttf'))
  ? LOCAL_FONT_PATH
  : (process.platform === 'win32' ? 'C:/Windows/Fonts/segoeuib.ttf'.replace(/:/g, '\\:') : 'DejaVuSans-Bold');
const BRAND_CONFIG = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

// Medir duración exacta del audio generado
function getAudioDuration(filePath) {
  try {
    const res = spawnSync(ffmpegExecutable, ['-i', filePath], { encoding: 'utf8' });
    const output = (res.stdout || '') + (res.stderr || '');
    const match = output.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (match) {
      return parseFloat(match[1]) * 3600 + parseFloat(match[2]) * 60 + parseFloat(match[3]);
    }
  } catch (e) {
    console.error('Error calculando duración:', e);
  }
  return 10.0;
}

// Envuelve texto en líneas de longitud máxima
function wrapText(text, maxChars = 36) {
  const words = text.split(/\s+/);
  const lines = [];
  let current = '';

  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxChars) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines;
}

// Generación robusta de TTS con reintentos y backoff para evitar error 429
async function generateTTSWithRetry(speechText, audioPath, voice, rate = '+10%', maxRetries = 4) {
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      const tts = new EdgeTTS({
        voice: voice,
        lang: 'es-MX',
        outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
        rate: rate || '+10%'
      });
      await tts.ttsPromise(speechText, audioPath);
      await new Promise(r => setTimeout(r, 800));
      return;
    } catch (err) {
      console.warn(`⚠️ [TTS] Reintento ${attempt}/${maxRetries} (${err.message}). Esperando ${attempt * 3}s...`);
      if (attempt === maxRetries) throw err;
      await new Promise(r => setTimeout(r, attempt * 3000));
    }
  }
}

// Escapar caracteres para FFmpeg drawtext
function escapeFfmpegText(str) {
  if (!str) return '';
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%')
    .replace(/:/g, '\\:');
}

/**
 * Escena de Signo Individual
 */
async function renderSignScene(signData, dateTitle, tempDir, index, voice = 'es-MX-DaliaNeural') {
  const signId = `${String(index).padStart(2, '0')}_${signData.sign.toLowerCase()}`;
  const audioPath = path.join(tempDir, `audio_${signId}.mp3`);
  const clipVideoPath = path.join(tempDir, `clip_${signId}.mp4`);
  const bgImage = path.join(__dirname, 'assets', 'cosmic_bg_vertical.jpg');

  // Frase concisa para Reels rápidos
  const speechText = `${signData.sign}. ${signData.prediction} Tu color de poder es ${signData.luckyColor}, y tu número cósmico el ${signData.luckyNumber}.`;

  await generateTTSWithRetry(speechText, audioPath, voice, BRAND_CONFIG.astrologyRules.voiceRate || '+10%');
  const audioDuration = getAudioDuration(audioPath);
  const totalDuration = audioDuration + 0.5;

  const wrappedPrediction = wrapText(signData.prediction, 36);

  const filterParts = [
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,
    // Header Superior
    `drawtext=fontfile='${FONT_PATH}':text='✨ MI ZODIACO HOY ✨':fontsize=36:fontcolor=#E5C07B:x=(w-text_w)/2:y=210:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText(dateTitle.toUpperCase())}':fontsize=24:fontcolor=#CCCCCC:x=(w-text_w)/2:y=265:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    
    // Cabecera del Signo
    `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText(signData.sign.toUpperCase())}':fontsize=70:fontcolor=#F5D061:x=(w-text_w)/2:y=345:shadowcolor=black@0.9:shadowx=3:shadowy=3`,
    `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText((signData.dates || '').toUpperCase())} • ${escapeFfmpegText((signData.element || '').toUpperCase())}':fontsize=25:fontcolor=#E0E0E0:x=(w-text_w)/2:y=435:shadowcolor=black@0.8:shadowx=2:shadowy=2`,

    // Tarjeta
    `drawbox=x=70:y=490:w=940:h=700:color=black@0.82:t=fill`,
    `drawbox=x=70:y=490:w=12:h=700:color=#E5C07B:t=fill`,
    `drawbox=x=70:y=490:w=940:h=700:color=#E5C07B@0.4:t=2`
  ];

  wrappedPrediction.forEach((line, idx) => {
    const yPos = 550 + (idx * 52);
    filterParts.push(
      `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText(line)}':fontsize=38:fontcolor=white:x=115:y=${yPos}:shadowcolor=black@0.8:shadowx=2:shadowy=2`
    );
  });

  const metricsStartY = 550 + (wrappedPrediction.length * 52) + 40;
  filterParts.push(
    `drawtext=fontfile='${FONT_PATH}':text='COLOR DE PODER\\: ${escapeFfmpegText(signData.luckyColor.toUpperCase())}':fontsize=30:fontcolor=#E5C07B:x=115:y=${metricsStartY}`,
    `drawtext=fontfile='${FONT_PATH}':text='NÚMERO CÓSMICO\\: ${signData.luckyNumber}':fontsize=30:fontcolor=#E5C07B:x=115:y=${metricsStartY + 50}`
  );

  if (signData.shortAdvice) {
    filterParts.push(
      `drawtext=fontfile='${FONT_PATH}':text='CONSEJO\\: ${escapeFfmpegText(signData.shortAdvice)}':fontsize=28:fontcolor=#00E5FF:x=115:y=${metricsStartY + 105}`
    );
  }

  // Footer Safe Zone
  filterParts.push(
    `drawtext=fontfile='${FONT_PATH}':text='✨ Comenta tu signo para decretar ✨':fontsize=32:fontcolor=white:x=(w-text_w)/2:y=1260:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='@mizodiacohoy • 06\\:00 AM CST':fontsize=24:fontcolor=#E5C07B:x=(w-text_w)/2:y=1320:shadowcolor=black@0.8:shadowx=2:shadowy=2`
  );

  console.log(`[FFmpeg] Renderizando escena de ${signData.sign} (${totalDuration.toFixed(1)}s)...`);
  const args = [
    '-y',
    '-loop', '1',
    '-t', totalDuration.toFixed(3),
    '-i', bgImage,
    '-i', audioPath,
    '-filter_complex', `[0:v]${filterParts.join(',')}[v]`,
    '-map', '[v]',
    '-map', '1:a',
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-ar', '44100',
    '-ac', '2',
    '-b:a', '192k',
    '-shortest',
    clipVideoPath
  ];

  const proc = spawnSync(ffmpegExecutable, args, { encoding: 'utf8' });
  if (proc.status !== 0) throw new Error(`FFmpeg error en escena ${signData.sign}: ${proc.stderr}`);

  return { clipVideoPath, totalDuration };
}

/**
 * Escena de Intro para un Elemento específico
 */
async function renderElementIntroScene(elementName, emoji, signsList, dateTitle, tempDir, voice = 'es-MX-DaliaNeural') {
  const audioPath = path.join(tempDir, `audio_intro_${elementName.toLowerCase()}.mp3`);
  const clipVideoPath = path.join(tempDir, `clip_intro_${elementName.toLowerCase()}.mp4`);
  const bgImage = path.join(__dirname, 'assets', 'cosmic_bg_vertical.jpg');

  const speechText = `Signos de ${elementName}. ${signsList.join(', ')}. Este es su mensaje urgente del universo para hoy.`;

  await generateTTSWithRetry(speechText, audioPath, voice, BRAND_CONFIG.astrologyRules.voiceRate || '+10%');
  const audioDuration = getAudioDuration(audioPath);
  const totalDuration = audioDuration + 0.5;

  const filterParts = [
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,
    `drawtext=fontfile='${FONT_PATH}':text='✨ MI ZODIACO HOY ✨':fontsize=40:fontcolor=#E5C07B:x=(w-text_w)/2:y=230:shadowcolor=black@0.9:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText(dateTitle.toUpperCase())}':fontsize=28:fontcolor=#CCCCCC:x=(w-text_w)/2:y=295:shadowcolor=black@0.9:shadowx=2:shadowy=2`,

    // Tarjeta de Elemento
    `drawbox=x=70:y=480:w=940:h=720:color=black@0.85:t=fill`,
    `drawbox=x=70:y=480:w=12:h=720:color=#F5D061:t=fill`,
    `drawbox=x=70:y=480:w=940:h=720:color=#E5C07B@0.4:t=2`,

    `drawtext=fontfile='${FONT_PATH}':text='ELEMENTO ${elementName.toUpperCase()}':fontsize=56:fontcolor=#F5D061:x=(w-text_w)/2:y=550:shadowcolor=black@0.9:shadowx=3:shadowy=3`,
    `drawtext=fontfile='${FONT_PATH}':text='${signsList.map(s => s.toUpperCase()).join(' • ')}':fontsize=36:fontcolor=#00E5FF:x=(w-text_w)/2:y=650:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='MENSAJE URGENTE DEL UNIVERSO':fontsize=30:fontcolor=white:x=(w-text_w)/2:y=760:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='Descubre tu predicción de hoy 👇':fontsize=34:fontcolor=#E5C07B:x=(w-text_w)/2:y=850:shadowcolor=black@0.8:shadowx=2:shadowy=2`,

    `drawtext=fontfile='${FONT_PATH}':text='@mizodiacohoy • 06\\:00 AM CST':fontsize=24:fontcolor=#CCCCCC:x=(w-text_w)/2:y=1290:shadowcolor=black@0.8:shadowx=2:shadowy=2`
  ];

  console.log(`[FFmpeg] Renderizando Intro ${elementName} (${totalDuration.toFixed(1)}s)...`);
  const args = [
    '-y',
    '-loop', '1',
    '-t', totalDuration.toFixed(3),
    '-i', bgImage,
    '-i', audioPath,
    '-filter_complex', `[0:v]${filterParts.join(',')}[v]`,
    '-map', '[v]',
    '-map', '1:a',
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-ar', '44100',
    '-ac', '2',
    '-b:a', '192k',
    '-shortest',
    clipVideoPath
  ];

  const proc = spawnSync(ffmpegExecutable, args, { encoding: 'utf8' });
  if (proc.status !== 0) throw new Error(`Error FFmpeg intro ${elementName}: ${proc.stderr}`);
  return { clipVideoPath, totalDuration };
}

/**
 * Escena de Outro para Reel de Elemento
 */
async function renderElementOutroScene(elementName, tempDir, voice = 'es-MX-DaliaNeural') {
  const audioPath = path.join(tempDir, `audio_outro_${elementName.toLowerCase()}.mp3`);
  const clipVideoPath = path.join(tempDir, `clip_outro_${elementName.toLowerCase()}.mp4`);
  const bgImage = path.join(__dirname, 'assets', 'cosmic_bg_vertical.jpg');

  const speechText = `Signos de ${elementName}, comenten "Hecho está" y su signo para decretar, compártanlo con alguien que necesite esta señal y sígannos en Mi Zodiaco Hoy.`;

  await generateTTSWithRetry(speechText, audioPath, voice, BRAND_CONFIG.astrologyRules.voiceRate || '+10%');
  const audioDuration = getAudioDuration(audioPath);
  const totalDuration = audioDuration + 0.6;

  const filterParts = [
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,
    `drawtext=fontfile='${FONT_PATH}':text='MI ZODIACO HOY':fontsize=40:fontcolor=#E5C07B:x=(w-text_w)/2:y=240:shadowcolor=black@0.9:shadowx=2:shadowy=2`,

    `drawbox=x=70:y=490:w=940:h=700:color=black@0.88:t=fill`,
    `drawbox=x=70:y=490:w=940:h=700:color=#E5C07B@0.8:t=3`,

    `drawtext=fontfile='${FONT_PATH}':text='DECRETA TU ABUNDANCIA':fontsize=48:fontcolor=#F5D061:x=(w-text_w)/2:y=560:shadowcolor=black@0.9:shadowx=3:shadowy=3`,
    `drawtext=fontfile='${FONT_PATH}':text='Comenta "HECHO ESTÁ"':fontsize=42:fontcolor=white:x=(w-text_w)/2:y=660:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='y escribe tu signo en los comentarios':fontsize=32:fontcolor=#00E5FF:x=(w-text_w)/2:y=735:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='Compártelo con alguien de este elemento':fontsize=30:fontcolor=white:x=(w-text_w)/2:y=820:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='Síguenos para tu guía de cada día':fontsize=32:fontcolor=#F5D061:x=(w-text_w)/2:y=900:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='@mizodiacohoy • 06\\:00 AM CST':fontsize=28:fontcolor=#CCCCCC:x=(w-text_w)/2:y=975:shadowcolor=black@0.8:shadowx=2:shadowy=2`
  ];

  console.log(`[FFmpeg] Renderizando Outro ${elementName} (${totalDuration.toFixed(1)}s)...`);
  const args = [
    '-y',
    '-loop', '1',
    '-t', totalDuration.toFixed(3),
    '-i', bgImage,
    '-i', audioPath,
    '-filter_complex', `[0:v]${filterParts.join(',')}[v]`,
    '-map', '[v]',
    '-map', '1:a',
    '-r', '30',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '19',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-ar', '44100',
    '-ac', '2',
    '-b:a', '192k',
    '-shortest',
    clipVideoPath
  ];

  const proc = spawnSync(ffmpegExecutable, args, { encoding: 'utf8' });
  if (proc.status !== 0) throw new Error(`Error FFmpeg outro ${elementName}: ${proc.stderr}`);
  return { clipVideoPath, totalDuration };
}

/**
 * Renderiza 1 Reel de un Elemento (3 signos, duración ~24-28 segundos, con faststart)
 */
async function renderElementReel(elementName, emoji, signsData, dateTitle, finalOutputPath) {
  const tempDir = path.join(__dirname, `temp_element_${elementName.toLowerCase()}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const signNames = signsData.map(s => s.sign);
  console.log(`\n======================================================`);
  console.log(`🎬 RENDERIZANDO REEL DE ELEMENTO: ${elementName.toUpperCase()} (${signNames.join(', ')})`);
  console.log(`======================================================\n`);

  const clipsList = [];

  // 1. Intro del elemento
  const intro = await renderElementIntroScene(elementName, emoji, signNames, dateTitle, tempDir);
  clipsList.push(intro.clipVideoPath);

  // 2. Las 3 escenas de los signos
  for (let i = 0; i < signsData.length; i++) {
    const res = await renderSignScene(signsData[i], dateTitle, tempDir, i + 1);
    clipsList.push(res.clipVideoPath);
  }

  // 3. Outro del elemento
  const outro = await renderElementOutroScene(elementName, tempDir);
  clipsList.push(outro.clipVideoPath);

  // 4. Concatenación
  const concatTxt = path.join(tempDir, 'concat_list.txt');
  fs.writeFileSync(concatTxt, clipsList.map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n'), 'utf8');

  const rawJoined = path.join(tempDir, 'raw_joined.mp4');
  const catProc = spawnSync(ffmpegExecutable, [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatTxt,
    '-c', 'copy',
    rawJoined
  ], { encoding: 'utf8' });
  if (catProc.status !== 0) throw new Error(`Error concatenando: ${catProc.stderr}`);

  // 5. Mezcla de música cósmica + faststart
  const bgMusicPath = path.join(__dirname, 'assets', 'ambient_mystic_cosmos.mp3');
  const dur = getAudioDuration(rawJoined);
  console.log(`[FFmpeg] Duración total del Reel ${elementName}: ${dur.toFixed(1)}s (Perfecto para IG/TikTok < 30s)`);

  const mixArgs = [
    '-y',
    '-i', rawJoined,
    '-stream_loop', '-1',
    '-i', bgMusicPath,
    '-filter_complex', `[0:a]volume=2.0[voice];[1:a]volume=1.4[music];[voice][music]amix=inputs=2:duration=first:dropout_transition=0[aout]`,
    '-map', '0:v',
    '-map', '[aout]',
    '-c:v', 'copy',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-shortest',
    finalOutputPath
  ];

  const mixProc = spawnSync(ffmpegExecutable, mixArgs, { encoding: 'utf8' });
  if (mixProc.status !== 0) throw new Error(`Error mezclando audio: ${mixProc.stderr}`);

  console.log(`✅ Reel ${elementName} exportado con éxito (+faststart): ${finalOutputPath}`);
  return { finalOutputPath, duration: dur };
}

/**
 * Renderiza los 4 Reels de los 4 Elementos
 */
async function renderAll4Elements(pkgPath, options = {}) {
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const dateTitle = pkg.astralContent.dateTitle;
  const signs = pkg.astralContent.signs;
  const skipExisting = options.skipExisting === true;

  const elementsConfig = [
    { name: 'Fuego', emoji: '🔥', signs: ['Aries', 'Leo', 'Sagitario'] },
    { name: 'Tierra', emoji: '🌿', signs: ['Tauro', 'Virgo', 'Capricornio'] },
    { name: 'Aire', emoji: '💨', signs: ['Géminis', 'Libra', 'Acuario'] },
    { name: 'Agua', emoji: '🌊', signs: ['Cáncer', 'Escorpio', 'Piscis'] }
  ];

  const results = [];
  for (const el of elementsConfig) {
    const elSigns = signs.filter(s => el.signs.includes(s.sign));
    const outPath = path.join(__dirname, `reel_${el.name.toLowerCase()}.mp4`);
    if (skipExisting && fs.existsSync(outPath) && fs.statSync(outPath).size > 1000000) {
      console.log(`⏩ Reel ${el.name} ya existe (${(fs.statSync(outPath).size / 1024 / 1024).toFixed(1)} MB). Omitiendo render.`);
      const dur = getAudioDuration(outPath);
      results.push({ element: el.name, finalOutputPath: outPath, duration: dur });
    } else {
      const res = await renderElementReel(el.name, el.emoji, elSigns, dateTitle, outPath);
      results.push({ element: el.name, ...res });
    }
  }

  return results;
}

if (require.main === module) {
  const pkgPath = path.join(__dirname, 'daily_sample_package.json');
  // Renderizar de prueba el primer elemento: Fuego
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const fuegoSigns = pkg.astralContent.signs.filter(s => ['Aries', 'Leo', 'Sagitario'].includes(s.sign));
  const testOut = path.join(__dirname, 'reel_fuego.mp4');
  renderElementReel('Fuego', '🔥', fuegoSigns, pkg.astralContent.dateTitle, testOut).catch(console.error);
}

module.exports = {
  renderSignScene,
  renderElementReel,
  renderAll4Elements
};
