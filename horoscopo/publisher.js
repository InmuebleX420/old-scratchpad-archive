/**
 * Módulo de Publicación y Programación en Buffer para "Mi Zodiaco Hoy" (@mizodiacohoy)
 * Conecta con la API de Buffer para publicar o programar videos en Instagram, TikTok y Facebook.
 */

const fs = require('fs');
const path = require('path');

const configPath = path.join(__dirname, 'brand-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

/**
 * Sube el video a un CDN público permanente para que Buffer pueda procesarlo
 */
async function uploadToPublicCDN(filePath) {
  const fileName = path.basename(filePath);
  console.log(`[CDN] Subiendo video ${fileName} para Buffer...`);
  const fileData = fs.readFileSync(filePath);

  // 1. Firebase Storage (Permanente y de alta velocidad)
  try {
    const ext = path.extname(filePath);
    const objectPath = `organizations/horoscopo/${path.basename(filePath, ext)}_${Date.now()}${ext}`;
    const bucket = 'inmueblex-3e5e3.firebasestorage.app';
    const up = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: fileData
    });
    if (up.ok) {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
      console.log(`✅ [Firebase Storage] URL pública permanente: ${url}`);
      return url;
    }
  } catch (err) {
    console.warn('[CDN] Fallo en Firebase Storage, usando respaldo...', err.message);
  }

  // 2. Uguu.se (Instantáneo)
  try {
    const blob = new Blob([fileData], { type: 'video/mp4' });
    const form = new FormData();
    form.append('files[]', blob, fileName);
    const res = await fetch('https://uguu.se/upload.php', { method: 'POST', body: form });
    const json = await res.json();
    if (json.success && json.files?.[0]?.url) {
      const url = json.files[0].url;
      console.log(`✅ [Uguu CDN] URL pública: ${url}`);
      return url;
    }
  } catch (err) {
    console.warn('[CDN] Fallo en Uguu, usando respaldo...', err.message);
  }

  // 3. Tmpfiles.org
  try {
    const blob = new Blob([fileData], { type: 'video/mp4' });
    const form = new FormData();
    form.append('file', blob, fileName);
    const res = await fetch('https://tmpfiles.org/api/v1/upload', { method: 'POST', body: form });
    const json = await res.json();
    if (json.status === 'success' && json.data?.url) {
      const url = json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      console.log(`✅ [Tmpfiles CDN] URL pública: ${url}`);
      return url;
    }
  } catch (err) {
    console.warn('[CDN] Fallo en Tmpfiles:', err.message);
  }

  throw new Error('No se pudo subir el video a ningún CDN público.');
}

/**
 * Llama a una herramienta del MCP de Buffer
 */
async function callBufferMcp(toolName, args = {}) {
  const token = process.env.BUFFER_TOKEN_HOROSCOPO || process.env.BUFFER_TOKEN || config.buffer.token;
  const orgId = config.buffer.organizationId;
  const mcpUrl = config.buffer.mcpUrl || 'https://mcp.buffer.com/mcp';

  args.organizationId = orgId;
  const res = await fetch(mcpUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`,
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name: toolName, arguments: args }
    })
  });

  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  const rawText = data.result?.content?.[0]?.text;
  if (data.result?.isError || (rawText && rawText.startsWith('MCP error'))) {
    throw new Error(rawText || JSON.stringify(data));
  }
  return rawText ? JSON.parse(rawText) : data;
}

/**
 * Construye metadatos específicos por plataforma requeridos por Buffer
 */
function getPlatformMetadata(platform) {
  switch (platform) {
    case 'instagram':
      return {
        instagram: {
          type: 'reel',
          shouldShareToFeed: true,
          isAiGenerated: false
        }
      };
    case 'facebook':
      return {
        facebook: {
          type: 'post'
        }
      };
    case 'tiktok':
      return {
        tiktok: {
          isAiGenerated: false
        }
      };
    default:
      return {};
  }
}

/**
 * Programa o publica un Reel individual de un Elemento en todos los canales de Buffer
 */
async function scheduleElementReel(elementName, videoFilePath, captionText, dueAtISO = null, scheduleMode = 'customScheduled') {
  if (!fs.existsSync(videoFilePath)) {
    throw new Error(`El archivo de video no existe: ${videoFilePath}`);
  }

  // Mapear modo para Buffer: 'shareNow' (inmediato) o 'customScheduled' (programado)
  const bufferMode = (scheduleMode === 'shareNow' || scheduleMode === 'automatic' || scheduleMode === 'immediate')
    ? 'shareNow'
    : 'customScheduled';

  console.log(`\n======================================================`);
  console.log(`📡 DESPACHANDO REEL DE ELEMENTO [${elementName.toUpperCase()}] A BUFFER`);
  console.log(`Modo: ${bufferMode.toUpperCase()} | Fecha: ${dueAtISO || 'INMEDIATO'}`);
  console.log(`Video: ${videoFilePath}`);
  console.log(`======================================================\n`);

  // Subir video a CDN público
  const publicVideoUrl = await uploadToPublicCDN(videoFilePath);

  const channels = config.buffer.channels;
  const results = [];

  for (const [platform, channelId] of Object.entries(channels)) {
    if (!channelId) continue;

    console.log(`\n📤 Enviando [${elementName}] a Buffer para [${platform.toUpperCase()}] (Canal: ${channelId})...`);
    try {
      let platformText = captionText;
      if ((platform === 'instagram' || platform === 'tiktok') && platformText.length > 2100) {
        platformText = platformText.slice(0, 2080) + '...\n\n#MiZodiacoHoy #HoroscopoDiario';
      }

      const postArgs = {
        channelId: channelId,
        text: platformText,
        schedulingType: 'automatic',
        mode: bufferMode,
        assets: [
          { video: { url: publicVideoUrl } }
        ],
        metadata: getPlatformMetadata(platform)
      };

      if (bufferMode === 'customScheduled' && dueAtISO) {
        postArgs.dueAt = dueAtISO;
      }

      const res = await callBufferMcp('create_post', postArgs);
      console.log(`✅ [${platform.toUpperCase()}] [${elementName}] ¡Programado exitosamente en Buffer! ID: ${res.id}`);
      results.push({ platform, channelId, success: true, post: res });
    } catch (err) {
      console.error(`❌ [${platform.toUpperCase()}] [${elementName}] Error en Buffer:`, err.message);
      results.push({ platform, channelId, success: false, error: err.message });
    }
  }

  console.log(`\n======================================================`);
  console.log(`✨ RESUMEN BUFFER [${elementName}]: ${results.filter(r => r.success).length}/${results.length} canales programados con éxito.`);
  console.log(`======================================================\n`);

  return { elementName, publicVideoUrl, results };
}

/**
 * Programa los 4 Reels de Elementos juntos a las 06:00 AM CST (con 1 minuto de separación para evitar colisiones en la API)
 * o los despacha inmediatamente ('shareNow') si se solicita una prueba.
 */
async function scheduleAll4Elements(elementsData, targetDateStr = null, scheduleMode = 'customScheduled') {
  const minuteOffsets = {
    'Fuego': 0,
    'Tierra': 1,
    'Aire': 2,
    'Agua': 3
  };

  const dispatchResults = [];

  for (const item of elementsData) {
    let dueAtISO = null;
    let actualMode = scheduleMode;

    if (scheduleMode === 'customScheduled') {
      const minOffset = minuteOffsets[item.element] || 0;
      // 06:00 AM CST es 12:00 UTC
      let d;
      if (targetDateStr) {
        d = new Date(`${targetDateStr}T12:${String(minOffset).padStart(2, '0')}:00.000Z`);
      } else {
        d = new Date();
        d.setUTCHours(12, minOffset, 0, 0);
      }

      // Si la hora de las 06:00 AM CST de hoy ya pasó (ej. ejecución tardía a las 8:30 AM),
      // NO patear a mañana: publicar INMEDIATAMENTE ('shareNow') para que la audiencia tenga sus horóscopos hoy.
      if (d.getTime() <= Date.now()) {
        console.log(`⏰ Las 06:00 AM CST de hoy ya pasaron (${d.toISOString()}). Publicando inmediatamente en vivo (shareNow)...`);
        actualMode = 'shareNow';
        dueAtISO = null;
      } else {
        dueAtISO = d.toISOString();
      }
    }

    const res = await scheduleElementReel(item.element, item.videoPath, item.caption, dueAtISO, actualMode);
    dispatchResults.push(res);
  }

  return dispatchResults;
}

/**
 * Programa o publica el horóscopo en todos los canales vinculados en Buffer
 */
async function scheduleDailyHoroscope(videoFilePath, captionText, targetDateStr = null, scheduleMode = 'customScheduled') {
  if (!fs.existsSync(videoFilePath)) {
    throw new Error(`El archivo de video no existe: ${videoFilePath}`);
  }

  console.log(`\n======================================================`);
  console.log(`📡 PROGRAMANDO HORÓSCOPO EN BUFFER (${scheduleMode.toUpperCase()})`);
  console.log(`Video: ${videoFilePath}`);
  console.log(`======================================================\n`);

  // Subir video a CDN público
  const publicVideoUrl = await uploadToPublicCDN(videoFilePath);

  // Calcular fecha de publicación: exactamente a las 06:00 AM CST (12:00 UTC)
  let dueAtISO = null;
  let mode = scheduleMode;

  if (mode === 'customScheduled') {
    let dateObj;
    if (targetDateStr) {
      dateObj = new Date(`${targetDateStr}T12:00:00.000Z`);
    } else {
      // Por defecto: mañana a las 06:00 AM CST (12:00 UTC)
      const now = new Date();
      now.setUTCDate(now.getUTCDate() + 1);
      now.setUTCHours(12, 0, 0, 0);
      dateObj = now;
    }
    // Si la fecha ya pasó hoy, sumar 1 día
    if (dateObj.getTime() <= Date.now()) {
      dateObj.setUTCDate(dateObj.getUTCDate() + 1);
    }
    dueAtISO = dateObj.toISOString();
    console.log(`⏰ Programado para: ${dueAtISO} (06:00 AM CST)`);
  }

  const channels = config.buffer.channels;
  const results = [];

  for (const [platform, channelId] of Object.entries(channels)) {
    if (!channelId) continue;

    console.log(`\n📤 Enviando a Buffer para [${platform.toUpperCase()}] (Canal: ${channelId})...`);
    try {
      // Ajustar texto al límite de 2200 caracteres de Instagram y TikTok
      let platformText = captionText;
      if ((platform === 'instagram' || platform === 'tiktok') && platformText.length > 2100) {
        platformText = platformText.slice(0, 2080) + '...\n\n#MiZodiacoHoy #HoroscopoDiario';
      }

      const postArgs = {
        channelId: channelId,
        text: platformText,
        schedulingType: 'automatic',
        mode: mode,
        assets: [
          { video: { url: publicVideoUrl } }
        ],
        metadata: getPlatformMetadata(platform)
      };

      if (mode === 'customScheduled' && dueAtISO) {
        postArgs.dueAt = dueAtISO;
      }

      const res = await callBufferMcp('create_post', postArgs);
      console.log(`✅ [${platform.toUpperCase()}] ¡Programado exitosamente en Buffer! ID: ${res.id}`);
      results.push({ platform, channelId, success: true, post: res });
    } catch (err) {
      console.error(`❌ [${platform.toUpperCase()}] Error en Buffer:`, err.message);
      results.push({ platform, channelId, success: false, error: err.message });
    }
  }

  console.log(`\n======================================================`);
  console.log(`✨ RESUMEN DE BUFFER: ${results.filter(r => r.success).length}/${results.length} canales programados con éxito.`);
  console.log(`======================================================\n`);

  return { publicVideoUrl, dueAtISO, results };
}

// Ejecución directa
if (require.main === module) {
  const sampleVideo = path.join(__dirname, 'horoscopo_diario_completo.mp4');
  const pkgPath = path.join(__dirname, 'daily_sample_package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));

  // Programar a las 06:00 AM CST
  scheduleDailyHoroscope(sampleVideo, pkg.socialCaption, null, 'customScheduled')
    .then(() => console.log('Proceso de Buffer finalizado.'))
    .catch(err => console.error('Fallo en Buffer:', err));
}

module.exports = {
  uploadToPublicCDN,
  callBufferMcp,
  scheduleDailyHoroscope,
  scheduleElementReel,
  scheduleAll4Elements
};
