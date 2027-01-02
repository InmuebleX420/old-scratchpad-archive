const fs = require('fs');
const path = require('path');
const { config, produceCatalogItemMedia, uploadToPublicCDN, sanitizeForInstagram } = require('./pipeline-utils');
const { callBufferTool } = require('./schedule-cloud-batch');
const { EVERGREEN_BANK } = require('./evergreen-bank');
const { isYouTubeDirectConfigured, uploadYouTubeShort } = require('../youtube-direct-uploader');

const MAX_TARGET_QUEUE = 5;   // 5 días de colchón x 1 Reel/día (FB + IG = 10 slots máx en Buffer Free)
const MAX_REELS_PER_RUN = 2;  // Máximo 2 Reels nuevos renderizados por corrida (~45-60s en GitHub Actions)

function appendGrowthFooter(copy, index = 0) {
  const text = String(copy || '').trim();
  if (text.includes('💬') && (text.includes('🔁') || /comp[aá]rtelo|comparte/i.test(text))) {
    return text;
  }

  const footers = [
    '💬 Comenta «DEMO» si quieres ver cómo aplicarlo en tu equipo.\n🔁 Compártelo con tu gerente comercial y síguenos en LeadCracks para más estrategias de ventas B2B.',
    '💬 Comenta «DIAGNOSTICO» y te enviamos una checklist rápida para detectar fugas.\n🔁 Envíale este Reel a un colega de ventas y síguenos en LeadCracks.'
  ];
  const footer = footers[Math.abs(Number(index) || 0) % footers.length];
  const hashMatch = text.match(/(?:\r?\n)+(#\S+[\s\S]*)$/);
  if (hashMatch) {
    const before = text.slice(0, hashMatch.index).trimEnd();
    const hashtags = hashMatch[1].trim();
    return `${before}\n\n${footer}\n\n${hashtags}`;
  }
  return `${text}\n\n${footer}`;
}

function getCdmxDateParts(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(date);
  const map = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function addDaysToYmd(ymd, deltaDays) {
  const [y, m, d] = ymd.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return utc.toISOString().slice(0, 10);
}

function ensureRollingSchedule(catalog, catalogPath, log = console.log) {
  const nowMs = Date.now();
  const minLeadMs = nowMs + 15 * 60 * 1000;
  const futurePending = catalog.filter(
    p => p.status === 'PENDIENTE' && p.formato === 'REEL_VOZ_CRM' && p.dueAt && Date.parse(p.dueAt) > minLeadMs
  );
  if (futurePending.length >= 10) {
    return 0;
  }

  let maxIndex = 0;
  let latestFutureYmd = null;
  for (const p of catalog) {
    if (Number(p.index) > maxIndex) maxIndex = Number(p.index);
    if (p.dueAt) {
      const ms = Date.parse(p.dueAt);
      if (ms > nowMs) {
        const ymd = new Date(ms - 6 * 3600000).toISOString().slice(0, 10);
        if (!latestFutureYmd || ymd > latestFutureYmd) latestFutureYmd = ymd;
      }
    }
  }

  const todayCst = getCdmxDateParts(new Date(nowMs));
  const startYmd = latestFutureYmd ? addDaysToYmd(latestFutureYmd, 1) : todayCst;

  const existingDueSet = new Set(catalog.map(p => p.dueAt).filter(Boolean));
  const dailySlots = [
    { hora: '12:30', turno: 'Mediodía B2B (12:30 PM)' }
  ];

  let added = 0;
  for (let dayOffset = 0; dayOffset < 14; dayOffset++) {
    const fecha = addDaysToYmd(startYmd, dayOffset);
    const dia = Number(fecha.split('-')[2]);
    for (const s of dailySlots) {
      const dueAt = `${fecha}T${s.hora}:00-06:00`;
      if (Date.parse(dueAt) <= minLeadMs || existingDueSet.has(dueAt)) continue;

      maxIndex += 1;
      const tpl = EVERGREEN_BANK[(maxIndex - 1) % EVERGREEN_BANK.length];
      catalog.push({
        index: maxIndex,
        dia,
        fecha,
        hora: s.hora,
        turno: s.turno,
        dueAt,
        pilar: tpl.pilar,
        formato: 'REEL_VOZ_CRM',
        strategyVersion: 'V2_SPOKEN_REELS_LEADGEN',
        titulo: tpl.titulo,
        topBadge: tpl.topBadge,
        headline: tpl.headline,
        subheadline: tpl.subheadline,
        badge: tpl.badge,
        crmAsset: tpl.crmAsset,
        ctaKeyword: tpl.ctaKeyword,
        ctaBanner: tpl.ctaBanner,
        speechSections: tpl.speechSections,
        postCopy: tpl.postCopy,
        ctaWebsite: tpl.ctaWebsite || 'https://leadcracks.com',
        status: 'PENDIENTE',
        publicaciones: null
      });
      existingDueSet.add(dueAt);
      added++;
    }
  }

  if (added > 0) {
    fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
  }
  return added;
}

async function autoDispatch() {
  const logDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'auto_dispatcher.log');

  const log = (msg) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    fs.appendFileSync(logFile, line + '\n');
  };

  log('====== 🚀 GUARDIÁN LEADCRACKS V2: REELS HABLADOS + CAPTACIÓN B2B ======');

  const orgId = config.buffer.organizationId || '6adf5e89f117351688223089';
  const channels = config.buffer.channels;
  const ytConfigured = isYouTubeDirectConfigured('LEADCRACKS');

  // 1. Verificar estado de Buffer en FB/IG (YouTube usa Data API v3 directa, no Buffer)
  const channelCounts = {};
  for (const [cName, cId] of Object.entries(channels)) {
    if (cName === 'youtube') continue;
    try {
      const res = await callBufferTool('list_posts', {
        organizationId: orgId,
        channelIds: [cId],
        status: ['scheduled'],
        first: 20
      });
      channelCounts[cName] = res.edges ? res.edges.length : 0;
      log(`Canal ${cName.toUpperCase()} tiene ${channelCounts[cName]} Reels en cola (Objetivo: ${MAX_TARGET_QUEUE}).`);
    } catch (e) {
      log(`⚠️ Error leyendo canal ${cName}: ${e.message}`);
      channelCounts[cName] = MAX_TARGET_QUEUE;
    }
  }

  const catalogPath = path.join(__dirname, 'catalogo_posts.json');
  if (!fs.existsSync(catalogPath)) {
    log(`❌ Archivo ${catalogPath} no encontrado.`);
    return;
  }

  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  const addedRolling = ensureRollingSchedule(catalog, catalogPath, log);
  if (addedRolling > 0) {
    log(`🗓️ Calendario V2 LeadCracks: ${addedRolling} Reels futuros (12:30 CST) agregados.`);
  }

  const now = new Date();
  const toCstDay = (iso) => new Date(Date.parse(iso) - 6 * 3600000).toISOString().slice(0, 10);

  if (!ytConfigured) {
    channelCounts.youtube = MAX_TARGET_QUEUE;
    log('⏭️ YouTube Direct API pendiente de secretos (YOUTUBE_REFRESH_TOKEN_LEADCRACKS); omitiendo sin llamar a Buffer Free.');
  } else {
    channelCounts.youtube = catalog.filter(p => p.dueAt && new Date(p.dueAt) > now && p.publicaciones?.youtube).length;
    log(`Canal YOUTUBE (Direct API) tiene ${channelCounts.youtube} Shorts futuros programados (Objetivo: ${MAX_TARGET_QUEUE}).`);
  }

  const igScheduledDays = new Set();
  const ytScheduledDays = new Set();
  for (const p of catalog) {
    if (!p.dueAt || !p.publicaciones) continue;
    const day = toCstDay(p.dueAt);
    if (p.publicaciones.instagram && p.publicaciones.instagram !== 'COOLDOWN_META_ANTISPAM') {
      igScheduledDays.add(day);
    }
    if (p.publicaciones.youtube) {
      ytScheduledDays.add(day);
    }
  }

  // 2. Watchdog de auto-sanación (publica Reel V2 si algún turno de las últimas 4h quedó pendiente)
  const overdueItems = catalog.filter(p => {
    const d = new Date(p.dueAt);
    const diffHours = (now.getTime() - d.getTime()) / (1000 * 60 * 60);
    if (diffHours < 0 || diffHours > 4) return false;
    if (p.status === 'PUBLICADO_PARCIAL' || p.status === 'OMITIDO_HORA_PASADA') return false;
    if (p.status === 'PENDIENTE') return true;
    if (p.publicaciones && (!p.publicaciones.instagram || !p.publicaciones.facebook)) return true;
    return false;
  }).slice(0, 1);

  for (const overdue of overdueItems) {
    log(`🚨 WATCHDOG V2: Recuperando Reel pendiente #${overdue.index} (${overdue.titulo})...`);
    try {
      const reelItem = { ...overdue, formato: 'REEL_VOZ_CRM' };
      const media = await produceCatalogItemMedia(reelItem);
      const reelUrl = await uploadToPublicCDN(media.localPath);
      if (!overdue.publicaciones) overdue.publicaciones = {};

      const fullCopy = appendGrowthFooter(overdue.postCopy, overdue.index);

      if (!overdue.publicaciones.facebook) {
        const fbRes = await callBufferTool('create_post', {
          channelId: channels.facebook,
          mode: 'shareNow',
          schedulingType: 'automatic',
          text: fullCopy,
          assets: [{ video: { url: reelUrl } }],
          metadata: { facebook: { type: 'reel' } }
        });
        overdue.publicaciones.facebook = fbRes.id;
        log(`✅ Watchdog FB Reel publicado: ${fbRes.id}`);
      }

      if (!overdue.publicaciones.instagram) {
        const igCopy = sanitizeForInstagram(fullCopy);
        const igRes = await callBufferTool('create_post', {
          channelId: channels.instagram,
          mode: 'shareNow',
          schedulingType: 'automatic',
          text: igCopy,
          assets: [{ video: { url: reelUrl } }],
          metadata: { instagram: { type: 'reel', shouldShareToFeed: true } }
        });
        overdue.publicaciones.instagram = igRes.id;
        log(`✅ Watchdog IG Reel publicado: ${igRes.id}`);
      }

      overdue.status = 'PUBLICADO';
      overdue.publicaciones.mediaType = 'video';
      overdue.publicaciones.mediaUrl = reelUrl;
      overdue.publicaciones.fechaReal = new Date().toISOString();
      fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
    } catch (e) {
      log(`❌ Error en Watchdog V2 para #${overdue.index}: ${e.message}`);
    }
  }

  // 3. Reabastecer cola en Buffer (Reels V2 9:16 con voz)
  const minCount = Math.min(...Object.values(channelCounts));
  const slotsNeeded = MAX_TARGET_QUEUE - minCount;
  if (slotsNeeded <= 0) {
    log(`✅ Todos los canales están abastecidos con al menos ${minCount} Reels en cola.`);
    return;
  }

  log(`⚡ Espacio disponible (${slotsNeeded} slots). Renderizando hasta ${MAX_REELS_PER_RUN} Reels V2 esta corrida...`);

  const pendingItems = catalog
    .filter(p => (p.status === 'PENDIENTE' || p.status === 'PARCIALMENTE_PROGRAMADO') && new Date(p.dueAt) > now)
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))
    .slice(0, MAX_REELS_PER_RUN);

  if (pendingItems.length === 0) {
    log(`⚠️ No hay Reels pendientes futuros en el catálogo.`);
    return;
  }

  let ytUploadedThisRun = 0;

  for (const item of pendingItems) {
    if (
      channelCounts.facebook >= MAX_TARGET_QUEUE &&
      channelCounts.instagram >= MAX_TARGET_QUEUE &&
      channelCounts.youtube >= MAX_TARGET_QUEUE
    ) {
      log(`✅ Cola objetivo (${MAX_TARGET_QUEUE}) alcanzada en todos los canales.`);
      break;
    }

    // Garantizar que el ítem siempre se renderice como Reel hablado V2
    item.formato = 'REEL_VOZ_CRM';
    if (!item.speechSections || item.speechSections.length === 0) {
      const tpl = EVERGREEN_BANK[(item.index - 1) % EVERGREEN_BANK.length];
      item.speechSections = tpl.speechSections;
      item.ctaKeyword = tpl.ctaKeyword;
      item.ctaBanner = tpl.ctaBanner;
      item.postCopy = tpl.postCopy;
      item.titulo = tpl.titulo;
      item.topBadge = tpl.topBadge;
      item.headline = tpl.headline;
      item.subheadline = tpl.subheadline;
      item.crmAsset = tpl.crmAsset;
    }

    log(`🎬 Produciendo Reel V2 #${item.index}: ${item.fecha} ${item.hora} (${item.titulo})...`);
    const itemDay = toCstDay(item.dueAt);

    let media;
    let reelUrl;
    try {
      media = await produceCatalogItemMedia(item);
      reelUrl = await uploadToPublicCDN(media.localPath);
    } catch (renderErr) {
      log(`❌ Error renderizando/subiendo Reel #${item.index}: ${renderErr.message}`);
      continue;
    }

    if (!item.publicaciones) item.publicaciones = {};
    item.publicaciones.mediaType = 'video';
    item.publicaciones.mediaUrl = reelUrl;
    const fullCopy = appendGrowthFooter(item.postCopy, item.index);

    // Facebook Reel
    if (!item.publicaciones.facebook && channelCounts.facebook < MAX_TARGET_QUEUE) {
      try {
        const fbRes = await callBufferTool('create_post', {
          channelId: channels.facebook,
          mode: 'customScheduled',
          dueAt: item.dueAt,
          schedulingType: 'automatic',
          text: fullCopy,
          assets: [{ video: { url: reelUrl } }],
          metadata: { facebook: { type: 'reel' } }
        });
        item.publicaciones.facebook = fbRes.id;
        channelCounts.facebook++;
        log(`  ✅ FB Reel -> ${fbRes.id}`);
      } catch (e) {
        log(`  ⚠️ FB Reel Error: ${e.message}`);
      }
    }

    // Instagram Reel (tope 1/día)
    if (!item.publicaciones.instagram && channelCounts.instagram < MAX_TARGET_QUEUE) {
      if (igScheduledDays.has(itemDay)) {
        log(`  ⏸️ IG omitido (tope 1 Reel/día en ${itemDay})`);
      } else {
        try {
          const igRes = await callBufferTool('create_post', {
            channelId: channels.instagram,
            mode: 'customScheduled',
            dueAt: item.dueAt,
            schedulingType: 'automatic',
            text: sanitizeForInstagram(fullCopy),
            assets: [{ video: { url: reelUrl } }],
            metadata: { instagram: { type: 'reel', shouldShareToFeed: true } }
          });
          item.publicaciones.instagram = igRes.id;
          igScheduledDays.add(itemDay);
          channelCounts.instagram++;
          log(`  ✅ IG Reel -> ${igRes.id}`);
        } catch (e) {
          log(`  ⚠️ IG Reel Error: ${e.message}`);
        }
      }
    }

    // YouTube Short Direct API (reutiliza el mismo MP4 renderizado, cero trabajo duplicado)
    if (ytConfigured && !item.publicaciones.youtube && channelCounts.youtube < MAX_TARGET_QUEUE && ytUploadedThisRun < 2) {
      if (ytScheduledDays.has(itemDay)) {
        log(`  ⏸️ YT omitido (ya existe 1 Short programado para ${itemDay})`);
      } else {
        try {
          const ytRes = await uploadYouTubeShort({
            brandKey: 'LEADCRACKS',
            videoPath: media.localPath,
            title: `${item.titulo.slice(0, 72)} | LeadCracks #Shorts`,
            description: `${fullCopy}\n#Shorts #YouTubeShorts`,
            tags: ['LeadCracks', 'CRM', 'VentasB2B', 'WhatsAppBusiness', 'Shorts'],
            categoryId: '28',
            publishAt: item.dueAt,
            madeForKids: false
          });
          item.publicaciones.youtube = ytRes.id;
          item.publicaciones.youtubeUrl = ytRes.url;
          ytScheduledDays.add(itemDay);
          channelCounts.youtube++;
          ytUploadedThisRun++;
          log(`  ✅ YT Direct API -> ${ytRes.url} (${ytRes.privacyStatus})`);
        } catch (e) {
          log(`  ⚠️ YT Direct API Error: ${e.message}`);
        }
      }
    }

    const igHandled = Boolean(item.publicaciones.instagram) || igScheduledDays.has(itemDay);
    if (item.publicaciones.facebook && igHandled) {
      item.status = 'PROGRAMADO_EN_BUFFER';
      item.publicaciones.scheduledDueAt = item.dueAt;
    } else {
      item.status = 'PARCIALMENTE_PROGRAMADO';
    }
    fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
  }

  log(`🎉 Recarga V2 completada exitosamente.`);
}

module.exports = { autoDispatch, appendGrowthFooter, ensureRollingSchedule };

if (require.main === module) {
  autoDispatch().catch(err => {
    console.error('❌ ERROR FATAL LEADCRACKS V2:', err);
    process.exit(1);
  });
}
