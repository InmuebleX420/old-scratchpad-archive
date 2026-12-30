/**
 * GENERADOR DE REELS PARA LOS 4 PILARES DE INMUEBLEX
 * Pilar 2: Construcción de Casas Personalizadas
 * Pilar 3: Video Blog Inmobiliario Educativo
 * Pilar 4: Autoridad de Marca y Confianza Patrimonial
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');
let ffmpeg = { path: 'ffmpeg' };
try {
  ffmpeg = require('@ffmpeg-installer/ffmpeg');
} catch (e) {}
const { uploadToPublicCDN } = require('./pipeline-utils');

function getFfmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  try {
    return ffmpeg.path;
  } catch (e) {
    return 'ffmpeg';
  }
}

function getFontPath() {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c.replace(/\\/g, '/').replace(/:/g, '\\:');
  }
  return 'Arial';
}

const FONT_PATH = getFontPath();

function getAudioDuration(filePath) {
  const probe = spawnSync(getFfmpegBin(), ['-i', filePath], { encoding: 'utf8' });
  const durMatch = probe.stderr.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  if (durMatch) {
    const hours = parseFloat(durMatch[1]);
    const mins = parseFloat(durMatch[2]);
    const secs = parseFloat(durMatch[3]);
    return hours * 3600 + mins * 60 + secs;
  }
  return 6.0;
}

function formatSpeechForTTS(text) {
  return (text || '')
    .replace(/inmueblex\.com\.mx/gi, 'inmuéblecs punto com punto eme equis')
    .replace(/InmuebleX/gi, 'Inmuéblecs')
    .replace(/diagonal construccion/gi, 'diagonal construcción')
    .replace(/442\s*376\s*4776/g, '442, 376, 4776');
}

function escapeDrawtext(text) {
  return (text || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '')
    .replace(/"/g, '');
}

async function generatePillarReel(pillarType, itemIndex = 0) {
  const catalogoPath = path.join(__dirname, 'catalogo_estrategia_4_pilares.json');
  const catalogo = JSON.parse(fs.readFileSync(catalogoPath, 'utf8').replace(/^\uFEFF/, ''));

  let item = null;
  let pilarLabel = '';
  if (pillarType === 'construccion') {
    const list = catalogo.construccion_personalizada;
    item = list[itemIndex % list.length];
    pilarLabel = 'CONSTRUCCIÓN';
  } else if (pillarType === 'videoblog') {
    const list = catalogo.video_blog;
    item = list[itemIndex % list.length];
    pilarLabel = 'VIDEO BLOG';
  } else if (pillarType === 'autoridad') {
    const list = catalogo.autoridad_marca;
    item = list[itemIndex % list.length];
    pilarLabel = 'CERTEZA INMUEBLEX';
  } else {
    throw new Error(`Tipo de pilar no válido: ${pillarType}`);
  }

  console.log(`\n======================================================`);
  console.log(`🎬 GENERANDO REEL DE PILAR: ${pilarLabel} - ${item.titulo}`);
  console.log(`======================================================`);

  const tempDir = path.join(__dirname, 'temp', `reel_pilar_${pillarType}_${Date.now()}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const pilaresDir = path.join(__dirname, 'assets', 'pilares');
  const topicAssets = [1, 2, 3]
    .map(n => path.join(pilaresDir, `${item.id}_${n}.jpg`))
    .filter(p => fs.existsSync(p) && fs.statSync(p).size > 20000);

  const fallbackPool = [
    path.join(__dirname, 'assets', 'slide1_fachada.jpg'),
    path.join(__dirname, 'assets', 'slide2_interior.jpg'),
    path.join(__dirname, 'assets', 'slide3_roofgarden.jpg')
  ];
  const defaultAssets = topicAssets.length > 0 ? topicAssets : fallbackPool;
  console.log(`🖼️ Visuales seleccionados (${topicAssets.length > 0 ? 'dedicados para ' + item.id : 'fallback'}): ${defaultAssets.map(p => path.basename(p)).join(', ')}`);

  const tts = new EdgeTTS({
    voice: 'es-MX-JorgeNeural',
    lang: 'es-MX',
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
  });

  const scenes = item.script_scenes;
  const generatedClips = [];

  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const isOutro = (i === scenes.length - 1);
    const audioPath = path.join(tempDir, `audio_${i + 1}.mp3`);
    const rawSpeech = isOutro && !/(?:s[ií]guenos|comparte)/i.test(s.speech || '')
      ? `${String(s.speech || '').trim()} Comenta tu duda abajo, comparte este video con alguien que esté planeando su patrimonio en Querétaro y síguenos en InmuebleX.`
      : s.speech;
    const ttsText = formatSpeechForTTS(rawSpeech);
    console.log(`[Escena ${i + 1}/${scenes.length}] TTS: "${ttsText}"`);
    for (let attempt = 1; attempt <= 4; attempt++) {
      try {
        await tts.ttsPromise(ttsText, audioPath);
        break;
      } catch (ttsErr) {
        if (attempt === 4) throw ttsErr;
        const waitMs = 1500 * attempt;
        console.warn(`⚠️ TTS intento ${attempt} falló (${ttsErr.message}). Reintentando en ${waitMs}ms...`);
        await new Promise(r => setTimeout(r, waitMs));
      }
    }

    const audioDur = getAudioDuration(audioPath);
    const duration = Math.max(audioDur + 0.5, 4.0);
    console.log(`[Escena ${i + 1}/${scenes.length}] Duración audio: ${audioDur.toFixed(2)}s -> clip: ${duration.toFixed(2)}s`);
    const clipVideoPath = path.join(tempDir, `clip_${i + 1}.mp4`);
    const imgPath = defaultAssets[i % defaultAssets.length];

    const panDir = (i % 2 === 0) ? 'left_to_right' : 'right_to_left';
    const panExpr = panDir === 'left_to_right'
      ? `(in_w-out_w)*(t/${duration.toFixed(3)})`
      : `(in_w-out_w)*(1-(t/${duration.toFixed(3)}))`;

    const cleanTag = escapeDrawtext((s.tag || pilarLabel).toUpperCase());
    const cleanTitle = escapeDrawtext(s.title || '');
    const cleanSub1 = escapeDrawtext(s.sub1 || '');
    const cleanSub2 = escapeDrawtext(s.sub2 || '');
    const headerWaText = escapeDrawtext('WhatsApp: 442 376 4776');
    const outroWaText = escapeDrawtext('WHATSAPP: 442 376 4776');

    const filterParts = [
      `scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=1080:1920:x='${panExpr}':y='(in_h-out_h)/2'`,
      
      // Top header inside safe zone (y = 270, h = 64)
      `drawbox=x=80:y=270:w=360:h=64:color=#D4AF37@0.95:t=fill`,
      `drawtext=fontfile='${FONT_PATH}':text='${cleanTag}':expansion=none:fontsize=24:fontcolor=black:x=80+(360-text_w)/2:y=270+(64-text_h)/2`,
      `drawbox=x=460:y=270:w=540:h=64:color=black@0.88:t=fill`,
      `drawbox=x=460:y=270:w=540:h=64:color=#25D366@0.9:t=2`,
      `drawtext=fontfile='${FONT_PATH}':text='${headerWaText}':expansion=none:fontsize=28:fontcolor=#25D366:x=460+(540-text_w)/2:y=270+(64-text_h)/2`
    ];

    if (!isOutro) {
      filterParts.push(
        `drawbox=x=80:y=1100:w=920:h=290:color=black@0.86:t=fill`,
        `drawbox=x=80:y=1100:w=12:h=290:color=#D4AF37:t=fill`,
        `drawbox=x=80:y=1100:w=920:h=290:color=white@0.2:t=1`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanTitle}':expansion=none:fontsize=42:fontcolor=white:x=115:y=1135:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanSub1}':expansion=none:fontsize=29:fontcolor=#E8E8E8:x=115:y=1205:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanSub2}':expansion=none:fontsize=25:fontcolor=#D4AF37:x=115:y=1270:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${FONT_PATH}':text='${escapeDrawtext("Contacto WhatsApp: 442 376 4776")}':expansion=none:fontsize=24:fontcolor=#25D366:x=115:y=1330`
      );
    } else {
      filterParts.push(
        `drawbox=x=0:y=650:w=1080:h=800:color=black@0.75:t=fill`,
        `drawbox=x=80:y=720:w=920:h=640:color=black@0.92:t=fill`,
        `drawbox=x=80:y=720:w=920:h=640:color=#D4AF37@0.9:t=3`,
        `drawtext=fontfile='${FONT_PATH}':text='INMUEBLEX QUERÉTARO':expansion=none:fontsize=30:fontcolor=#D4AF37:x=(w-text_w)/2:y=765`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanTitle}':expansion=none:fontsize=42:fontcolor=white:x=(w-text_w)/2:y=830:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        `drawbox=x=120:y=915:w=840:h=96:color=#25D366@0.22:t=fill`,
        `drawbox=x=120:y=915:w=840:h=96:color=#25D366@0.95:t=2`,
        `drawtext=fontfile='${FONT_PATH}':text='${outroWaText}':expansion=none:fontsize=42:fontcolor=#25D366:x=(w-text_w)/2:y=942`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanSub2.toUpperCase()}':expansion=none:fontsize=34:fontcolor=white:x=(w-text_w)/2:y=1055`,
        `drawtext=fontfile='${FONT_PATH}':text='${cleanSub1}':expansion=none:fontsize=28:fontcolor=#CCCCCC:x=(w-text_w)/2:y=1140`,
        `drawtext=fontfile='${FONT_PATH}':text='Certeza Jurídica y Técnica InmuebleX':expansion=none:fontsize=26:fontcolor=#D4AF37:x=(w-text_w)/2:y=1205`,
        `drawtext=fontfile='${FONT_PATH}':text='Comenta, comparte y síguenos en InmuebleX':expansion=none:fontsize=24:fontcolor=#CCCCCC:x=(w-text_w)/2:y=1270`
      );
    }

    const args = [
      '-y',
      '-loop', '1',
      '-t', duration.toFixed(3),
      '-i', imgPath,
      '-i', audioPath,
      '-filter_complex', `[0:v]${filterParts.join(',')}[v]`,
      '-map', '[v]',
      '-map', '1:a',
      '-c:v', 'libx264',
      '-preset', 'fast',
      '-crf', '19',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      clipVideoPath
    ];

    const rRes = spawnSync(getFfmpegBin(), args, { encoding: 'utf8' });
    if (rRes.status !== 0) {
      console.error(`Error renderizando clip ${i + 1}:`, rRes.stderr);
      throw new Error(`Fallo en render de escena ${i + 1}`);
    }

    generatedClips.push(clipVideoPath);
  }

  // Concatenar
  const concatList = path.join(tempDir, 'concat.txt');
  fs.writeFileSync(concatList, generatedClips.map(f => `file '${f.replace(/\\/g, '/')}'`).join('\n'));
  const rawMerged = path.join(tempDir, 'raw_merged.mp4');

  const cRes = spawnSync(getFfmpegBin(), [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatList,
    '-c', 'copy',
    rawMerged
  ], { encoding: 'utf8' });

  if (cRes.status !== 0) {
    throw new Error('Fallo al unir clips.');
  }

  // Mezclar música de fondo
  const bgMusic = path.join(__dirname, 'assets', 'bg_music.mp3');
  const finalVideo = path.join(tempDir, `final_${pillarType}_${Date.now()}.mp4`);

  if (fs.existsSync(bgMusic)) {
    const mixArgs = [
      '-y',
      '-i', rawMerged,
      '-stream_loop', '-1',
      '-i', bgMusic,
      '-filter_complex', '[1:a]volume=0.14[bgm];[0:a][bgm]amix=inputs=2:duration=first:dropout_transition=2[aout]',
      '-map', '0:v',
      '-map', '[aout]',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      finalVideo
    ];
    const mRes = spawnSync(getFfmpegBin(), mixArgs, { encoding: 'utf8' });
    if (mRes.status !== 0) {
      fs.copyFileSync(rawMerged, finalVideo);
    }
  } else {
    fs.copyFileSync(rawMerged, finalVideo);
  }

  console.log(`✅ Video final generado: ${finalVideo}`);

  // Subir a CDN permanente (video + imagen limpia para Google Business Profile)
  const publicUrl = await uploadToPublicCDN(finalVideo);
  const coverUrl = await uploadToPublicCDN(defaultAssets[0]);
  console.log(`🌐 URL pública permanente: ${publicUrl}`);
  console.log(`🖼️ URL imagen limpia GBP: ${coverUrl}`);

  return {
    pillarType,
    item,
    finalVideo,
    publicUrl,
    coverUrl,
    coverImage: defaultAssets[0],
    copy: item.copy,
    title: item.titulo
  };
}

module.exports = { generatePillarReel };
