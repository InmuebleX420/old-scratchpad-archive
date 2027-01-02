const fs = require('fs');
const path = require('path');
const { config, uploadToPublicCDN, sanitizeForInstagram } = require('./pipeline-utils');
const { callBufferTool } = require('./schedule-cloud-batch');
const { EVERGREEN_BANK } = require('./evergreen-bank');
const { isYouTubeDirectConfigured, uploadYouTubeShort } = require('../youtube-direct-uploader');

function getFfmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  try { return require('@ffmpeg-installer/ffmpeg').path; } catch(e) { return 'ffmpeg'; }
}
const ffmpeg = getFfmpegBin();
const { execSync } = require('child_process');
const { generateUniqueTechTrack } = require('./generate-tech-music');

const MAX_TARGET_QUEUE = 6; // Límite seguro (Buffer permite 10 máx; mantenemos 4 cupos libres)

function appendGrowthFooter(copy, index = 0) {
  const text = String(copy || '').trim();
  if (/comp[aá]rtelo|comparte|env[ií]ale/i.test(text) && /s[ií]guenos/i.test(text)) {
    return text;
  }

  const footers = [
    '🔁 Compártelo con tu gerente o equipo comercial y síguenos en LeadCracks para más estrategias prácticas de ventas B2B.',
    '🔁 Envíale este post a un colega de ventas y síguenos en LeadCracks para ideas accionables de CRM y seguimiento.',
    '🔁 Guárdalo para tu junta comercial semanal, compártelo con tu equipo y síguenos en LeadCracks.',
    '🔁 Si conoces a un dueño de negocio ordenando sus ventas, compárteselo y síguenos en LeadCracks.'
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

async function autoDispatch() {
  const logDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'auto_dispatcher.log');

  const log = (msg) => {
    const line = `[${new Date().toISOString()}] ${msg}`;
    console.log(line);
    fs.appendFileSync(logFile, line + '\n');
  };

  log('====== 🛡️ GUARDIÁN LEADCRACKS: AUDITORÍA Y AUTO-DESPACHO BLINDADO ======');

  const orgId = '6adf5e89f117351688223089';
  const channels = config.buffer.channels;

  // 1. Verificar estado de Buffer en FB/IG (YouTube usa Data API v3 directa, no Buffer)
  const ytConfigured = isYouTubeDirectConfigured('LEADCRACKS');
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
      log(`Canal ${cName.toUpperCase()} tiene ${channelCounts[cName]} posts en cola (Límite objetivo: ${MAX_TARGET_QUEUE}).`);
    } catch (e) {
      log(`⚠️ Error leyendo canal ${cName}: ${e.message}`);
      channelCounts[cName] = MAX_TARGET_QUEUE; // Evitar sobrecargar si hay error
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
    log(`🗓️ Calendario perpetuo LeadCracks: ${addedRolling} slots futuros agregados a catalogo_posts.json.`);
  }
  const now = new Date();
  if (!ytConfigured) {
    channelCounts.youtube = MAX_TARGET_QUEUE;
    log('⏭️ YouTube Direct API pendiente de secretos (YOUTUBE_REFRESH_TOKEN_LEADCRACKS); omitiendo sin llamar a Buffer Free.');
  } else {
    channelCounts.youtube = catalog.filter(p => p.dueAt && new Date(p.dueAt) > now && p.publicaciones?.youtube).length;
    log(`Canal YOUTUBE (Direct API) tiene ${channelCounts.youtube} Shorts futuros programados (Límite objetivo: ${MAX_TARGET_QUEUE}).`);
  }
  let ytUploadedThisRun = 0;

  const toCstDay = (iso) => new Date(Date.parse(iso) - 6 * 3600000).toISOString().slice(0, 10);
  const igCooldownEnd = config.instagramCooldownUntil ? Date.parse(config.instagramCooldownUntil) : 0;
  const isIgInCooldown = (ms) => Boolean(igCooldownEnd && ms < igCooldownEnd);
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

  // 2. WATCHDOG DE AUTO-SANACIÓN:
  // Detecta cualquier post cuya hora ya llegó (en las últimas 4 horas) y que le falte Instagram o Facebook
  const overdueItems = catalog.filter(p => {
    const d = new Date(p.dueAt);
    const diffHours = (now.getTime() - d.getTime()) / (1000 * 60 * 60);
    if (diffHours < 0 || diffHours > 4) return false;
    if (p.status === 'PUBLICADO_PARCIAL' || p.status === 'OMITIDO_HORA_PASADA') return false;
    if (p.publicaciones?.instagram === 'COOLDOWN_META_ANTISPAM') return false;
    
    // Si sigue pendiente o le falta alguna red social clave
    if (p.status === 'PENDIENTE') return true;
    if (p.publicaciones && (!p.publicaciones.instagram || !p.publicaciones.facebook)) return true;
    return false;
  });

  for (const overdue of overdueItems) {
    log(`🚨 WATCHDOG: Post con canal faltante o vencido #${overdue.index} (${overdue.titulo}). Verificando canales...`);
    try {
      let itemImgPath = path.join(__dirname, 'crm_assets', overdue.crmAsset);
      if (!fs.existsSync(itemImgPath)) {
        itemImgPath = path.join(__dirname, 'images', overdue.crmAsset);
      }
      const imgUrl = await uploadToPublicCDN(itemImgPath);

      if (!overdue.publicaciones) overdue.publicaciones = {};

      // Si falta Instagram, publicar de inmediato (respetando cooldown antispam y tope 1/día)
      const nowDay = toCstDay(new Date().toISOString());
      if (!overdue.publicaciones.instagram) {
        if (isIgInCooldown(Date.now()) || igScheduledDays.has(nowDay)) {
          log(`⏸️ IG en enfriamiento antispam hasta ${config.instagramCooldownUntil || 'nuevo aviso'} o tope 1/día alcanzado; omitiendo IG para #${overdue.index}.`);
        } else {
          log(`⚡ Watchdog publicando en INSTAGRAM ahora mismo...`);
          const igCopy = sanitizeForInstagram(appendGrowthFooter(overdue.postCopy, overdue.index));
          try {
            const igRes = await callBufferTool('create_post', {
              channelId: channels.instagram,
              mode: 'shareNow',
              schedulingType: 'automatic',
              text: igCopy,
              assets: [{ image: { url: imgUrl } }],
              metadata: { instagram: { type: 'post', shouldShareToFeed: true } }
            });
            overdue.publicaciones.instagram = igRes.id;
            igScheduledDays.add(nowDay);
            log(`✅ Watchdog IG publicado inmediato: ${igRes.id}`);
          } catch (igErr) {
            log(`⚠️ Fallback IG: programando a 2 minutos para evitar bloqueo shareNow: ${igErr.message}`);
            const fallbackDueAt = new Date(Date.now() + 2 * 60 * 1000).toISOString();
            const igRes = await callBufferTool('create_post', {
              channelId: channels.instagram,
              mode: 'customScheduled',
              dueAt: fallbackDueAt,
              schedulingType: 'automatic',
              text: igCopy,
              assets: [{ image: { url: imgUrl } }],
              metadata: { instagram: { type: 'post', shouldShareToFeed: true } }
            });
            overdue.publicaciones.instagram = igRes.id;
            igScheduledDays.add(nowDay);
            log(`✅ Watchdog IG programado en cola segura: ${igRes.id} (${fallbackDueAt})`);
          }
        }
      }

      // Si falta Facebook, publicar de inmediato
      if (!overdue.publicaciones.facebook) {
        log(`⚡ Watchdog publicando en FACEBOOK ahora mismo...`);
        const fbRes = await callBufferTool('create_post', {
          channelId: channels.facebook,
          mode: 'shareNow',
          schedulingType: 'automatic',
          text: appendGrowthFooter(overdue.postCopy, overdue.index),
          assets: [{ image: { url: imgUrl } }],
          metadata: { facebook: { type: 'post' } }
        });
        overdue.publicaciones.facebook = fbRes.id;
        log(`✅ Watchdog FB publicado: ${fbRes.id}`);
      }

      overdue.status = 'PUBLICADO';
      overdue.publicaciones.fechaReal = new Date().toISOString();
      fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
    } catch (e) {
      log(`❌ Error en Watchdog para #${overdue.index}: ${e.message}`);
    }
  }

  // 3. Reabastecer la cola de Buffer si algún canal tiene menos de MAX_TARGET_QUEUE
  const minCount = Math.min(...Object.values(channelCounts));
  const slotsNeeded = MAX_TARGET_QUEUE - minCount;

  if (slotsNeeded <= 0) {
    log(`✅ Todos los canales están abastecidos con al menos ${minCount} publicaciones en cola.`);
    return;
  }

  log(`⚡ Se detectó espacio disponible (${slotsNeeded} slots). Recargando en estricto orden cronológico...`);

  // Obtener ítems pendientes futuros ordenados cronológicamente
  const pendingItems = catalog
    .filter(p => (p.status === 'PENDIENTE' || p.status === 'PARCIALMENTE_PROGRAMADO') && new Date(p.dueAt) > now)
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))
    .slice(0, 10);

  if (pendingItems.length === 0) {
    log(`⚠️ No hay más publicaciones pendientes en el catálogo.`);
    return;
  }

  for (const item of pendingItems) {
    if (
      channelCounts.facebook >= MAX_TARGET_QUEUE &&
      channelCounts.instagram >= MAX_TARGET_QUEUE &&
      channelCounts.youtube >= MAX_TARGET_QUEUE
    ) {
      log(`✅ Cola objetivo (${MAX_TARGET_QUEUE}) alcanzada en todos los canales.`);
      break;
    }

    log(`Programando Slot #${item.index}: ${item.fecha} ${item.hora} (${item.titulo})...`);
    const itemDay = toCstDay(item.dueAt);
    const itemDueMs = Date.parse(item.dueAt);

    let itemImgPath = path.join(__dirname, 'crm_assets', item.crmAsset);
    if (!fs.existsSync(itemImgPath)) {
      itemImgPath = path.join(__dirname, 'images', item.crmAsset);
    }
    const itemImgUrl = await uploadToPublicCDN(itemImgPath);
    if (!item.publicaciones) item.publicaciones = {};

    // IG (solo si canal tiene cupo < MAX_TARGET_QUEUE, fuera de cooldown y máximo 1 post/día)
    if (!item.publicaciones.instagram && channelCounts.instagram < MAX_TARGET_QUEUE) {
      if (isIgInCooldown(itemDueMs) || igScheduledDays.has(itemDay)) {
        log(`  ⏸️ IG omitido (${isIgInCooldown(itemDueMs) ? 'cooldown antispam hasta ' + config.instagramCooldownUntil : 'tope 1/día en ' + itemDay})`);
      } else {
        try {
          const igRes = await callBufferTool('create_post', {
            channelId: channels.instagram,
            mode: 'customScheduled',
            dueAt: item.dueAt,
            schedulingType: 'automatic',
            text: sanitizeForInstagram(appendGrowthFooter(item.postCopy, item.index)),
            assets: [{ image: { url: itemImgUrl } }],
            metadata: { instagram: { type: 'post', shouldShareToFeed: true } }
          });
          item.publicaciones.instagram = igRes.id;
          igScheduledDays.add(itemDay);
          channelCounts.instagram++;
          log(`  IG -> ${igRes.id}`);
        } catch (e) {
          log(`  IG Error: ${e.message}`);
        }
      }
    }

    // FB (solo si canal tiene cupo < MAX_TARGET_QUEUE)
    if (!item.publicaciones.facebook && channelCounts.facebook < MAX_TARGET_QUEUE) {
      try {
        const fbRes = await callBufferTool('create_post', {
          channelId: channels.facebook,
          mode: 'customScheduled',
          dueAt: item.dueAt,
          schedulingType: 'automatic',
          text: appendGrowthFooter(item.postCopy, item.index),
          assets: [{ image: { url: itemImgUrl } }],
          metadata: { facebook: { type: 'post' } }
        });
        item.publicaciones.facebook = fbRes.id;
        channelCounts.facebook++;
        log(`  FB -> ${fbRes.id}`);
      } catch (e) {
        log(`  FB Error: ${e.message}`);
      }
    }

    // YT Direct API (solo si configurado, cupo < MAX_TARGET_QUEUE, máx 2/corrida y 1 Short/día)
    if (ytConfigured && !item.publicaciones.youtube && channelCounts.youtube < MAX_TARGET_QUEUE && ytUploadedThisRun < 2) {
      if (ytScheduledDays.has(itemDay)) {
        log(`  ⏸️ YT omitido (ya existe 1 Short programado para ${itemDay})`);
      } else {
        try {
          const videosDir = path.join(__dirname, 'videos');
          const assetsDir = path.join(__dirname, 'assets');
          if (!fs.existsSync(videosDir)) fs.mkdirSync(videosDir, { recursive: true });
          if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });
          const vidPath = path.join(videosDir, `slot_${item.index}.mp4`);
          const musicPath = path.join(assetsDir, `music_${item.index}.mp3`);
          generateUniqueTechTrack(item.index + 800, musicPath, 14);

          try {
            execSync(`"${ffmpeg}" -y -i "${itemImgPath}" -i "${musicPath}" -vf "scale=1200:2133:force_original_aspect_ratio=increase,crop=1200:2133,zoompan=z='min(zoom+0.0012,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=360:s=1080x1920:fps=30,setsar=1,format=yuv420p" -c:v libx264 -preset fast -crf 20 -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -shortest -t 12 "${vidPath}"`, { stdio: 'ignore' });
          } catch (kbErr) {
            log(`  ⚠️ Fallback estático YT para slot #${item.index} (${kbErr.message})`);
            execSync(`"${ffmpeg}" -y -loop 1 -i "${itemImgPath}" -i "${musicPath}" -c:v libx264 -t 12 -vf "scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920" -pix_fmt yuv420p -c:a aac -b:a 192k -movflags +faststart -t 12 "${vidPath}"`, { stdio: 'ignore' });
          }

          const ytRes = await uploadYouTubeShort({
            brandKey: 'LEADCRACKS',
            videoPath: vidPath,
            title: `${item.titulo.slice(0, 72)} | LeadCracks #Shorts`,
            description: `${appendGrowthFooter(item.postCopy, item.index)}\n#Shorts #YouTubeShorts`,
            tags: ['LeadCracks', 'CRM', 'VentasB2B', 'Shorts'],
            categoryId: '28',
            publishAt: item.dueAt,
            madeForKids: false
          });
          item.publicaciones.youtube = ytRes.id;
          item.publicaciones.youtubeUrl = ytRes.url;
          ytScheduledDays.add(itemDay);
          channelCounts.youtube++;
          ytUploadedThisRun++;
          log(`  YT Direct API -> ${ytRes.url} (${ytRes.privacyStatus})`);
        } catch (e) {
          log(`  YT Direct API Error: ${e.message}`);
        }
      }
    }

    // Marcar como PROGRAMADO_EN_BUFFER si FB quedó programado e IG quedó asignado o en cooldown/tope diario
    const igHandled = Boolean(item.publicaciones.instagram) || isIgInCooldown(itemDueMs) || igScheduledDays.has(itemDay);
    if (item.publicaciones.facebook && igHandled) {
      item.status = 'PROGRAMADO_EN_BUFFER';
      item.publicaciones.scheduledDueAt = item.dueAt;
    } else {
      item.status = 'PARCIALMENTE_PROGRAMADO';
    }
  }

  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
  log(`🎉 Recarga completada exitosamente.`);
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
  const futurePending = catalog.filter(p => p.status === 'PENDIENTE' && p.dueAt && Date.parse(p.dueAt) > minLeadMs);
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
    { hora: '10:30', turno: 'Mañana (10:30 AM)' },
    { hora: '18:30', turno: 'Tarde (06:30 PM)' }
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
        formato: tpl.formato,
        titulo: tpl.titulo,
        topBadge: tpl.topBadge,
        headline: tpl.headline,
        subheadline: tpl.subheadline,
        badge: tpl.badge,
        crmAsset: tpl.crmAsset,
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

module.exports = { autoDispatch, appendGrowthFooter };

if (require.main === module) {
  autoDispatch().catch(err => {
    console.error('[CRITICAL DISPATCHER ERROR]', err);
  });
}
