const fs = require('fs');
const path = require('path');

if (process.platform === 'win32') {
  const dailyModules = path.join(__dirname, '..', 'daily-jesus', 'node_modules');
  const rootModules = path.join(__dirname, '..', 'node_modules');
  process.env.NODE_PATH = [dailyModules, rootModules].filter(p => fs.existsSync(p)).join(path.delimiter);
  require('module').Module._initPaths();
}

const { curateNewsForSlot } = require('./news-curator');
const {
  config,
  generateBaseImage,
  fetchOrGenerateSceneImages,
  renderFlashNewsCard,
  renderNewsReelVideo,
  uploadToPublicCDN
} = require('./pipeline-utils');

// Parse CLI arguments
const args = process.argv.slice(2);
let forceSlot = null;
let customTopic = null;
let forceFormat = 'both'; // 'card', 'reel', 'both'
let targetDate = null;
let isTomorrow = args.includes('--tomorrow');
let isBatchAll = args.includes('--all') || args.includes('--batch');
let isNoUpload = args.includes('--no-upload') || args.includes('--dry-run') || args.includes('--local-only') || args.includes('--test-only');

for (let i = 0; i < args.length; i++) {
  if (args[i] === '--slot' && args[i + 1]) forceSlot = parseInt(args[i + 1], 10);
  if (args[i] === '--topic' && args[i + 1]) customTopic = args[i + 1];
  if (args[i] === '--format' && args[i + 1]) forceFormat = args[i + 1];
  if (args[i] === '--schedule-date' && args[i + 1]) targetDate = args[i + 1];
}

if (isTomorrow && !targetDate) {
  const tm = new Date();
  const cstDateStr = tm.toLocaleString('en-US', { timeZone: 'America/Mexico_City' });
  const cstDate = new Date(cstDateStr);
  cstDate.setDate(cstDate.getDate() + 1);
  const yyyy = cstDate.getFullYear();
  const mm = String(cstDate.getMonth() + 1).padStart(2, '0');
  const dd = String(cstDate.getDate()).padStart(2, '0');
  targetDate = `${yyyy}-${mm}-${dd}`;
}

// Publicar de inmediato (shareNow) o programar a hora fija (customScheduled)
let isShareNow = (args.includes('--now') || args.includes('--share-now') || Boolean(process.env.GITHUB_ACTIONS) || !args.includes('--queue')) && !targetDate;

function getSlotDueAt(slotNum, dateStr) {
  if (!dateStr) return null;
  const slotConf = config.scheduleSlots.find(s => s.slot === Number(slotNum)) || { time: '12:00' };
  return `${dateStr}T${slotConf.time}:00-06:00`;
}

function getActiveSlotByCurrentTime() {
  const now = new Date();
  // Obtener hora exacta en la zona horaria de Querétaro (CST / UTC-6)
  const cstDateStr = now.toLocaleString('en-US', { timeZone: 'America/Mexico_City' });
  const cstDate = new Date(cstDateStr);
  const hours = cstDate.getHours();
  const minutes = cstDate.getMinutes();
  const currentTotalMins = hours * 60 + minutes;

  // 9 slots cada 2 horas desde las 6:00 AM hasta las 10:00 PM:
  if (currentTotalMins < 420) return 1;
  if (currentTotalMins < 540) return 2;
  if (currentTotalMins < 660) return 3;
  if (currentTotalMins < 780) return 4;
  if (currentTotalMins < 900) return 5;
  if (currentTotalMins < 1020) return 6;
  if (currentTotalMins < 1140) return 7;
  if (currentTotalMins < 1260) return 8;
  return 9;
}

async function publishToBuffer(cardUrl, videoUrl, newsItem, shareNow = false, dueAt = null) {
  const bufferToken = process.env.BUFFER_TOKEN_TRENDY || process.env.BUFFER_TOKEN || config.buffer.token;
  if (!bufferToken || bufferToken.startsWith('REEMPLAZAR')) {
    console.log('[Trendy Qro] Buffer token no configurado. Contenido preparado localmente en modo listo.');
    return { status: 'LOCAL_READY', note: 'Token Buffer pendiente' };
  }

  const channels = config.buffer.channels || {};
  console.log(`[Trendy Qro] Despachando a canales vinculados de Buffer (FB, IG, TikTok)...`);
  const modeLabel = dueAt ? `PROGRAMADO A HORA EXACTA (customScheduled -> ${dueAt})` : (shareNow ? 'PUBLICAR AHORA (shareNow)' : 'COLA PROGRAMADA (addToQueue)');
  console.log(`[Trendy Qro] Modo de publicación: ${modeLabel}`);
  const results = [];

  const callBuffer = async (channelId, payload) => {
    payload.channelId = channelId;
    payload.schedulingType = 'automatic';
    if (dueAt) {
      payload.mode = 'customScheduled';
      payload.dueAt = dueAt;
    } else {
      payload.mode = shareNow ? 'shareNow' : 'addToQueue';
    }

    const res = await fetch(config.buffer.mcpUrl, {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${bufferToken}`,
        'Content-Type': 'application/json',
        'Accept': 'application/json, text/event-stream'
      },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: Date.now(),
        method: 'tools/call',
        params: { name: 'create_post', arguments: payload }
      })
    });
    const data = await res.json();
    if (data.error) throw new Error(JSON.stringify(data.error));
    const parsed = data.result ? JSON.parse(data.result.content[0].text) : data;
    if (data.result?.isError || parsed.error) {
      throw new Error(parsed.error || JSON.stringify(parsed));
    }
    return parsed;
  };

  // 1. Facebook: Placa Gráfica o Video Reel
  if (channels.facebook) {
    try {
      console.log(`[Trendy Qro] Programando en Facebook (Canal ${channels.facebook})...`);
      const payload = {
        text: newsItem.caption,
        assets: videoUrl ? [{ video: { url: videoUrl } }] : [{ image: { url: cardUrl, metadata: { altText: newsItem.headline } } }]
      };
      if (videoUrl) {
        payload.metadata = { facebook: { type: 'reel' } };
      }
      const res = await callBuffer(channels.facebook, payload);
      results.push({ service: 'facebook', success: true, id: res.id || res });
      console.log(`✅ [Trendy Qro] Publicación programada con éxito en Facebook. ID: ${res.id || 'ok'}`);
    } catch (err) {
      console.warn(`[Trendy Qro] Error en Facebook:`, err.message);
      results.push({ service: 'facebook', success: false, error: err.message });
    }
  }

  // 2. Instagram: Video Reel o Placa Feed
  if (channels.instagram) {
    try {
      console.log(`[Trendy Qro] Programando en Instagram (Canal ${channels.instagram})...`);
      const payload = {
        text: newsItem.caption,
        assets: videoUrl ? [{ video: { url: videoUrl } }] : [{ image: { url: cardUrl, metadata: { altText: newsItem.headline } } }]
      };
      if (videoUrl) {
        payload.metadata = { instagram: { type: 'reel', shouldShareToFeed: true } };
      }
      const res = await callBuffer(channels.instagram, payload);
      results.push({ service: 'instagram', success: true, id: res.id || res });
      console.log(`✅ [Trendy Qro] Publicación programada con éxito en Instagram. ID: ${res.id || 'ok'}`);
    } catch (err) {
      console.warn(`[Trendy Qro] Error en Instagram:`, err.message);
      results.push({ service: 'instagram', success: false, error: err.message });
    }
  }

  // 3. TikTok: Video Reel Vertical (máx 2/día en slots 5 y 8 para evitar throttling/supresión)
  const TIKTOK_ALLOWED_SLOTS = new Set([5, 8]);
  const slotNum = Number(newsItem.slot || 0);
  const allowTikTok = TIKTOK_ALLOWED_SLOTS.has(slotNum) || process.argv.includes('--force-tiktok');
  if (channels.tiktok && videoUrl) {
    if (!allowTikTok) {
      console.log(`⏭️ [Trendy Qro] TikTok omitido en Slot #${slotNum} (cadencia antispam máx 2/día: slots 5 y 8 para recuperar alcance).`);
    } else {
      try {
        console.log(`[Trendy Qro] Programando en TikTok (Canal ${channels.tiktok})...`);
        const zoneLabel = newsItem.zone || 'Querétaro';
        const ttQuestions = [
          `💬 ¿Ya conocías este plan en ${zoneLabel}? Comenta 👇 | 🔁 Compártelo con quien irías y síguenos en Trendy Querétaro`,
          `💬 ¿A quién llevarías a ${zoneLabel}? Etiquétalo 👇 | 🔁 Comparte este video y síguenos en Trendy Querétaro`
        ];
        const ttQuestion = ttQuestions[slotNum % ttQuestions.length];
        const payload = {
          text: `${newsItem.headline} 📍 ${zoneLabel}\n${ttQuestion}\n#Queretaro #TrendyQueretaro #QueHacerEnQueretaro`,
          assets: [{ video: { url: videoUrl } }],
          metadata: { tiktok: { title: newsItem.headline.substring(0, 90), isAiGenerated: false } }
        };
        const res = await callBuffer(channels.tiktok, payload);
        results.push({ service: 'tiktok', success: true, id: res.id || res });
        console.log(`✅ [Trendy Qro] Publicación programada con éxito en TikTok. ID: ${res.id || 'ok'}`);
      } catch (err) {
        console.warn(`[Trendy Qro] Error en TikTok:`, err.message);
        results.push({ service: 'tiktok', success: false, error: err.message });
      }
    }
  }

  return { status: 'BUFFER_PROCESSED', results };
}

function updateEditorialTable(slot, newsItem, cardPath, videoPath, targetDate = null, dueAt = null) {
  const tablePath = path.join(__dirname, 'TABLA_EDITORIAL_TRENDY.md');
  const now = new Date();
  const dateStr = targetDate || now.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' });
  const slotLabels = {
    1: '06:00 (Amanecer & Vialidades)',
    2: '08:00 (Hora Pico & Noticias)',
    3: '10:00 (Café & Brunch)',
    4: '12:00 (Mediodía & Shopping)',
    5: '14:00 (Comida & Terrazas)',
    6: '16:00 (Tarde & Postres)',
    7: '18:00 (Atardecer & Retorno)',
    8: '20:00 (Noche & Cenas)',
    9: '22:00 (Cierre Nocturno)'
  };
  
  const statusStr = dueAt ? `⏰ **PROGRAMADO (${dueAt.split('T')[1].substring(0, 5)} CST)**` : '✅ **PUBLICADO / EN COLA**';
  const cardUrl = cardPath ? `file:///${path.resolve(cardPath).replace(/\\/g, '/')}` : '#';
  const logEntry = `| ${dateStr} | Slot #${slot} | ${slotLabels[slot] || `Slot #${slot}`} | ${newsItem.badge} | [${newsItem.headline}](${cardUrl}) | ${newsItem.zone} | ${statusStr} |\n`;

  if (!fs.existsSync(tablePath)) {
    const initialContent = `# 📱 TABLA DE CONTROL EDITORIAL - TRENDY QUERÉTARO\n\n> **Estrategia**: 9 publicaciones al día (cada 2 horas, de 06:00 AM a 10:00 PM CST).\n> **Canales**: Facebook Reels, Instagram Reels y TikTok.\n\n| Fecha | Turno | Horario | Badge / Categoría | Titular / Spot | Zona | Estatus |\n| :---: | :---: | :---: | :---: | :--- | :---: | :---: |\n`;
    fs.writeFileSync(tablePath, initialContent + logEntry, 'utf8');
  } else {
    let content = fs.readFileSync(tablePath, 'utf8');
    const targetHeader = '| :---: | :---: | :---: | :---: | :--- | :---: | :---: |\n';
    if (content.includes(targetHeader)) {
      content = content.replace(targetHeader, targetHeader + logEntry);
      fs.writeFileSync(tablePath, content, 'utf8');
    } else {
      fs.appendFileSync(tablePath, '\n' + logEntry, 'utf8');
    }
  }
}

async function processSingleSlot(targetSlot, dateForSchedule = null) {
  const scheduleDateToUse = dateForSchedule || targetDate;
  const dueAt = getSlotDueAt(targetSlot, scheduleDateToUse);

  console.log(`\n========================================================`);
  console.log(`📍 TRENDY QUERÉTARO - DESPACHADOR EDITORIAL AUTOMÁTICO`);
  console.log(`⏰ Procesando Turno: Slot #${targetSlot}${dueAt ? ' -> Programado para: ' + dueAt : ''}`);
  console.log(`========================================================\n`);

  // 1. Curar la noticia con IA de acuerdo al pilar del turno e información en vivo
  console.log(`[1/4] Curando contenido periodístico hiperlocal para Slot #${targetSlot}...`);
  const newsItem = await curateNewsForSlot(targetSlot, customTopic);
  console.log(`🗞️  Titular: "${newsItem.headline}"`);
  console.log(`📍 Zona: ${newsItem.zone}`);
  console.log(`🏷️  Badge: ${newsItem.badge}\n`);

  // 2. Preparar pack de imágenes HD (Descarga web + IA multi-escena)
  const timeId = Date.now();
  console.log(`[2/4] Preparando pack de imágenes HD (Descargas Web + Escenas IA)...`);
  const sceneImages = await fetchOrGenerateSceneImages(newsItem, timeId);
  const baseImgPath = sceneImages[0];

  // 3. Renderizar piezas gráficas y multimedia
  const imgDir = path.join(__dirname, 'images');
  const vidDir = path.join(__dirname, 'videos');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  if (!fs.existsSync(vidDir)) fs.mkdirSync(vidDir, { recursive: true });

  let cardPath = null;
  let videoPath = null;

  if (forceFormat === 'card' || forceFormat === 'both') {
    cardPath = path.join(__dirname, 'images', `card_slot_${targetSlot}_${timeId}.jpg`);
    console.log(`[3/4] Renderizando placa informativa (1080x1350)...`);
    renderFlashNewsCard(newsItem, baseImgPath, cardPath);
  }

  if (forceFormat === 'reel' || forceFormat === 'both') {
    videoPath = path.join(__dirname, 'videos', `reel_slot_${targetSlot}_${timeId}.mp4`);
    console.log(`[4/4] Renderizando Video Reel de ~50 segundos con ${sceneImages.length} escenas HD (1080x1920)...`);
    await renderNewsReelVideo(newsItem, sceneImages, videoPath);
  }

  // 5. Subir a CDN y Programar en Buffer
  let publicCardUrl = null;
  let publicVideoUrl = null;

  if (!isNoUpload) {
    if (cardPath) {
      try { publicCardUrl = await uploadToPublicCDN(cardPath); } catch (e) { console.warn('[CDN] Aviso subida imagen:', e.message); }
    }
    if (videoPath) {
      try { publicVideoUrl = await uploadToPublicCDN(videoPath); } catch (e) { console.warn('[CDN] Aviso subida video:', e.message); }
    }
  }

  let bufferResult = null;
  if (!isNoUpload && (publicCardUrl || publicVideoUrl)) {
    newsItem.slot = newsItem.slot || targetSlot;
    console.log(`\n[5/5] Despachando a la cola de Buffer (Facebook, Instagram, TikTok)...`);
    bufferResult = await publishToBuffer(publicCardUrl, publicVideoUrl, newsItem, isShareNow, dueAt);
  } else if (isNoUpload) {
    console.log(`\n[5/5] 🛡️  Modo de prueba local (--no-upload) activado: No se subirá a redes sociales.`);
    bufferResult = { status: 'LOCAL_TEST_ONLY', note: 'Prueba local generada sin subir a redes sociales' };
  }

  // Guardar metadata en log de publicaciones
  const record = {
    timestamp: new Date().toISOString(),
    slot: targetSlot,
    scheduledDueAt: dueAt,
    news: newsItem,
    assets: {
      baseImage: baseImgPath,
      cardImage: cardPath,
      videoReel: videoPath,
      publicCardUrl,
      publicVideoUrl
    },
    buffer: bufferResult
  };

  const logsDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logsDir)) fs.mkdirSync(logsDir, { recursive: true });
  fs.writeFileSync(path.join(logsDir, `dispatch_${timeId}.json`), JSON.stringify(record, null, 2), 'utf8');

  // Actualizar tabla editorial
  updateEditorialTable(targetSlot, newsItem, cardPath || baseImgPath, videoPath, scheduleDateToUse, dueAt);

  console.log(`\n🎉 ¡SLOT #${targetSlot} COMPLETADO CON ÉXITO!`);
  if (cardPath) console.log(`📸 Placa gráfica: ${cardPath}`);
  if (videoPath) console.log(`🎬 Video Reel:    ${videoPath}`);
}

async function main() {
  if (isBatchAll) {
    const dateLabel = targetDate ? `para la fecha ${targetDate}` : 'del día actual';
    console.log(`\n🚀 MODO BATCH COMPLETO ACTIVADO: Procesando los 9 slots ${dateLabel} (06:00 a 22:00 CST)...`);
    for (let s = 1; s <= 9; s++) {
      console.log(`\n>>> INICIANDO SLOT #${s} DE 9 <<<`);
      try {
        await processSingleSlot(s, targetDate);
      } catch (err) {
        console.error(`❌ Error en Slot #${s}:`, err.message);
      }
    }
    console.log(`\n✨ ¡JORNADA COMPLETA DE 9 SLOTS DESPACHADA / PROGRAMADA CON ÉXITO!`);
    return;
  }

  const targetSlot = forceSlot || getActiveSlotByCurrentTime();
  await processSingleSlot(targetSlot, targetDate);
}

main().catch(err => {
  console.error('\n❌ Error en el despachador automático:', err.message);
  process.exit(1);
});
