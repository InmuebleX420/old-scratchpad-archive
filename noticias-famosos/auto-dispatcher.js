const fs = require('fs');
const path = require('path');
const {
  fetchGoogleEntertainmentNews,
  processNewsWithAI,
  composeEditorialPostImage
} = require('./news_engine');
const { getRealCelebrityPhotos } = require('./real_photo_engine');
const { buildInteractiveReel } = require('./build_interactive_reel');
const { generateSatelliteHeadlines } = require('./satellite_generator');

const configPath = path.join(__dirname, 'brand-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const historyPath = path.join(__dirname, 'history_published.json');

function loadHistory() {
  if (!fs.existsSync(historyPath)) return [];
  try {
    return JSON.parse(fs.readFileSync(historyPath, 'utf8'));
  } catch (e) {
    return [];
  }
}

function saveHistory(history) {
  // Mantener solo los últimos 150 registros
  const trimmed = history.slice(-150);
  fs.writeFileSync(historyPath, JSON.stringify(trimmed, null, 2), 'utf8');
}

const UNSAFE_GUIDELINE_PATTERNS = [
  /abuso\s+sexual/i,
  /pornograf[ií]a\s+infantil/i,
  /explotaci[oó]n\s+infantil/i,
  /pedofil/i,
  /pederast/i,
  /violaci[oó]n|viol[oó]\s+a|agresi[oó]n\s+sexual/i,
  /suicid/i,
  /se\s+quit[oó]\s+la\s+vida/i,
  /autolesi[oó]n/i,
  /azot(a|an|aron|e)|latigazos|tortur(a|ado|aron)/i,
  /homicidio|feminicidio|asesin(o|a|ato|aron)|descuartiz|decapit|masacre|balacera/i,
  /narcotr[aá]fico|sicario|cad[aá]ver/i,
  /terroris(mo|ta)|fentanilo|coca[ií]na|metanfetamina/i
];

function isUnsafeForSocialGuidelines(item) {
  const text = `${item.title || ''} ${item.fullTitle || ''}`;
  return UNSAFE_GUIDELINE_PATTERNS.some(rx => rx.test(text));
}

function extractSignificantTokens(text) {
  const stop = new Set(['sobre', 'entre', 'contra', 'desde', 'hasta', 'despues', 'antes', 'nuevo', 'nueva', 'revela', 'confirma', 'anuncia', 'ultimo', 'ultima', 'redes', 'sociales', 'video', 'fotos', 'mexico', 'famosos', 'chisme', 'escandalo', 'polemica']);
  return (text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 5 && !stop.has(w));
}

function isAlreadyPublished(item, history) {
  const normTitle = (item.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  const itemTokens = new Set(extractSignificantTokens(item.title));
  const oneWeekAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const fortyEightHoursAgo = Date.now() - 48 * 60 * 60 * 1000;

  for (const h of history) {
    if (h.timestamp && h.timestamp < oneWeekAgo) continue;
    if (h.link && item.link && h.link === item.link) return true;
    const hTitle = (h.title || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (normTitle && hTitle && (normTitle.includes(hTitle) || hTitle.includes(normTitle))) return true;

    // REGLA DE VARIEDAD REFORZADA (48h): evitar repetir celebridad o mismo tema en 48 horas
    if (h.timestamp && h.timestamp > fortyEightHoursAgo) {
      if (h.personaje) {
        const celebTokens = extractSignificantTokens(h.personaje);
        let celebMatches = 0;
        for (const ct of celebTokens) {
          if (itemTokens.has(ct) || normTitle.includes(ct)) celebMatches++;
        }
        if ((celebTokens.length === 1 && celebMatches >= 1) || celebMatches >= 2) {
          return true;
        }
        const celebParts = h.personaje.toLowerCase().split(/\s+(?:y|e|and|&|,|\()\s+/);
        for (const part of celebParts) {
          const cleanPart = part.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
          if (cleanPart.length >= 4 && normTitle.includes(cleanPart)) {
            return true;
          }
        }
      }
      const hTokens = extractSignificantTokens(`${h.personaje || ''} ${h.title || ''} ${h.titularGrafico || ''}`);
      let shared = 0;
      for (const tok of hTokens) {
        if (itemTokens.has(tok)) shared++;
      }
      if (shared >= 2) return true;
    }
  }
  return false;
}

async function uploadToPublicCDN(filePath) {
  const fileName = path.basename(filePath);
  const fileData = fs.readFileSync(filePath);
  const ext = path.extname(filePath);
  const objectPath = `organizations/radarchismecito/${path.basename(filePath, ext)}_${Date.now()}${ext}`;
  const bucket = 'inmueblex-3e5e3.firebasestorage.app';
  
  const mimeType = ext === '.mp4' ? 'video/mp4' : 'image/jpeg';
  console.log(`☁️ Subiendo ${fileName} a CDN de Firebase Storage (${mimeType})...`);
  const up = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`, {
    method: 'POST',
    headers: { 'Content-Type': mimeType },
    body: fileData
  });
  
  if (!up.ok) throw new Error(`Error en Firebase Storage: ${up.status}`);
  const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
  console.log(`✅ URL lista: ${publicUrl}`);
  return publicUrl;
}

async function callBufferPost(toolArgs) {
  const token = process.env.BUFFER_TOKEN_RADAR || process.env.BUFFER_TOKEN || config.buffer.token;
  const orgId = config.buffer.organizationId;
  const mcpUrl = config.buffer.mcpUrl || 'https://mcp.buffer.com/mcp';

  toolArgs.organizationId = orgId;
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
      params: { name: 'create_post', arguments: toolArgs }
    })
  });

  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  if (data.result?.isError) {
    const errText = data.result.content?.[0]?.text || 'MCP Error desconocido';
    throw new Error(errText);
  }
  let parsed = data;
  try {
    parsed = data.result ? JSON.parse(data.result.content[0].text) : data;
  } catch (e) {
    parsed = data.result?.content?.[0]?.text || data;
  }
  return parsed;
}

function appendToControlTable(item, statusLabel = '✅ Publicado') {
  const tablePath = path.join(__dirname, 'TABLA_CONTROL_EDITORIAL.md');
  const now = new Date();
  const dateStr = now.toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City' });
  const timeStr = now.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' });
  
  let content = '';
  if (!fs.existsSync(tablePath)) {
    content = `# 📊 Tabla de Control Editorial - Radar Chismecito (Cada 2 Horas)\n\n| Fecha | Hora Despacho | Slot / Enfoque | Celebridad / Tema | Formato | Facebook Reel | Instagram Reel | TikTok |\n| :--- | :---: | :--- | :--- | :---: | :---: | :---: | :---: |\n`;
  } else {
    content = fs.readFileSync(tablePath, 'utf8');
  }

  const angleSuffix = item.satelliteAngle ? ` — ${item.satelliteAngle}` : '';
  const row = `| ${dateStr} | ${timeStr} | ${item.slot.time} (${item.slot.pillar}${angleSuffix}) | ${item.personaje} | Video Reel 9:16 | ${statusLabel} | ${statusLabel} | ${statusLabel} |\n`;
  content += row;

  fs.writeFileSync(tablePath, content, 'utf8');
  console.log(`📋 Tabla de control editorial actualizada.`);
}

function getCurrentOrNextSlot() {
  const slots = config.scheduleSlots || [];
  if (process.env.SLOT_TIME) {
    const forced = slots.find(s => s.time === process.env.SLOT_TIME);
    if (forced) return forced;
  }
  const now = new Date();
  const cstHour = parseInt(now.toLocaleTimeString('en-US', { timeZone: 'America/Mexico_City', hour12: false, hour: '2-digit' }), 10);

  // Encontrar el slot más cercano o correspondiente a esta hora
  // Horarios: 6, 8, 10, 12, 14, 16, 18, 20, 22
  for (const s of slots) {
    const sHour = parseInt(s.time.split(':')[0], 10);
    if (Math.abs(sHour - cstHour) <= 1) {
      return s;
    }
  }
  // Si no coincide exactamente, retornar el más próximo o el primero
  return slots.find(s => parseInt(s.time.split(':')[0], 10) >= cstHour) || slots[0];
}

async function listBufferPosts(channelIds) {
  const token = process.env.BUFFER_TOKEN_RADAR || process.env.BUFFER_TOKEN || config.buffer.token;
  const orgId = config.buffer.organizationId;
  const mcpUrl = config.buffer.mcpUrl || 'https://mcp.buffer.com/mcp';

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
      params: {
        name: 'list_posts',
        arguments: {
          organizationId: orgId,
          channelIds,
          first: 50,
          sort: [{ field: 'dueAt', direction: 'desc' }]
        }
      }
    })
  });
  const data = await res.json();
  const txt = data.result?.content?.[0]?.text;
  const parsed = txt ? JSON.parse(txt) : data;
  return parsed.posts || parsed.edges?.map(e => e.node) || [];
}

function isSlotCoveredInBuffer(bufferPosts, targetTimestampMs, toleranceMinutes = 55) {
  const tolMs = toleranceMinutes * 60 * 1000;
  return bufferPosts.some(p => {
    if (!['scheduled', 'sending', 'sent'].includes(p.status)) return false;
    const tStr = p.dueAt || p.sentAt || p.createdAt;
    if (!tStr) return false;
    const tMs = new Date(tStr).getTime();
    return Math.abs(tMs - targetTimestampMs) <= tolMs;
  });
}

function getCdmxDateStr(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function ensureRadarGrowthCopy(copyText, voiceIndex = 0) {
  const base = String(copyText || '').trim();
  const hasFollow = /s[ií]guenos|@radarchismecito/i.test(base);
  const hasShare = /comp[aá]rt|p[aá]salo|p[aá]saselo|env[ií]a/i.test(base);
  if (hasFollow && hasShare) return base;

  const footers = [
    '💬 Déjanos tu teoría abajo y debate con la comunidad.\n🔁 Pásaselo a tu amix más chismosa y síguenos en @radarchismecito para no perderte cómo sigue 👇',
    '💬 ¿Tú de qué lado estás? Cuéntanos en los comentarios.\n🔁 Compártelo con alguien que ame el chisme y síguenos en @radarchismecito para la actualización 👀',
    '💬 Comenta qué opinas de este escándalo.\n🔁 Etiqueta o compártelo con tu amix y síguenos en @radarchismecito para enterarte antes que nadie 🔥'
  ];
  const footer = footers[Math.abs(Number(voiceIndex) || 0) % footers.length];
  return base ? `${base}\n\n${footer}` : footer;
}

async function dispatchSingleSlot({ newsItems, history, currentSlot, forcedDueAt = null }) {
  // 2. Filtrar noticias inseguras (Community Guidelines de TikTok/Meta) y no repetidas
  const safeNews = newsItems.filter(item => !isUnsafeForSocialGuidelines(item));
  const blockedCount = newsItems.length - safeNews.length;
  if (blockedCount > 0) {
    console.log(`🛡️ Filtro Community Guidelines: ${blockedCount} noticias sensibles descartadas para evitar censura/strikes.`);
  }
  const pool = safeNews.length > 0 ? safeNews : newsItems;
  const freshNews = pool.filter(item => !isAlreadyPublished(item, history));
  console.log(`🔥 Noticias totalmente nuevas encontradas: ${freshNews.length} de ${pool.length}.`);

  if (freshNews.length === 0) {
    console.log('⚠️ Todas las noticias principales ya fueron cubiertas recientemente. Tomando una alternativa segura del feed...');
    freshNews.push(pool[history.length % pool.length]);
  }

  const selectedNews = freshNews[0];

  console.log(`\n======================================================`);
  console.log(`🚨 PRIMICIA SELECCIONADA [Slot: ${currentSlot.time} - ${currentSlot.pillar}]`);
  console.log(`Titular: "${selectedNews.title}"`);
  console.log(`Fuente: ${selectedNews.source} | Fecha: ${selectedNews.pubDate}`);
  console.log(`======================================================\n`);

  // 3. Redacción editorial base con Gemini 3.8 Flash
  const editorialPkg = await processNewsWithAI(selectedNews, currentSlot);

  // 4. Generar temas satélite para explotar la noticia sin repetir títulos
  const satelliteCount = Math.max(1, parseInt(process.env.SATELLITE_COUNT || config.satellites?.count || '1', 10));
  const delayMinutes = Math.max(60, parseInt(process.env.SATELLITE_DELAY_MINUTES || config.satellites?.delayMinutes || '60', 10));
  const isDryRun = process.env.DRY_RUN === 'true';

  const celebNorm = (editorialPkg.personaje || '').toLowerCase();
  const previousTitles = history
    .filter(h => {
      const hCeleb = (h.personaje || '').toLowerCase();
      return (celebNorm && hCeleb && (hCeleb.includes(celebNorm) || celebNorm.includes(hCeleb))) || h.link === selectedNews.link;
    })
    .map(h => h.titularGrafico || h.title)
    .filter(Boolean);

  const satellites = await generateSatelliteHeadlines(editorialPkg, satelliteCount, previousTitles);
  console.log(`🛰️ Se generaron ${satellites.length} temas satélite (espaciados cada ${delayMinutes} min${isDryRun ? ', MODO DRY_RUN' : ''}).`);

  const activeChannels = Object.entries(config.buffer?.channels || {}).filter(([srv, id]) => id && id.trim().length > 0);
  const baseTimestamp = Date.now();
  const baseVoiceIndex = history.length;

  for (let i = 0; i < satellites.length; i++) {
    const sat = satellites[i];
    const satellitePkg = {
      ...editorialPkg,
      titularGrafico: sat.headline,
      cintillo: sat.cintillo,
      copyRedes: sat.copyRedes || editorialPkg.copyRedes,
      imagePrompt: sat.imagePrompt || editorialPkg.imagePrompt,
      satelliteIndex: sat.satelliteIndex,
      satelliteId: sat.satelliteId,
      satelliteAngle: sat.angle,
      satelliteSub: sat.sub,
      satelliteSpeech: sat.speech,
      satelliteImagePrompt: sat.imagePrompt,
      voiceIndex: baseVoiceIndex + i
    };

    console.log(`\n------------------------------------------------------`);
    console.log(`🛰️ SATÉLITE ${sat.satelliteIndex}/${satellites.length} [${sat.angle}]`);
    console.log(`Titular: "${sat.headline}"`);
    console.log(`------------------------------------------------------\n`);

    // 5. Renderizado del REEL VERTICAL (9:16) con fotos reales, locución mexicana y música
    const finalReelPath = path.join(__dirname, `reel_live_${Date.now()}_sat${sat.satelliteIndex}.mp4`);
    await buildInteractiveReel(satellitePkg, finalReelPath);
    satellitePkg.finalVideoPath = finalReelPath;

    const copyWithGrowth = ensureRadarGrowthCopy(satellitePkg.copyRedes, satellitePkg.voiceIndex);
    const reelText = `🚨 ${satellitePkg.titularGrafico}\n\n${copyWithGrowth}\n\n${(satellitePkg.hashtags || []).join(' ')} #Reels #RadarChismecito`;

    const isImmediate = !forcedDueAt && i === 0;
    const dueAtIso = forcedDueAt
      ? new Date(forcedDueAt.getTime() + i * delayMinutes * 60 * 1000).toISOString()
      : new Date(baseTimestamp + i * delayMinutes * 60 * 1000).toISOString();
    const statusLabel = isDryRun
      ? '🧪 Dry-Run'
      : (isImmediate ? '✅ Publicado' : (forcedDueAt ? `🕒 Programado (${currentSlot.time} CST)` : `🕒 Programado (+${i * delayMinutes}m)`));

    if (isDryRun) {
      console.log(`🧪 [DRY_RUN] Omitiendo subida a CDN y envío a Buffer para satélite ${sat.satelliteIndex} (${isImmediate ? 'shareNow' : `customScheduled @ ${dueAtIso}`}).`);
    } else {
      // 6. Subida inmediata a CDN Firebase Storage
      const publicVideoUrl = await uploadToPublicCDN(finalReelPath);

      // 7. Publicación en las 3 plataformas (1º inmediato o programado a hora exacta)
      for (const [service, channelId] of activeChannels) {
        console.log(`📡 ${isImmediate ? 'Publicando REEL INMEDIATO' : `Programando REEL (${dueAtIso})`} en [${service.toUpperCase()}]...`);
        try {
          const payload = {
            channelId: channelId,
            schedulingType: 'automatic',
            mode: isImmediate ? 'shareNow' : 'customScheduled',
            ...(isImmediate ? {} : { dueAt: dueAtIso }),
            text: reelText,
            assets: [{ video: { url: publicVideoUrl } }],
            metadata: {}
          };

          if (service === 'instagram') {
            payload.metadata.instagram = { type: 'reel', shouldShareToFeed: true };
          } else if (service === 'facebook') {
            payload.metadata.facebook = { type: 'reel' };
          } else if (service === 'tiktok') {
            payload.metadata.tiktok = { type: 'post' };
          }

          const res = await callBufferPost(payload);
          console.log(`✅ ¡Reel satélite ${sat.satelliteIndex} enviado en [${service}]! ID: ${res.id || 'OK'}`);
        } catch (err) {
          console.error(`❌ Error al publicar Reel satélite ${sat.satelliteIndex} en [${service}]:`, err.message);
        }
      }
    }

    // 8. Actualizar historial de noticias y tabla editorial por cada satélite
    history.push({
      title: selectedNews.title,
      link: selectedNews.link,
      personaje: satellitePkg.personaje,
      titularGrafico: satellitePkg.titularGrafico,
      satelliteId: sat.satelliteId,
      satelliteAngle: sat.angle,
      slot: currentSlot.time,
      timestamp: Date.now()
    });
    saveHistory(history);
    appendToControlTable(satellitePkg, statusLabel);
  }
}

async function runAutoDispatcher() {
  console.log('📡 === AUTO-DISPATCHER RADAR CHISMECITO (PRIMICIA CADA 2 HORAS) ===\n');
  
  const history = loadHistory();
  console.log(`📜 Historial de primicias previas cargado: ${history.length} notas.`);

  // 1. Obtener noticias frescas de entretenimiento
  const newsItems = await fetchGoogleEntertainmentNews();
  if (!newsItems || newsItems.length === 0) {
    throw new Error('No se encontraron noticias en Google News');
  }

  const activeChannelIds = Object.values(config.buffer?.channels || {}).filter(id => id && id.trim().length > 0);
  let bufferPosts = [];
  try {
    bufferPosts = await listBufferPosts(activeChannelIds);
  } catch (e) {
    console.warn(`⚠️ No se pudo consultar Buffer list_posts (${e.message}). Continuando sin chequeo previo.`);
  }

  // MODO PLANIFICACIÓN DIARIA EN NUBE (programa en Buffer todos los slots faltantes del día 06:00 - 22:00 CDMX + mañana temprano si ya es noche)
  if (process.env.PLAN_DAY === 'true' || process.argv.includes('--plan-day')) {
    const targetDate = process.env.PLAN_DATE || getCdmxDateStr();
    const slots = config.scheduleSlots || [];
    const cstHour = parseInt(new Date().toLocaleTimeString('en-US', { timeZone: 'America/Mexico_City', hour12: false, hour: '2-digit' }), 10);
    console.log(`🗓️ MODO PLANIFICACIÓN DIARIA para ${targetDate} (CDMX -06:00, hora actual ${cstHour}h)...`);

    const slotJobs = slots.map(slot => ({
      dateStr: targetDate,
      slot,
      dueDate: new Date(`${targetDate}T${slot.time}:00-06:00`)
    }));

    // Si ya es de noche (>= 20:00 CST), pre-programar también los primeros 3 turnos de mañana (06:00, 08:00, 10:00)
    // para que Buffer publique puntual aunque GitHub Actions salte los crons de madrugada.
    if (!process.env.PLAN_DATE && cstHour >= 20) {
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
      const tomorrowStr = getCdmxDateStr(tomorrow);
      for (const slot of slots.filter(s => ['06:00', '08:00', '10:00'].includes(s.time))) {
        slotJobs.push({
          dateStr: tomorrowStr,
          slot,
          dueDate: new Date(`${tomorrowStr}T${slot.time}:00-06:00`)
        });
      }
    }

    let scheduledCount = 0;
    let failedCount = 0;
    for (const job of slotJobs) {
      if (job.dueDate.getTime() <= Date.now() + 3 * 60 * 1000) {
        console.log(`⏭️ Slot ${job.dateStr} ${job.slot.time} CST ya pasó o está muy próximo; omitido.`);
        continue;
      }
      if (isSlotCoveredInBuffer(bufferPosts, job.dueDate.getTime(), 55)) {
        console.log(`✅ Slot ${job.dateStr} ${job.slot.time} CST ya cubierto en Buffer; sin duplicar.`);
        continue;
      }
      try {
        await dispatchSingleSlot({ newsItems, history, currentSlot: job.slot, forcedDueAt: job.dueDate });
        scheduledCount++;
      } catch (slotErr) {
        failedCount++;
        console.error(`❌ Error procesando slot ${job.dateStr} ${job.slot.time} CST (${slotErr.message}). Continuando...`);
      }
    }
    console.log(`\n🎉 Planificación diaria finalizada: ${scheduledCount} turnos nuevos programados en Buffer (${failedCount} con error).`);
    if (scheduledCount === 0 && failedCount > 0) {
      throw new Error(`Todos los slots pendientes fallaron (${failedCount}).`);
    }
    return;
  }

  const currentSlot = getCurrentOrNextSlot();
  const forcedDueAt = process.env.SCHEDULE_DUE_AT ? new Date(process.env.SCHEDULE_DUE_AT) : null;

  // En modo cron cada 2h, evitar duplicar si Buffer ya tiene un post para este horario
  if (!forcedDueAt && process.env.FORCE_PUBLISH !== 'true') {
    const todayStr = getCdmxDateStr();
    const slotTargetMs = new Date(`${todayStr}T${currentSlot.time}:00-06:00`).getTime();
    if (isSlotCoveredInBuffer(bufferPosts, slotTargetMs, 55)) {
      console.log(`✅ El turno ${currentSlot.time} CST ya está cubierto/programado en Buffer. Nada que duplicar.`);
      return;
    }
  }

  await dispatchSingleSlot({ newsItems, history, currentSlot, forcedDueAt });
  console.log('\n🎉 ¡Primicia de Radar Chismecito procesada con éxito!');
}

runAutoDispatcher().catch(err => {
  console.error('\n❌ Error crítico en auto-dispatcher:', err);
  process.exit(1);
});
