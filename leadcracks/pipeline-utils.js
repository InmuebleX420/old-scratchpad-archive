const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');

function getFfmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const p1 = 'z:\\usb1_1\\Descargas\\New folder\\asistente de redes sociales\\node_modules\\@ffmpeg-installer\\win32-x64\\ffmpeg.exe';
  if (fs.existsSync(p1)) return p1;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  try { return require('@ffmpeg-installer/ffmpeg').path; } catch(e) { return 'ffmpeg'; }
}
const ffmpeg = getFfmpegBin();
const { generateUniqueTechTrack } = require('./generate-tech-music');
let syncDirectImages = () => {};
try { ({ syncDirectImages } = require('./sync-crm-assets')); } catch (e) {}

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

// Voces rotativas para que cada video suene fresco y variado
const VOICE_POOL = [
  { voice: 'es-MX-DaliaNeural', lang: 'es-MX', rate: '+8%', label: 'Dalia (Ejecutiva MX)' },
  { voice: 'es-PE-AlexNeural', lang: 'es-PE', rate: '+10%', label: 'Alex (Consultivo LatAm)' },
  { voice: 'es-MX-JorgeNeural', lang: 'es-MX', rate: '+10%', label: 'Jorge (Dinámico MX)' }
];

// Paletas cromáticas rotativas por Subtab para que el Grid de Instagram (@lead.cracks) luzca súper variado
const VISUAL_THEMES = [
  { name: 'CRIMSON_PENTAGON', primary: '0xFF2A4B', secondary: '0xF97316', topBg: '0x28050B', bottomBg: '0x180307', pillBg: '0x4A0915', textCol: 'white', ctaTextCol: 'white' },
  { name: 'PURPLE_PANDORA', primary: '0xC084FC', secondary: '0x00F7FF', topBg: '0x1B0736', bottomBg: '0x100422', pillBg: '0x321061', textCol: 'white', ctaTextCol: '0x090214' },
  { name: 'EMERALD_UNILEVEL', primary: '0x10B981', secondary: '0xFBBF24', topBg: '0x032217', bottomBg: '0x02160F', pillBg: '0x063E2A', textCol: 'white', ctaTextCol: '0x02140D' },
  { name: 'AMBER_ISPY', primary: '0xFBBF24', secondary: '0x38BDF8', topBg: '0x271703', bottomBg: '0x190E02', pillBg: '0x452806', textCol: 'white', ctaTextCol: '0x140A01' },
  { name: 'INDIGO_ORGCHART', primary: '0x818CF8', secondary: '0x10B981', topBg: '0x0E1338', bottomBg: '0x080B24', pillBg: '0x1D266B', textCol: 'white', ctaTextCol: '0x050718' },
  { name: 'CYBER_ANALYTICS', primary: '0x00F7FF', secondary: '0xA855F7', topBg: '0x051529', bottomBg: '0x030C18', pillBg: '0x0B294D', textCol: 'white', ctaTextCol: '0x030812' }
];

function getThemeForItem(item) {
  const idx = (item.index || 1) % VISUAL_THEMES.length;
  return VISUAL_THEMES[idx];
}

function getVoiceForSlot(slotIndex) {
  return VOICE_POOL[(slotIndex - 1) % VOICE_POOL.length];
}

function getBoldFontPath() {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/calibrib.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c.replace(/:/g, '\\:');
    }
  }
  return path.join(__dirname, '..', 'assets', 'font.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
}

function escapeDrawtext(text) {
  if (!text) return '';
  const clean = text
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return clean
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '')
    .replace(/%/g, '%')
    .replace(/,/g, '\\,')
    .replace(/;/g, '\\;');
}

function wrapTextLines(text, maxCharsPerLine = 34, maxLines = 3) {
  const clean = (text || '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, '')
    .replace(/"/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const words = clean.split(' ');
  const lines = [];
  let current = '';

  for (const w of words) {
    if ((current + ' ' + w).trim().length <= maxCharsPerLine) {
      current = (current + ' ' + w).trim();
    } else {
      if (current) lines.push(current);
      current = w;
    }
  }
  if (current) lines.push(current);
  return lines.slice(0, maxLines);
}

function ensureCrmAsset(assetName, item = null) {
  const assetsDir = path.join(__dirname, 'crm_assets');
  // Si es un post de MEME_HUMOR y existe su meme visual dedicado (meme_slot_X.png), usarlo siempre como principal
  if (item && item.pilar === 'MEME_HUMOR') {
    const memeSpecific = path.join(assetsDir, `meme_slot_${item.index}.png`);
    if (fs.existsSync(memeSpecific)) return memeSpecific;
  }
  const fullPath = path.join(assetsDir, assetName || 'ui_dashboard_pipeline.png');
  if (!fs.existsSync(fullPath)) {
    syncDirectImages();
  }
  if (fs.existsSync(fullPath)) return fullPath;
  return path.join(assetsDir, 'ui_dashboard_pipeline.png');
}

function getAudioDuration(filePath) {
  try {
    const output = execSync(`"${getFfmpegBin()}" -i "${filePath}" 2>&1`, { encoding: 'utf8' });
    const match = output.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (match) return parseFloat(match[1]) * 3600 + parseFloat(match[2]) * 60 + parseFloat(match[3]);
  } catch (err) {
    const output = (err.stdout || '') + (err.stderr || '');
    const match = output.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
    if (match) return parseFloat(match[1]) * 3600 + parseFloat(match[2]) * 60 + parseFloat(match[3]);
  }
  return 8.0;
}

/**
 * Renderiza un post estático 4:5 (1080x1350).
 * - Si es MEME_HUMOR: Renderiza con diseño de MEME VIRAL (Fondo Amarillo/Blanco Pop-Art, escena cómica dividida y punchline).
 * - Si es VALOR o VENTA: Usa uno de los 6 temas cromáticos diferenciados por Subtab (Rojo Pentágono, Púrpura Pandora, Esmeralda Franquicias, etc.).
 */
function renderCrmImagePost(item, outputImagePath) {
  const fontPath = getBoldFontPath();
  const mainAssetPath = ensureCrmAsset(item.crmAsset, item);

  if (item.pilar === 'MEME_HUMOR') {
    // Diseño 100% Meme Viral (Fondo Amarillo Cómico #FEF08A + Cabezal Blanco con letras negras de impacto)
    const badgeText = escapeDrawtext(item.topBadge || 'MEME COMERCIAL B2B');
    const headLines = wrapTextLines(item.headline, 31, 3);
    const subLines = wrapTextLines(item.subheadline, 50, 2);

    const drawTextFilters = [
      `drawbox=x=0:y=0:w=1080:h=260:color=0xFFFFFF@1.0:t=fill`,
      `drawbox=x=0:y=0:w=1080:h=16:color=0xEF4444@1.0:t=fill`,
      `drawbox=x=0:y=252:w=1080:h=8:color=0x0F172A@1.0:t=fill`,
      `drawbox=x=240:y=24:w=600:h=44:color=0xEF4444@1.0:t=fill`,
      `drawtext=fontfile='${fontPath}':text='${badgeText}':fontcolor=white:fontsize=24:x=(w-text_w)/2:y=35`
    ];

    headLines.forEach((line, idx) => {
      const escaped = escapeDrawtext(line);
      const yPos = 84 + idx * 52;
      drawTextFilters.push(
        `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=0x0F172A:fontsize=41:x=(w-text_w)/2:y=${yPos}`
      );
    });

    drawTextFilters.push(
      `drawbox=x=0:y=1110:w=1080:h=240:color=0x0F172A@1.0:t=fill`,
      `drawbox=x=0:y=1110:w=1080:h=10:color=0xFACC15@1.0:t=fill`
    );

    subLines.forEach((line, idx) => {
      const escaped = escapeDrawtext(line);
      const yPos = 1134 + idx * 36;
      drawTextFilters.push(
        `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=0xFEF08A:fontsize=27:x=(w-text_w)/2:y=${yPos}`
      );
    });

    drawTextFilters.push(
      `drawbox=x=180:y=1225:w=720:h=92:color=0xFACC15@1.0:t=fill`,
      `drawtext=fontfile='${fontPath}':text='DESCUBRELO EN LEADCRACKS.COM':fontcolor=0x0F172A:fontsize=36:x=(w-text_w)/2:y=1254`
    );

    const filterComplex = [
      `color=c=0xFEF08A:s=1080x1350[bg]`,
      `[0:v]scale=1048:810:force_original_aspect_ratio=increase,crop=1048:810,pad=1060:822:6:6:color=0x0F172A[fgcard]`,
      `[bg][fgcard]overlay=(W-w)/2:274,${drawTextFilters.join(',')}[vout]`
    ].join(';');

    const cmd = `"${getFfmpegBin()}" -y -i "${mainAssetPath}" -filter_complex "${filterComplex}" -map "[vout]" -frames:v 1 -q:v 2 "${outputImagePath}"`;
    execSync(cmd, { stdio: 'ignore' });
    return outputImagePath;
  }

  // Diseño Diferenciado por Subtab (6 Temas Cromáticos Distintos)
  const theme = getThemeForItem(item);
  const badgeText = escapeDrawtext(item.topBadge || 'LEADCRACKS CRM');
  const headLines = wrapTextLines(item.headline, 32, 3);
  const subLines = wrapTextLines(item.subheadline, 52, 2);

  const drawTextFilters = [
    `drawbox=x=0:y=0:w=1080:h=290:color=${theme.topBg}@0.97:t=fill`,
    `drawbox=x=0:y=0:w=1080:h=14:color=${theme.primary}@1.0:t=fill`,
    `drawbox=x=70:y=30:w=940:h=48:color=${theme.pillBg}@0.98:t=fill`,
    `drawtext=fontfile='${fontPath}':text='${badgeText}':fontcolor=${theme.primary}:fontsize=24:x=(w-text_w)/2:y=43`
  ];

  headLines.forEach((line, idx) => {
    const escaped = escapeDrawtext(line);
    const yPos = 98 + idx * 54;
    drawTextFilters.push(
      `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=white:fontsize=41:shadowcolor=black@0.85:shadowx=2:shadowy=2:x=(w-text_w)/2:y=${yPos}`
    );
  });

  drawTextFilters.push(
    `drawbox=x=0:y=1085:w=1080:h=265:color=${theme.bottomBg}@0.97:t=fill`,
    `drawbox=x=0:y=1085:w=1080:h=8:color=${theme.secondary}@1.0:t=fill`
  );

  subLines.forEach((line, idx) => {
    const escaped = escapeDrawtext(line);
    const yPos = 1110 + idx * 38;
    drawTextFilters.push(
      `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=0xF1F5F9:fontsize=27:x=(w-text_w)/2:y=${yPos}`
    );
  });

  drawTextFilters.push(
    `drawbox=x=170:y=1215:w=740:h=96:color=${theme.primary}@1.0:t=fill`,
    `drawtext=fontfile='${fontPath}':text='EXPLORA MAS EN LEADCRACKS.COM':fontcolor=${theme.ctaTextCol}:fontsize=35:x=(w-text_w)/2:y=1246`
  );

  const filterComplex = [
    `[0:v]split=2[bg][fg]`,
    `[bg]scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350,boxblur=28:6,eq=brightness=-0.25:saturation=1.2[bgblur]`,
    `[fg]scale=1052:768:force_original_aspect_ratio=increase,crop=1052:768,pad=1064:780:6:6:color=${theme.primary}[fgcard]`,
    `[bgblur][fgcard]overlay=(W-w)/2:298,${drawTextFilters.join(',')}[vout]`
  ].join(';');

  const cmd = `"${getFfmpegBin()}" -y -i "${mainAssetPath}" -filter_complex "${filterComplex}" -map "[vout]" -frames:v 1 -q:v 2 "${outputImagePath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputImagePath;
}

/**
 * ESTILO 1: Reel Dinámico de Meme / Hook Comercial (9:16, 12 seg)
 * - Escena 1 (0s a 6s): Muestra el MEME VISUAL CÓMICO COMPLETO (Expectativa vs Realidad con personajes y globos de diálogo) sobre fondo Amarillo/Rojo Pop-Art.
 * - Escena 2 (6s a 12s): Hace zoom al Panel Derecho con la Subtab Real de LeadCracks CRM que lo resuelve.
 */
function renderDynamicMemeReel(item, outputVideoPath, durationSec = 12) {
  const fontPath = getBoldFontPath();
  const memeAssetPath = ensureCrmAsset(item.crmAsset, item);
  const subtabAssetPath = ensureCrmAsset((item.secondaryAssets && item.secondaryAssets[0]) || item.crmAsset, null);
  const musicPath = path.join(__dirname, 'assets', `tech_music_slot_${item.index}.mp3`);
  generateUniqueTechTrack(item.index, musicPath, durationSec);

  const badgeText = escapeDrawtext(item.topBadge || 'MEME COMERCIAL B2B');
  const headLines = wrapTextLines(item.headline, 28, 4);
  const subLines = wrapTextLines(item.subheadline, 44, 3);

  const overlayTexts = [
    `drawbox=x=24:y=70:w=1032:h=380:color=0xFFFFFF@1.0:t=fill`,
    `drawbox=x=24:y=70:w=1032:h=68:color=0xEF4444@1.0:t=fill`,
    `drawtext=fontfile='${fontPath}':text='${badgeText}':fontcolor=white:fontsize=30:x=(w-text_w)/2:y=90`
  ];

  headLines.forEach((line, idx) => {
    const escaped = escapeDrawtext(line);
    const yPos = 162 + idx * 64;
    overlayTexts.push(
      `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=0x0F172A:fontsize=43:x=(w-text_w)/2:y=${yPos}`
    );
  });

  overlayTexts.push(
    `drawbox=x=24:y=1470:w=1032:h=320:color=0x0F172A@0.98:t=fill`,
    `drawbox=x=24:y=1470:w=1032:h=12:color=0xFACC15@1.0:t=fill`
  );

  subLines.forEach((line, idx) => {
    const escaped = escapeDrawtext(line);
    const yPos = 1502 + idx * 42;
    overlayTexts.push(
      `drawtext=fontfile='${fontPath}':text='${escaped}':fontcolor=0xFEF08A:fontsize=30:x=(w-text_w)/2:y=${yPos}`
    );
  });

  overlayTexts.push(
    `drawbox=x=140:y=1650:w=800:h=104:color=0xFACC15@1.0:t=fill`,
    `drawtext=fontfile='${fontPath}':text='PRUEBALO EN LEADCRACKS.COM':fontcolor=0x0F172A:fontsize=40:x=(w-text_w)/2:y=1684`
  );

  const fadeOutStart = (durationSec - 1.8).toFixed(1);
  const filterComplex = [
    `color=c=0xFEF08A:s=1080x1920:d=${durationSec}[bg]`,
    `[0:v]scale=1032:960:force_original_aspect_ratio=increase,crop=1032:960,pad=1044:972:6:6:color=0x0F172A[meme_card]`,
    `[1:v]scale=1032:960:force_original_aspect_ratio=increase,crop=1032:960,pad=1044:972:6:6:color=0xEF4444[subtab_card]`,
    `[bg][meme_card]overlay=(W-w)/2:472[tmp1]`,
    `[tmp1][subtab_card]overlay=x='if(gte(t,6.5),(W-w)/2,NAN)':y=472,${overlayTexts.join(',')}[vout]`,
    `[2:a]afade=t=in:st=0:d=0.8,afade=t=out:st=${fadeOutStart}:d=1.8,volume=0.85[aout]`
  ].join(';');

  const cmd = `"${getFfmpegBin()}" -y -loop 1 -t ${durationSec} -i "${memeAssetPath}" -loop 1 -t ${durationSec} -i "${subtabAssetPath}" -i "${musicPath}" -filter_complex "${filterComplex}" -map "[vout]" -map "[aout]" -r 30 -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest "${outputVideoPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputVideoPath;
}

/**
 * ESTILO 2 y 3: Reel Comercial / Educativo Hablado (9:16) con Voces Rotativas (Dalia / Jorge / Alex)
 * y Temas Cromáticos Distintos por cada Slot (Rojo Pentágono, Púrpura Pandora, Esmeralda Unilevel, Ámbar iSpy, Índigo Organigrama, Cyan Analytics)
 */
async function synthesizeSpeechWithFallback(text, audioPath, startVoiceIdx = 0) {
  const cleanText = String(text || '').trim();
  for (let attempt = 0; attempt < VOICE_POOL.length; attempt++) {
    const voiceCfg = VOICE_POOL[(startVoiceIdx + attempt) % VOICE_POOL.length];
    try {
      const tts = new EdgeTTS({
        voice: voiceCfg.voice,
        lang: voiceCfg.lang,
        outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
        rate: voiceCfg.rate
      });
      await tts.ttsPromise(cleanText, audioPath);
      if (fs.existsSync(audioPath) && fs.statSync(audioPath).size > 1000) {
        return voiceCfg;
      }
    } catch (err) {
      console.warn(`⚠️ TTS fallo con ${voiceCfg.label}: ${err.message}`);
    }
  }
  console.warn('⚠️ Todas las voces EdgeTTS fallaron; usando pista silenciosa de respaldo (5s).');
  execSync(`"${getFfmpegBin()}" -y -f lavfi -i anullsrc=r=24000:cl=mono -t 5 -c:a libmp3lame -q:a 5 "${audioPath}"`, { stdio: 'ignore' });
  return { label: 'Silencio (respaldo)' };
}

async function renderVoiceoverCrmReel(item, outputVideoPath) {
  const fontPath = getBoldFontPath();
  const tempDir = path.join(__dirname, 'temp', `slot_${item.index}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const startVoiceIdx = Math.max(0, (Number(item.index) || 1) - 1);
  const voiceInfo = VOICE_POOL[startVoiceIdx % VOICE_POOL.length];
  console.log(`🎙️ Renderizando Reel V2 Safe-Zone con voz inicial ${voiceInfo.label} para Slot #${item.index}`);

  const theme = getThemeForItem(item);
  const primaryColor = theme.primary;
  const secondaryColor = theme.secondary;
  const topBoxBg = theme.topBg;
  const bottomBoxBg = theme.bottomBg;
  const ctaBannerText = escapeDrawtext(
    item.ctaBanner || (item.ctaKeyword ? `COMENTA "${item.ctaKeyword}" • LEADCRACKS.COM` : 'COMENTA "DEMO" • LEADCRACKS.COM')
  );

  const sections = (item.speechSections && item.speechSections.length > 0)
    ? item.speechSections
    : [
        {
          speech: item.headline || item.titulo,
          bannerTop: item.topBadge || 'LEADCRACKS CRM',
          bannerMain: item.headline || item.titulo,
          bannerSub: item.subheadline || 'LEADCRACKS.COM',
          asset: item.crmAsset
        }
      ];

  const sectionVideos = [];
  let totalDur = 0;

  for (let i = 0; i < sections.length; i++) {
    const sec = sections[i];
    const audioPath = path.join(tempDir, `sec_${i + 1}.mp3`);
    await synthesizeSpeechWithFallback(sec.speech || item.headline, audioPath, startVoiceIdx);

    const audioDur = Math.max(2.5, getAudioDuration(audioPath));
    const clipDurNum = audioDur + 0.35;
    const clipDur = clipDurNum.toFixed(2);
    const totalFrames = Math.max(60, Math.ceil(clipDurNum * 30));
    totalDur += clipDurNum;

    const assetPath = ensureCrmAsset(sec.asset || item.crmAsset, i === 0 ? item : null);
    const clipPath = path.join(tempDir, `sec_clip_${i + 1}.mp4`);

    const tTop = escapeDrawtext(sec.bannerTop || item.topBadge || 'LEADCRACKS CRM');
    const mainLines = wrapTextLines(sec.bannerMain || item.headline || item.titulo, 27, 2);
    const subLines = wrapTextLines(sec.bannerSub || item.subheadline || 'LEADCRACKS.COM', 42, 2);

    // 3 layouts seguros e independientes de la resolución del asset (nunca cropean fijo a 1340px)
    // Input único (sin -loop 1) + zoompan/loop exactos para render ultra rápido en Ubuntu/FFmpeg
    const layoutMode = (Number(item.index || 0) + i) % 3;
    let centerCardFilter = '';
    if (layoutMode === 0) {
      centerCardFilter = `scale=1020:880:force_original_aspect_ratio=decrease,pad=1020:880:(ow-iw)/2:(oh-ih)/2:color=${bottomBoxBg}@0.95,zoompan=z='min(zoom+0.0005,1.06)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1020x880:fps=30,pad=1032:892:6:6:color=${primaryColor}`;
    } else if (layoutMode === 1) {
      centerCardFilter = `scale=1000:860:force_original_aspect_ratio=decrease,pad=1020:880:(ow-iw)/2:(oh-ih)/2:color=0x0F172A@0.96,pad=1032:892:6:6:color=${secondaryColor},loop=loop=${totalFrames}:size=1:start=0,setpts=N/(30*TB)`;
    } else {
      centerCardFilter = `scale=1020:880:force_original_aspect_ratio=decrease,pad=1020:880:(ow-iw)/2:(oh-ih)/2:color=${topBoxBg}@0.96,zoompan=z='1.05-0.0004*on':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1020x880:fps=30,pad=1032:892:6:6:color=${primaryColor}`;
    }

    const overlayTexts = [
      // Zona Superior (Hook): y=115, h=240
      `drawbox=x=30:y=115:w=1020:h=240:color=${topBoxBg}@0.96:t=fill`,
      `drawbox=x=30:y=115:w=1020:h=10:color=${primaryColor}@1.0:t=fill`,
      `drawbox=x=180:y=137:w=720:h=42:color=${primaryColor}@0.18:t=fill`,
      `drawtext=fontfile='${fontPath}':expansion=none:text='${tTop}':fontcolor=${primaryColor}:fontsize=25:x=(w-text_w)/2:y=147`
    ];

    mainLines.forEach((line, idx) => {
      const yPos = mainLines.length === 1 ? 236 : 206 + idx * 58;
      overlayTexts.push(
        `drawtext=fontfile='${fontPath}':expansion=none:text='${escapeDrawtext(line)}':fontcolor=white:fontsize=43:shadowcolor=black@0.85:shadowx=2:shadowy=2:x=(w-text_w)/2:y=${yPos}`
      );
    });

    // Zona Inferior (Takeaway + Keyword CTA Safe-Zone): y=1330, h=255
    overlayTexts.push(
      `drawbox=x=30:y=1330:w=1020:h=255:color=${bottomBoxBg}@0.97:t=fill`,
      `drawbox=x=30:y=1330:w=1020:h=10:color=${secondaryColor}@1.0:t=fill`
    );

    subLines.forEach((line, idx) => {
      const yPos = subLines.length === 1 ? 1378 : 1358 + idx * 38;
      overlayTexts.push(
        `drawtext=fontfile='${fontPath}':expansion=none:text='${escapeDrawtext(line)}':fontcolor=0xF8FAFC:fontsize=30:x=(w-text_w)/2:y=${yPos}`
      );
    });

    overlayTexts.push(
      `drawbox=x=90:y=1462:w=900:h=96:color=${primaryColor}@1.0:t=fill`,
      `drawtext=fontfile='${fontPath}':expansion=none:text='${ctaBannerText}':fontcolor=${theme.ctaTextCol}:fontsize=33:x=(w-text_w)/2:y=1494`
    );

    const filterComplex = [
      `[0:v]split=2[bg][fg]`,
      `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=30:6,eq=brightness=-0.32:saturation=1.15,loop=loop=${totalFrames}:size=1:start=0,setpts=N/(30*TB)[bgblur]`,
      `[fg]${centerCardFilter}[card]`,
      `[bgblur][card]overlay=(W-w)/2:385:shortest=1,${overlayTexts.join(',')},setsar=1,format=yuv420p[vout]`
    ].join(';');

    const cmd = `"${getFfmpegBin()}" -y -i "${assetPath}" -i "${audioPath}" -filter_complex "${filterComplex}" -map "[vout]" -map 1:a -t ${clipDur} -r 30 -c:v libx264 -preset fast -crf 21 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart "${clipPath}"`;
    execSync(cmd, { stdio: 'ignore' });
    sectionVideos.push(clipPath);
  }

  const concatListPath = path.join(tempDir, 'concat_list.txt');
  fs.writeFileSync(
    concatListPath,
    sectionVideos.map(p => `file '${p.replace(/\\/g, '/')}'`).join('\n'),
    'utf8'
  );

  const voiceOnlyVideo = path.join(tempDir, 'voice_only.mp4');
  execSync(`"${getFfmpegBin()}" -y -f concat -safe 0 -i "${concatListPath}" -c copy "${voiceOnlyVideo}"`, { stdio: 'ignore' });

  const musicPath = path.join(__dirname, 'assets', `tech_music_slot_${item.index}.mp3`);
  if (!fs.existsSync(path.dirname(musicPath))) fs.mkdirSync(path.dirname(musicPath), { recursive: true });
  generateUniqueTechTrack(item.index, musicPath, Math.ceil(totalDur + 2));

  const mixCmd = `"${getFfmpegBin()}" -y -i "${voiceOnlyVideo}" -i "${musicPath}" -filter_complex "[0:a]volume=1.0[va];[1:a]volume=0.14[ma];[va][ma]amix=inputs=2:duration=first:dropout_transition=2[aout]" -map 0:v -map "[aout]" -c:v copy -c:a aac -b:a 192k -movflags +faststart "${outputVideoPath}"`;
  execSync(mixCmd, { stdio: 'ignore' });

  // Limpiar archivos temporales de este slot
  try {
    fs.rmSync(tempDir, { recursive: true, force: true });
  } catch (e) {}

  return outputVideoPath;
}

/**
 * Sube imagen o video directamente a Google Cloud Firebase Storage (inmueblex-3e5e3.firebasestorage.app)
 * vía API REST HTTPS. Las URLs tienen Content-Length exacto y son 100% PERMANENTES (nunca caducan).
 */
async function uploadToPublicCDN(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const baseName = path.basename(filePath, ext);
  // Incluir sufijo v3 para invalidar cualquier caché previo y garantizar que se vea el nuevo diseño variado
  const fileName = `${baseName}_v4${ext}`;
  const fileData = fs.readFileSync(filePath);
  const mime = ext === '.mp4' ? 'video/mp4' : ext === '.png' ? 'image/png' : 'image/jpeg';

  const bucket = 'inmueblex-3e5e3.firebasestorage.app';
  const objectPath = `organizations/leadcracks/${fileName}`;
  const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`;

  console.log(`☁️ Subiendo ${fileName} a Google Cloud Firebase Storage Permanente...`);
  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': mime },
    body: fileData
  });

  if (res.ok) {
    const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
    console.log('✅ URL Permanente en Google Cloud Firebase Storage:', publicUrl);
    return publicUrl;
  }

  throw new Error(`Error subiendo a Firebase Storage (${res.status}): ${await res.text()}`);
}

function deployAllFirebaseCdn() {}

async function produceCatalogItemMedia(item, forceRebuild = false) {
  const imgDir = path.join(__dirname, 'images');
  const videoDir = path.join(__dirname, 'videos');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });

  const isVideo = item.formato === 'REEL_VOZ_CRM' || item.formato === 'REEL_MEME_DINAMICO';
  const outVid = path.join(videoDir, `leadcracks_slot_${item.index}_${item.formato.toLowerCase()}.mp4`);

  if (forceRebuild && fs.existsSync(outVid)) {
    fs.unlinkSync(outVid);
  }

  if (!fs.existsSync(outVid)) {
    if (item.formato === 'REEL_VOZ_CRM') {
      console.log(`🎬 Renderizando Reel Hablado con IA (${getVoiceForSlot(item.index).label}) [${getThemeForItem(item).name}] para slot #${item.index}...`);
      await renderVoiceoverCrmReel(item, outVid);
    } else {
      console.log(`🎬 Renderizando Reel Meme Viral Cómico 9:16 para slot #${item.index}...`);
      renderDynamicMemeReel(item, outVid, 12);
    }
  }

  if (!isVideo) {
    const outImg = path.join(imgDir, `leadcracks_slot_${item.index}_${item.formato.toLowerCase()}.jpg`);
    if (forceRebuild && fs.existsSync(outImg)) {
      fs.unlinkSync(outImg);
    }
    if (!fs.existsSync(outImg)) {
      console.log(`🎨 Renderizando post visual 4:5 (${item.formato}) para slot #${item.index}...`);
      renderCrmImagePost(item, outImg);
    }
    return { type: 'image', localPath: outImg, videoPathForYouTube: outVid };
  }

  return { type: 'video', localPath: outVid, videoPathForYouTube: outVid };
}

function sanitizeForInstagram(text) {
  if (!text) return '';
  return text
    .replace(/🌐\s*https?:\/\/[^\s)]+/gi, '🔗 Más información en el enlace de nuestro perfil')
    .replace(/https?:\/\/[^\s)]+/gi, 'el enlace en nuestro perfil')
    .replace(/(?:Visita hoy:|Conoce más en:|Descubre el modelo en:|Regístrate en:|Entra a:)\s*👉?\s*el enlace en nuestro perfil/gi, '🔗 Conoce más desde el enlace en nuestro perfil')
    .replace(/👉\s*el enlace en nuestro perfil/gi, '🔗 Enlace en nuestro perfil')
    .replace(/\bleadcracks\.com\b/gi, 'el enlace en nuestro perfil')
    .trim();
}

module.exports = {
  config,
  renderCrmImagePost,
  renderDynamicMemeReel,
  renderVoiceoverCrmReel,
  produceCatalogItemMedia,
  uploadToPublicCDN,
  deployAllFirebaseCdn,
  sanitizeForInstagram
};
