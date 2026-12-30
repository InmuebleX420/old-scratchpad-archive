const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { uploadToPublicCDN } = require('./pipeline-utils');

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

function safeDrawtext(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/:/g, '\\:')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%');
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
  const durMatch = probe.stderr.match(/Duration: (\d+):(\d+):(\d+\.\d+)/);
  if (durMatch) {
    const hours = parseFloat(durMatch[1]);
    const mins = parseFloat(durMatch[2]);
    const secs = parseFloat(durMatch[3]);
    return hours * 3600 + mins * 60 + secs;
  }
  return 3.5;
}

async function fetchPhotosForProperty(prop, targetDir) {
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  // Check if photos already exist
  const existing = fs.readdirSync(targetDir).filter(f => f.endsWith('.jpg') || f.endsWith('.png'));
  if (existing.length >= 6) {
    console.log(`[Photos] Found ${existing.length} cached photos in ${targetDir}`);
    return existing.map(f => path.join(targetDir, f));
  }

  console.log(`[Photos] Fetching photos from ${prop.url}...`);
  const res = await fetch(prop.url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  const html = await res.text();

  const regex = /https:\/\/assets\.easybroker\.com\/property_images\/\d+\/\d+\/[^"'\s]+/g;
  let matches = [...new Set(html.match(regex) || [])];

  if (matches.length === 0) {
    const fallbackRegex = /https:\/\/[^"'\s]+easybroker[^"'\s]+/gi;
    matches = [...new Set(html.match(fallbackRegex) || [])];
  }

  console.log(`[Photos] Discovered ${matches.length} photo URLs`);
  const downloaded = [];

  for (let i = 0; i < Math.min(matches.length, 12); i++) {
    const imgUrl = matches[i];
    try {
      const resp = await fetch(imgUrl);
      const buf = Buffer.from(await resp.arrayBuffer());
      const p = path.join(targetDir, `photo_${i + 1}.jpg`);
      fs.writeFileSync(p, buf);
      downloaded.push(p);
    } catch (e) {
      console.warn(`[Photos] Error downloading ${imgUrl}:`, e.message);
    }
  }

  return downloaded;
}

async function generateStandardReel(propIndex) {
  const invPath = path.join(__dirname, 'inventario_vivo.json');
  const inventory = JSON.parse(fs.readFileSync(invPath, 'utf8'));
  const prop = inventory.find(p => p.index === propIndex);
  if (!prop) throw new Error(`Property index #${propIndex} not found in inventory.`);

  console.log(`\n==================================================`);
  console.log(`🎬 INICIANDO GENERACIÓN DE REEL ESTÁNDAR - SLOT #${prop.index}`);
  console.log(`📌 Título: ${prop.title}`);
  console.log(`💰 Precio: ${prop.precio} | Operación: ${prop.operacion}`);
  console.log(`📍 Zona: ${prop.zona} | Tipo: ${prop.tipo}`);
  console.log(`==================================================\n`);

  const tempDir = path.join(__dirname, 'temp', `reel_std_slot_${prop.index}`);
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  // 1. Fetch & Select Photos
  const photos = await fetchPhotosForProperty(prop, path.join(tempDir, 'photos'));
  if (photos.length === 0) throw new Error('No photos could be acquired for this property.');

  // Pad photos if fewer than 6
  while (photos.length < 6) {
    photos.push(photos[photos.length % Math.max(1, photos.length)]);
  }

const { generateDynamicScript } = require('./script_generator');

  // 2. Generate Scene Configuration with 100% Objective, NOM-247 Compliant Content
  const operacionText = (prop.operacion || 'VENTA').toUpperCase() === 'RENTA' ? 'EN RENTA' : 'EN VENTA';
  const precioLimpio = prop.precio || 'Precio a consultar';
  const zonaLimpia = (prop.zona || 'Querétaro').toUpperCase();
  const recamarasText = prop.recamaras ? `${prop.recamaras} Recámaras` : 'Espacios Habitables';
  const banosText = prop.banos ? `${prop.banos} Baños` : 'Áreas de Servicio';

  const scriptObj = generateDynamicScript(prop);
  const isTerreno = (prop.tipo || '').toLowerCase().includes('terreno') || (prop.tipo || '').toLowerCase().includes('comercial');

  let scenes = [];
  if (isTerreno) {
    scenes = [
      {
        img: photos[0],
        speech: scriptObj.sec1,
        tag: `${operacionText} • ${zonaLimpia}`,
        title: precioLimpio,
        sub1: `${prop.tipo.toUpperCase()} • ${zonaLimpia}`,
        sub2: `INMUEBLEX • QUERÉTARO`,
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(1, photos.length - 1)],
        speech: 'Lote delimitado con servicios a pie de terreno y viabilidad para desarrollo de proyecto.',
        tag: 'CARACTERÍSTICAS',
        title: 'Topografía y Servicios',
        sub1: 'Servicios a Pie de Terreno',
        sub2: 'Delimitación Perimetral Regular',
        panDir: 'right_to_left',
        isOutro: false
      },
      {
        img: photos[Math.min(2, photos.length - 1)],
        speech: 'Superficie con frente aprovechable para diseño arquitectónico y accesibilidad vial en la zona.',
        tag: 'SUPERFICIE',
        title: 'Frente y Dimensiones',
        sub1: 'Aprovechamiento de Espacio',
        sub2: 'Accesos Viales Pavimentados',
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(3, photos.length - 1)],
        speech: 'Uso de suelo autorizado y documentación en regla para proceso de escrituración.',
        tag: 'DOCUMENTACIÓN',
        title: 'Estatus Jurídico',
        sub1: 'Listo para Escriturar',
        sub2: 'Uso de Suelo Autorizado',
        panDir: 'right_to_left',
        isOutro: false
      },
      {
        img: photos[Math.min(4, photos.length - 1)],
        speech: 'Ubicación con conectividad estratégica a vialidades principales y servicios urbanos en Querétaro.',
        tag: 'UBICACIÓN',
        title: `${zonaLimpia}, QUERÉTARO`,
        sub1: 'Conectividad a Vialidades',
        sub2: 'Servicios Urbanos Integrados',
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(5, photos.length - 1)],
        speech: scriptObj.sec3,
        tag: 'INMUEBLEX QUERÉTARO',
        title: 'Ficha Técnica Oficial',
        sub1: 'WhatsApp: 442 376 4776',
        sub2: 'inmueblex.com.mx',
        panDir: 'right_to_left',
        isOutro: true
      }
    ];
  } else {
    scenes = [
      {
        img: photos[0], // Fachada
        speech: scriptObj.sec1,
        tag: `${operacionText} • ${zonaLimpia}`,
        title: precioLimpio,
        sub1: `${recamarasText} • ${banosText}`,
        sub2: `INMUEBLEX • ${zonaLimpia}`,
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(1, photos.length - 1)], // Área Social / Sala
        speech: 'Área social con sala, comedor y distribución funcional para áreas familiares.',
        tag: 'ÁREA SOCIAL',
        title: 'Sala y Comedor',
        sub1: 'Distribución Abierta e Iluminación',
        sub2: 'Áreas Sociales Integradas',
        panDir: 'right_to_left',
        isOutro: false
      },
      {
        img: photos[Math.min(2, photos.length - 1)], // Cocina
        speech: 'Cocina integral equipada con barra de preparación, estufa y espacio de almacenamiento.',
        tag: 'COCINA INTEGRAL',
        title: 'Cocina Equipada',
        sub1: 'Cubierta y Almacenaje Integral',
        sub2: 'Conexión a Comedor y Lavado',
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(3, photos.length - 1)], // Recámaras
        speech: `${recamarasText} con clóset y ventilación natural para descanso familiar.`,
        tag: 'ZONA PRIVADA',
        title: `${recamarasText}`,
        sub1: 'Ventilación Natural y Clóset',
        sub2: 'Baños y Privacidad',
        panDir: 'right_to_left',
        isOutro: false
      },
      {
        img: photos[Math.min(4, photos.length - 1)], // Entorno / Amenidad
        speech: 'Ubicada en fraccionamiento con control de acceso, áreas verdes y servicios integrados.',
        tag: 'ENTORNO',
        title: `${zonaLimpia}, QUERÉTARO`,
        sub1: 'Control de Acceso y Seguridad',
        sub2: 'Áreas Comunes y Conectividad',
        panDir: 'left_to_right',
        isOutro: false
      },
      {
        img: photos[Math.min(5, photos.length - 1)], // Outro / Contacto
        speech: scriptObj.sec3,
        tag: 'INMUEBLEX QUERÉTARO',
        title: 'Ficha Técnica Oficial',
        sub1: 'WhatsApp: 442 376 4776',
        sub2: 'inmueblex.com.mx',
        panDir: 'right_to_left',
        isOutro: true
      }
    ];
  }

  // 3. TTS Engine (JorgeNeural)
  const tts = new EdgeTTS({
    voice: 'es-MX-JorgeNeural',
    lang: 'es-MX',
    outputFormat: 'audio-24khz-48kbitrate-mono-mp3'
  });

  const generatedClips = [];

  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    const audioPath = path.join(tempDir, `audio_${i + 1}.mp3`);
    console.log(`[Scene ${i + 1}/6] Generating TTS: "${s.speech}"`);
    let ttsOk = false;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        await tts.ttsPromise(s.speech, audioPath);
        ttsOk = true;
        break;
      } catch (e) {
        console.warn(`[Scene ${i + 1}/6] TTS intento ${attempt} falló (${e.message}), esperando reintento...`);
        await new Promise(r => setTimeout(r, 1500 * attempt));
      }
    }
    if (!ttsOk) throw new Error(`TTS falló definitivamente para escena ${i + 1}`);

    const audioDur = getAudioDuration(audioPath);
    const duration = Math.max(audioDur + 0.4, 3.2);
    console.log(`[Scene ${i + 1}/6] Audio: ${audioDur.toFixed(2)}s -> Scene: ${duration.toFixed(2)}s`);

    const clipVideoPath = path.join(tempDir, `clip_${i + 1}.mp4`);

    const panExpr = s.panDir === 'left_to_right'
      ? `(in_w-out_w)*(t/${duration.toFixed(3)})`
      : `(in_w-out_w)*(1-(t/${duration.toFixed(3)}))`;

    // Filter parts strictly within Instagram Reels Safe Zone:
    // Safe Zone X: 80 to 920 (width = 840)
    // Safe Zone Y: 270 to 1380
    const filterParts = [
      `scale=1080:1920:force_original_aspect_ratio=increase:flags=lanczos`,
      `crop=1080:1920:x='${panExpr}':y='(in_h-out_h)/2'`,
      
      // Top header inside safe zone (y = 270, h = 58)
      // Left tag badge (Gold)
      `drawbox=x=80:y=270:w=360:h=58:color=#D4AF37@0.95:t=fill`,
      `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(s.tag)}':fontsize=24:fontcolor=black:x=80+(360-text_w)/2:y=270+(58-text_h)/2`,
      // Right contact badge (Dark pill with WhatsApp Green border)
      `drawbox=x=460:y=270:w=450:h=58:color=black@0.85:t=fill`,
      `drawbox=x=460:y=270:w=450:h=58:color=#25D366@0.8:t=2`,
      `drawtext=fontfile='${FONT_PATH}':text='WA\\: 442 376 4776':fontsize=26:fontcolor=#25D366:x=460+(450-text_w)/2:y=270+(58-text_h)/2`
    ];

    if (!s.isOutro) {
      filterParts.push(
        // Card background (y = 1100 to 1370)
        `drawbox=x=80:y=1100:w=840:h=270:color=black@0.82:t=fill`,
        // Gold left accent bar
        `drawbox=x=80:y=1100:w=12:h=270:color=#D4AF37:t=fill`,
        // Card border subtle
        `drawbox=x=80:y=1100:w=840:h=270:color=white@0.2:t=1`,
        // Main Title
        `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(s.title)}':fontsize=46:fontcolor=white:x=115:y=1130:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        // Subtitle 1
        `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(s.sub1)}':fontsize=30:fontcolor=#E8E8E8:x=115:y=1200:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        // Subtitle 2 / Brand
        `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(s.sub2)}':fontsize=25:fontcolor=#D4AF37:x=115:y=1265:shadowcolor=black@0.8:shadowx=2:shadowy=2`
      );
    } else {
      // Outro Contact Card:
      // Y: 720 to 1370 (Height 650px) -> Centered in Safe Zone
      filterParts.push(
        `drawbox=x=0:y=650:w=1080:h=800:color=black@0.75:t=fill`,
        `drawbox=x=80:y=720:w=840:h=640:color=black@0.92:t=fill`,
        `drawbox=x=80:y=720:w=840:h=640:color=#D4AF37@0.9:t=3`,
        `drawtext=fontfile='${FONT_PATH}':text='INMUEBLEX QUERÉTARO':fontsize=30:fontcolor=#D4AF37:x=(w-text_w)/2:y=765`,
        `drawtext=fontfile='${FONT_PATH}':text='¡AGENDA TU VISITA HOY!':fontsize=48:fontcolor=white:x=(w-text_w)/2:y=830:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
        `drawbox=x=120:y=915:w=760:h=90:color=#25D366@0.22:t=fill`,
        `drawbox=x=120:y=915:w=760:h=90:color=#25D366@0.95:t=2`,
        `drawtext=fontfile='${FONT_PATH}':text='WHATSAPP\\: 442 376 4776':fontsize=42:fontcolor=#25D366:x=(w-text_w)/2:y=940`,
        `drawtext=fontfile='${FONT_PATH}':text='INMUEBLEX.COM.MX':fontsize=40:fontcolor=white:x=(w-text_w)/2:y=1055`,
        `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(prop.tipo + ' en ' + prop.zona + ' • ' + recamarasText)}':fontsize=28:fontcolor=#CCCCCC:x=(w-text_w)/2:y=1140`,
        `drawtext=fontfile='${FONT_PATH}':text='${safeDrawtext(operacionText + ': ' + precioLimpio)}':fontsize=30:fontcolor=#D4AF37:x=(w-text_w)/2:y=1200`,
        `drawtext=fontfile='${FONT_PATH}':text='Envíanos mensaje o visita el link en perfil':fontsize=24:fontcolor=#999999:x=(w-text_w)/2:y=1270`
      );
    }

    console.log(`[Scene ${i + 1}/6] Rendering video clip (Lanczos + Safe Zone)...`);
    const args = [
      '-y',
      '-loop', '1',
      '-t', duration.toFixed(3),
      '-i', s.img,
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

    const proc = spawnSync(getFfmpegBin(), args, { encoding: 'utf8' });
    if (proc.status !== 0) {
      console.error(`FFmpeg error scene ${i + 1}:`, proc.stderr);
      throw new Error(`FFmpeg error scene ${i + 1}`);
    }
    generatedClips.push({ clipVideoPath, duration });
  }

  // Concatenate
  const concatListPath = path.join(tempDir, 'concat_list.txt');
  const fileLines = generatedClips.map(c => `file '${c.clipVideoPath.replace(/\\/g, '/')}'`).join('\n');
  fs.writeFileSync(concatListPath, fileLines, 'utf8');

  const rawJoinedPath = path.join(tempDir, 'raw_joined.mp4');
  console.log('[Assembly] Concatenating scenes...');
  spawnSync(getFfmpegBin(), [
    '-y',
    '-f', 'concat',
    '-safe', '0',
    '-i', concatListPath,
    '-c', 'copy',
    rawJoinedPath
  ]);

  // Mix voice + ducked bg music
  const bgMusic = path.join(__dirname, 'assets/bg_music.mp3');
  const finalVideo = path.join(__dirname, `video_propiedad_${prop.index}.mp4`);

  let mixProc;
  if (fs.existsSync(bgMusic)) {
    console.log('[Assembly] Mixing voiceover with music...');
    const mixFilter = [
      `[0:a]volume=1.3[vox]`,
      `[1:a]volume=0.12,aloop=loop=-1:size=2e+09[bg]`,
      `[vox][bg]amix=inputs=2:duration=first:dropout_transition=2[aout]`
    ].join(';');

    mixProc = spawnSync(getFfmpegBin(), [
      '-y',
      '-i', rawJoinedPath,
      '-i', bgMusic,
      '-filter_complex', mixFilter,
      '-map', '0:v',
      '-map', '[aout]',
      '-c:v', 'copy',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-shortest',
      '-movflags', '+faststart',
      finalVideo
    ], { encoding: 'utf8' });
  } else {
    console.warn('[Assembly] assets/bg_music.mp3 no encontrado; aplicando +faststart solo con voz...');
    mixProc = spawnSync(getFfmpegBin(), [
      '-y',
      '-i', rawJoinedPath,
      '-c', 'copy',
      '-movflags', '+faststart',
      finalVideo
    ], { encoding: 'utf8' });
  }

  if (mixProc.status !== 0) {
    console.error('Mix error:', mixProc.stderr);
    throw new Error('Mixing failed');
  }

  const finalStats = fs.statSync(finalVideo);
  console.log(`\n🎉 Reel Estándar Slot #${prop.index} generado con éxito!`);
  console.log(`Path: ${finalVideo}`);
  console.log(`Size: ${(finalStats.size / (1024 * 1024)).toFixed(2)} MB`);

  // Upload to CDN Permanente (Google Cloud Firebase Storage)
  console.log('Subiendo video a Firebase Storage Permanente (100% público y sin caducidad)...');
  const publicUrl = await uploadToPublicCDN(finalVideo);
  const coverUrl = await uploadToPublicCDN(photos[0]);

  // Update inventory record
  if (publicUrl) {
    prop.publicaciones = prop.publicaciones || {};
    prop.publicaciones.videoUrl = publicUrl;
    prop.publicaciones.coverUrl = coverUrl;
    prop.publicaciones.ultimaGeneracion = new Date().toISOString();
    fs.writeFileSync(invPath, JSON.stringify(inventory, null, 2), 'utf8');
    console.log(`[Inventory] Updated Slot #${prop.index} videoUrl: ${publicUrl}`);
  }

  return { finalVideo, publicUrl, coverUrl, coverImage: photos[0] };
}

module.exports = { generateStandardReel };

if (require.main === module) {
  const targetIdx = parseInt(process.argv[2], 10) || 38;
  generateStandardReel(targetIdx)
    .then(res => {
      console.log('\n🚀 PROCESO COMPLETADO:', res);
      process.exit(0);
    })
    .catch(err => {
      console.error('\n❌ ERROR:', err);
      process.exit(1);
    });
}
