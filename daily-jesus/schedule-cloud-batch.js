const fs = require('fs');
const path = require('path');
const {
  config,
  getOrGenerateRawImage,
  applySubtleWatermark,
  renderStaticMeditationReel,
  uploadToPublicCDN
} = require('./pipeline-utils');

async function callBufferTool(toolName, toolArgs = {}) {
  const token = process.env.BUFFER_TOKEN_DAILY_JESUS || process.env.BUFFER_TOKEN || config.buffer.token;
  const orgId = config.buffer.organizationId;
  const mcpUrl = config.buffer.mcpUrl || 'https://mcp.buffer.com/mcp';

  const args = { organizationId: orgId, ...toolArgs };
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
        name: toolName,
        arguments: args
      }
    })
  });

  const txt = await res.text();
  if (!res.ok) {
    throw new Error(`Buffer HTTP ${res.status}: ${txt.slice(0, 300)}`);
  }
  const sseMatch = txt.match(/data:\s*(\{.*\})/);
  let data;
  try {
    data = JSON.parse(sseMatch ? sseMatch[1] : txt);
  } catch (e) {
    throw new Error(`Buffer respuesta no JSON (${toolName}): ${txt.slice(0, 300)}`);
  }
  if (data.error) {
    throw new Error(`Buffer JSON-RPC error (${toolName}): ${JSON.stringify(data.error)}`);
  }
  const contentText = data.result && data.result.content && data.result.content[0] && data.result.content[0].text;
  if (data.result && data.result.isError) {
    throw new Error(`Buffer MCP error (${toolName}): ${contentText || JSON.stringify(data.result)}`);
  }
  if (!contentText) return data.result || data;
  const parsed = JSON.parse(contentText);
  if (parsed && parsed.error) {
    throw new Error(`Buffer tool error (${toolName}): ${typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error)}`);
  }
  return parsed;
}

async function callBufferPost(toolArgs) {
  return callBufferTool('create_post', toolArgs);
}

function buildDevotionalGrowthCopy(baseCopy, slotIndex = 0) {
  const text = String(baseCopy || '').trim();
  const extraTags = '#Reels #ChristianReels #ReelsCatolicos';
  if (/comp[aá]rtelo|share with/i.test(text) && /s[ií]guenos|follow/i.test(text)) {
    return `${text} ${extraTags}`.trim();
  }

  const variants = [
    '🙏 Comenta «AMÉN» si recibes esta palabra hoy • Comment "AMEN" • Comente "AMÉM"\n🤍 Compártelo con alguien que necesite paz hoy • Share with someone who needs peace\n✨ Síguenos en Daily Jesus para tu bendición diaria • Follow for your daily blessing',
    '🙏 Escribe «AMÉN» abajo y pon tu intención en manos de Dios • Type "AMEN" • Escreva "AMÉM"\n🤍 Envíale este mensaje a un ser querido hoy • Send this blessing to someone you love\n✨ Síguenos en Daily Jesus para caminar con fe cada día • Follow for daily faith',
    '🙏 Comenta «AMÉN» para agradecer por este día • Comment "AMEN" • Comente "AMÉM"\n🤍 Comparte esta luz con alguien que hoy necesite fuerza • Share this light today\n✨ Síguenos en Daily Jesus para tu momento diario de paz • Follow for daily peace'
  ];
  const block = variants[Math.abs(Number(slotIndex) || 0) % variants.length];
  const hashMatch = text.match(/(?:\r?\n)+(#\S+[\s\S]*)$/);
  if (hashMatch) {
    const before = text.slice(0, hashMatch.index).trimEnd();
    const hashtags = hashMatch[1].trim();
    return `${before}\n\n${block}\n\n${hashtags} ${extraTags}`.trim();
  }
  return `${text}\n\n${block} ${extraTags}`.trim();
}

function ensureFutureDailyJesusDates(catalog, catalogPath) {
  const nowMs = Date.now();
  const cutoffMs = nowMs - 60 * 60 * 1000;
  const activePending = catalog.filter(i => i.status === 'PENDIENTE' && new Date(i.dueAt).getTime() >= cutoffMs);
  if (activePending.length > 0) return;

  let toReschedule = catalog.filter(i => i.status === 'PENDIENTE');
  if (toReschedule.length === 0) {
    console.log('♻️ Reiniciando ciclo completo de 180 oficios en Daily Jesus...');
    catalog.forEach(i => { i.status = 'PENDIENTE'; });
    toReschedule = [...catalog];
  }

  const slotTimes = ['07:30', '11:00', '14:00', '17:30', '20:30'];
  const cstParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date(nowMs));
  const map = Object.fromEntries(cstParts.map(p => [p.type, p.value]));
  let baseUtc = Date.UTC(Number(map.year), Number(map.month) - 1, Number(map.day));

  let cursor = 0;
  let dayOffset = 0;
  while (cursor < toReschedule.length && dayOffset < 120) {
    const ymd = new Date(baseUtc + dayOffset * 86400000).toISOString().slice(0, 10);
    for (const t of slotTimes) {
      if (cursor >= toReschedule.length) break;
      const dueIso = `${ymd}T${t}:00-06:00`;
      if (new Date(dueIso).getTime() <= nowMs + 10 * 60 * 1000) continue;
      toReschedule[cursor].dueAt = dueIso;
      toReschedule[cursor].fecha = ymd;
      cursor++;
    }
    dayOffset++;
  }
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
  console.log(`🗓️ Calendario Daily Jesus reactivado: ${cursor} oficios reprogramados a fechas futuras (CST).`);
}

async function scheduleCloudBatch(maxToSchedule = 5) {
  const catalogPath = path.join(__dirname, 'catalogo_oficios.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  ensureFutureDailyJesusDates(catalog, catalogPath);
  const imgDir = path.join(__dirname, 'images');
  const videoDir = path.join(__dirname, 'videos');
  if (!fs.existsSync(imgDir)) fs.mkdirSync(imgDir, { recursive: true });
  if (!fs.existsSync(videoDir)) fs.mkdirSync(videoDir, { recursive: true });

  // Verificar cola actual en Buffer para respetar tope gratuito y evitar duplicados
  let existingScheduled = 0;
  try {
    const q = await callBufferTool('list_posts', { status: ['scheduled'], first: 20 });
    existingScheduled = (q && q.edges ? q.edges : []).length;
    if (existingScheduled >= 8) {
      console.log(`✅ Cola Daily Jesus saludable (${existingScheduled} posts en Buffer). Omitiendo.`);
      return;
    }
  } catch (err) {
    console.warn(`⚠️ No se pudo consultar cola previa en Buffer (${err.message}); continuando...`);
  }

  const maxSlotsAllowed = Math.max(1, Math.min(maxToSchedule, Math.floor((8 - existingScheduled) / 2) || 1));

  // Uguu conserva los videos solo 3 horas: si se programa con días de anticipación, el enlace caduca
  // antes de la hora de publicación y Buffer falla con "media URL not publicly accessible".
  // Por eso solo se procesan items cuya hora ya llegó o vence en las próximas 2 horas.
  const MAX_LEAD_MS = 2 * 60 * 60 * 1000;
  const cutoffMs = Date.now() - 60 * 60 * 1000;
  const pendingItems = catalog
    .filter(i => i.status === 'PENDIENTE' && new Date(i.dueAt).getTime() >= cutoffMs)
    .sort((a, b) => new Date(a.dueAt) - new Date(b.dueAt))
    .slice(0, maxSlotsAllowed);
  if (pendingItems.length === 0) {
    console.log('No hay items pendientes en el catálogo.');
    return;
  }

  const now = new Date();

  for (const item of pendingItems) {
    console.log(`\n======================================================`);
    console.log(`PROCESANDO REEL #${item.index}: ${item.oficio}`);
    console.log(`Turno: ${item.turno} | Fecha programada: ${item.dueAt}`);
    console.log(`Música de Templo: ${item.musicaTemplo}`);
    console.log(`======================================================`);

    const rawImgPath = path.join(imgDir, `raw_slot_${item.index}.png`);
    const finalImgPath = path.join(imgDir, `daily_jesus_${item.index}.jpg`);
    const finalReelPath = path.join(videoDir, `reel_daily_jesus_${item.index}.mp4`);

    if (!fs.existsSync(rawImgPath)) {
      try {
        await getOrGenerateRawImage(item, rawImgPath);
      } catch (err) {
        // Un fallo de imagen no debe abortar todo el lote: se omite este slot y se reintenta en la siguiente ejecución.
        console.error(`❌ Slot #${item.index} omitido: ${err.message}`);
        continue;
      }
    }
    if (!fs.existsSync(finalImgPath)) {
      console.log(`Aplicando marca de agua sutil Daily Jesus a #${item.index}...`);
      applySubtleWatermark(rawImgPath, finalImgPath);
    }
    if (!fs.existsSync(finalReelPath)) {
      console.log(`Renderizando video 9:16 y audio sagrado 432Hz para #${item.index}...`);
      renderStaticMeditationReel(rawImgPath, finalReelPath, 12, item.index);
    }

    const publicVideoUrl = await uploadToPublicCDN(finalReelPath);
    const isPermanent = /firebasestorage\.googleapis\.com/.test(publicVideoUrl);
    if (!isPermanent && new Date(item.dueAt).getTime() - Date.now() > MAX_LEAD_MS) {
      console.error(`❌ Slot #${item.index} omitido: solo hay host temporal y la hora de publicación está a más de 2 h.`);
      continue;
    }
    const reelCopy = buildDevotionalGrowthCopy(item.postCopy, item.index);

    // Evaluar si es publicación inmediata o programada a futuro
    const targetDate = new Date(item.dueAt);
    const diffMinutes = process.env.FORCE_NOW === '1' ? -1 : (targetDate.getTime() - Date.now()) / (1000 * 60);

    let mode = 'customScheduled';
    let scheduleTime = item.dueAt;

    if (diffMinutes < 5) {
      // Si la fecha ya pasó o está a menos de 5 minutos, publicar inmediatamente
      mode = 'shareNow';
      scheduleTime = null;
      console.log(`⚡ Modo: INMEDIATO (shareNow) para no demorar la entrega.`);
    } else {
      console.log(`📅 Modo: PROGRAMADO en la nube (${item.dueAt})`);
    }

    let limitReached = false;
    let igId = null;
    try {
      const igPayload = {
        channelId: config.buffer.channels.instagram,
        mode: mode,
        schedulingType: 'automatic',
        text: reelCopy,
        assets: [{ video: { url: publicVideoUrl } }],
        metadata: {
          instagram: {
            type: 'reel',
            shouldShareToFeed: true
          }
        }
      };
      if (mode === 'customScheduled') {
        igPayload.dueAt = scheduleTime;
      }
      const igRes = await callBufferPost(igPayload);
      igId = igRes.id;
      console.log(`✅ Instagram Reel procesado con éxito [${mode}] -> ID: ${igId}`);
    } catch (err) {
      console.error(`⚠️ Error al procesar Instagram: ${err.message}`);
      if (/limit reached/i.test(err.message)) limitReached = true;
    }

    let fbId = null;
    try {
      const fbPayload = {
        channelId: config.buffer.channels.facebook,
        mode: mode,
        schedulingType: 'automatic',
        text: reelCopy,
        assets: [{ video: { url: publicVideoUrl } }],
        metadata: {
          facebook: {
            type: 'reel'
          }
        }
      };
      if (mode === 'customScheduled') {
        fbPayload.dueAt = scheduleTime;
      }
      const fbRes = await callBufferPost(fbPayload);
      fbId = fbRes.id;
      console.log(`✅ Facebook Reel procesado con éxito [${mode}] -> ID: ${fbId}`);
    } catch (err) {
      console.error(`⚠️ Error al procesar Facebook: ${err.message}`);
      if (/limit reached/i.test(err.message)) limitReached = true;
    }

    if (igId || fbId) {
      item.status = mode === 'shareNow' ? 'PUBLICADO' : 'PROGRAMADO_EN_BUFFER';
      item.publicaciones = {
        instagram: igId,
        facebook: fbId,
        videoUrl: publicVideoUrl,
        programadoPara: item.dueAt,
        modo: mode,
        fechaEjecucion: new Date().toISOString()
      };
      fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');

      const mdPath = path.join(__dirname, 'TABLA_CONTROL_EDITORIAL.md');
      if (fs.existsSync(mdPath)) {
        let md = fs.readFileSync(mdPath, 'utf8');
        const regex = new RegExp(`(\\|\\s*${item.index}\\s*\\|[\\s\\S]*?\\|\\s*)⏳\\s*Pendiente(\\s*\\|)`, 'i');
        const badge = mode === 'shareNow' ? '🟢 **PUBLICADO**' : `☁️ **PROGRAMADO CLOUD (${item.turno})**`;
        md = md.replace(regex, `$1${badge}$2`);
        fs.writeFileSync(mdPath, md, 'utf8');
      }
    } else {
      console.error(`❌ Falló la programación del slot #${item.index} en ambas redes.`);
      if (limitReached) {
        console.error('⛔ Límite de posts programados de Buffer alcanzado: se detiene el lote. Se reanuda cuando se publiquen los anteriores.');
        break;
      }
    }
  }
}

const count = parseInt(process.argv[2] || '5', 10);
scheduleCloudBatch(count).catch(console.error);
