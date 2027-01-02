const fs = require('fs');
const path = require('path');
const {
  config,
  produceCatalogItemMedia,
  uploadToPublicCDN,
  deployAllFirebaseCdn,
  sanitizeForInstagram
} = require('./pipeline-utils');
const { isYouTubeDirectConfigured, uploadYouTubeShort } = require('../youtube-direct-uploader');

async function callBufferTool(toolName, toolArgs = {}) {
  const token = process.env.BUFFER_TOKEN_LEADCRACKS || process.env.BUFFER_TOKEN || config.buffer.token;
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
  if (data.error) throw new Error(JSON.stringify(data.error));
  const contentText = data.result && data.result.content && data.result.content[0] && data.result.content[0].text;
  if (data.result && data.result.isError) {
    throw new Error(contentText || JSON.stringify(data.result));
  }
  if (!contentText) return data.result || data;
  const parsed = JSON.parse(contentText);
  if (parsed && parsed.error) {
    const errMsg = typeof parsed.error === 'object' ? JSON.stringify(parsed.error) : parsed.error;
    throw new Error(errMsg);
  }
  return parsed;
}

async function scheduleCloudBatch(maxToSchedule = 6) {
  const catalogPath = path.join(__dirname, 'catalogo_posts.json');
  const catalog = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));

  const now = new Date();
  const itemsToProcess = catalog
    .filter(
      i =>
        (i.status === 'PENDIENTE' ||
          (i.status === 'PROGRAMADO_EN_BUFFER' && config.buffer.channels.youtube && !i.publicaciones?.youtube) ||
          (i.status === 'PROGRAMADO_EN_BUFFER' && config.buffer.channels.instagram && !i.publicaciones?.instagram)) &&
        new Date(i.dueAt) > now
    )
    .slice(0, maxToSchedule);

  if (itemsToProcess.length === 0) {
    console.log('No hay ítems futuros pendientes por programar.');
    return;
  }

  // 1. Renderizar todos los activos y copiarlos a public_cdn/leadcracks/
  const prepared = [];
  for (const item of itemsToProcess) {
    const media = await produceCatalogItemMedia(item);
    const isReel = media.type === 'video';
    const publicPrimaryUrl = await uploadToPublicCDN(media.localPath, true);
    const publicVideoUrl = isReel
      ? publicPrimaryUrl
      : await uploadToPublicCDN(media.videoPathForYouTube, true);
    prepared.push({ item, media, isReel, publicPrimaryUrl, publicVideoUrl });
  }

  // 2. Desplegar todo el lote a Google Firebase Hosting CDN Permanente en una sola operación
  deployAllFirebaseCdn();

  // 3. Programar en Buffer con las URLs permanentes de Firebase CDN
  for (const { item, media, isReel, publicPrimaryUrl, publicVideoUrl } of prepared) {
    console.log(`\n======================================================`);
    console.log(`PROGRAMANDO EN BUFFER LEADCRACKS #${item.index}: ${item.titulo}`);
    console.log(`Pilar: ${item.pilar} | Formato: ${item.formato}`);
    console.log(`Fecha/Hora en la nube (Firebase CDN Permanente): ${item.dueAt}`);
    console.log(`URL Permanente: ${publicPrimaryUrl}`);
    console.log(`======================================================`);

    const fbAssetsPayload = isReel
      ? [{ video: { url: publicPrimaryUrl } }]
      : [{ image: { url: publicPrimaryUrl } }];

    let fbId = item.publicaciones?.facebook || null;
    if (config.buffer.channels.facebook && !fbId) {
      try {
        const fbRes = await callBufferTool('create_post', {
          channelId: config.buffer.channels.facebook,
          mode: 'customScheduled',
          dueAt: item.dueAt,
          schedulingType: 'automatic',
          text: item.postCopy,
          assets: fbAssetsPayload,
          metadata: {
            facebook: {
              type: isReel ? 'reel' : 'post'
            }
          }
        });
        fbId = fbRes.id;
        console.log(`✅ Programado en Facebook (${isReel ? 'Reel' : 'Post Imagen'}) para ${item.dueAt} -> ID: ${fbId}`);
      } catch (err) {
        console.error(`⚠️ Error al programar en Facebook: ${err.message}`);
      }
    }

    let ytId = item.publicaciones?.youtube || null;
    let ytUrl = item.publicaciones?.youtubeUrl || null;
    if (config.buffer.channels.youtube && !ytId) {
      if (!isYouTubeDirectConfigured('LEADCRACKS')) {
        console.log('⏭️ YouTube Direct API pendiente de secretos (YOUTUBE_REFRESH_TOKEN_LEADCRACKS); omitiendo sin llamar a Buffer Free.');
      } else {
        try {
          const ytLocalPath = isReel ? media.localPath : media.videoPathForYouTube;
          const ytRes = await uploadYouTubeShort({
            brandKey: 'LEADCRACKS',
            videoPath: ytLocalPath,
            videoUrl: publicVideoUrl,
            title: `${item.titulo.slice(0, 72)} | LeadCracks #Shorts`,
            description: `${item.postCopy}\n#Shorts #YouTubeShorts`,
            tags: ['LeadCracks', 'CRM', 'VentasB2B', 'Shorts'],
            categoryId: '28',
            publishAt: item.dueAt,
            madeForKids: false
          });
          ytId = ytRes.id;
          ytUrl = ytRes.url;
          console.log(`✅ Programado en YouTube Short Direct API para ${item.dueAt} -> ${ytUrl}`);
        } catch (err) {
          console.error(`⚠️ Error al programar en YouTube Short Direct API: ${err.message}`);
        }
      }
    }

    let igId = item.publicaciones?.instagram || null;
    if (config.buffer.channels.instagram && !igId) {
      try {
        const igRes = await callBufferTool('create_post', {
          channelId: config.buffer.channels.instagram,
          mode: 'customScheduled',
          dueAt: item.dueAt,
          schedulingType: 'automatic',
          text: sanitizeForInstagram(item.postCopy),
          assets: fbAssetsPayload,
          metadata: {
            instagram: {
              type: isReel ? 'reel' : 'post',
              shouldShareToFeed: true
            }
          }
        });
        igId = igRes.id;
        console.log(`✅ Programado en Instagram (${isReel ? 'Reel' : 'Post Imagen'}) para ${item.dueAt} -> ID: ${igId}`);
      } catch (err) {
        console.error(`⚠️ Error al programar en Instagram: ${err.message}`);
      }
    }

    if (fbId || ytId || igId) {
      item.status = 'PROGRAMADO_EN_BUFFER';
      item.publicaciones = {
        facebook: fbId,
        youtube: ytId,
        youtubeUrl: ytUrl,
        instagram: igId,
        mediaType: media.type,
        mediaUrl: publicPrimaryUrl,
        youtubeVideoUrl: publicVideoUrl,
        programadoPara: item.dueAt
      };
      fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');

      const mdPath = path.join(__dirname, 'TABLA_CONTROL_EDITORIAL.md');
      if (fs.existsSync(mdPath)) {
        let md = fs.readFileSync(mdPath, 'utf8');
        const regex = new RegExp(`(\\|\\s*${item.index}\\s*\\|[\\s\\S]*?\\|\\s*)⏳\\s*Pendiente(\\s*\\|)`, 'i');
        md = md.replace(regex, `$1☁️ **PROGRAMADO CLOUD (${item.turno})**$2`);
        fs.writeFileSync(mdPath, md, 'utf8');
      }
    }
  }
}

if (require.main === module) {
  const count = parseInt(process.argv[2] || '6', 10);
  scheduleCloudBatch(count).catch(console.error);
}

module.exports = { scheduleCloudBatch, callBufferTool };
