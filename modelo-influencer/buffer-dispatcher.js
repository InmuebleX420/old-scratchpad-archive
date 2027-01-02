/**
 * Despachador Automatizado de Buffer para Cami Ferrari (@soycamiferrari)
 * Canales activos:
 * - Instagram: soycamiferrari (6b03a4f18541f09ecb6ed701)
 * - TikTok: soycamiferrari (6b03a64f8541f09ecb6ee123)
 * - Facebook: Cami Ferrari (6b03a62c8541f09ecb6ee031)
 */

const fs = require('fs');
const path = require('path');
const { uploadToPublicCDN } = require('../pipeline-utils');

const configPath = path.join(__dirname, 'brand-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

async function callBuffer(toolName, args = {}) {
  const token = process.env.BUFFER_TOKEN_CAMI || process.env.BUFFER_TOKEN || config.buffer.token;
  const orgId = config.buffer.organizationId;
  const mcpUrl = config.buffer.mcpUrl || 'https://mcp.buffer.com/mcp';

  if (toolName === 'create_post') {
    args.organizationId = orgId;
  }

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
  const parsed = data.result ? JSON.parse(data.result.content[0].text) : data;
  if (data.result?.isError || parsed.error) {
    throw new Error(parsed.error || JSON.stringify(parsed));
  }
  return parsed;
}

/**
 * Consulta el estado y cantidad de posts en cola por canal
 */
async function auditQueue() {
  console.log('🔍 Auditando colas de Buffer para Cami Ferrari...');
  const orgId = config.buffer.organizationId;
  const channels = config.buffer.channels;
  const status = {};

  for (const [service, chId] of Object.entries(channels)) {
    try {
      const res = await callBuffer('list_posts', {
        organizationId: orgId,
        channelIds: [chId],
        status: ['scheduled'],
        first: 10
      });
      const count = res.edges ? res.edges.length : 0;
      status[service] = { channelId: chId, queuedPosts: count };
      console.log(`- [${service.toUpperCase()}] ID: ${chId} -> ${count} publicaciones programadas en cola`);
    } catch (e) {
      console.error(`Error consultando canal ${service}:`, e.message);
      status[service] = { channelId: chId, error: e.message };
    }
  }
  return status;
}

/**
 * Publica o programa un Reel en Instagram, TikTok y Facebook
 * @param {Object} options
 * @param {string} options.videoLocalPath - Ruta del archivo .mp4 local
 * @param {string} options.copyText - Texto / caption con hashtags
 * @param {string} [options.dueAt] - Fecha ISO para programar (si no se pasa, publica en la siguiente cola disponible)
 * @param {'addToQueue'|'customScheduled'} [options.mode='addToQueue']
 */
async function dispatchReel({ videoLocalPath, copyText, dueAt, mode = 'addToQueue' }) {
  console.log(`\n🚀 Subiendo video a CDN permanente para Buffer: ${path.basename(videoLocalPath)}...`);
  const publicVideoUrl = await uploadToPublicCDN(videoLocalPath);
  console.log(`✅ URL CDN pública lista: ${publicVideoUrl}`);

  const channels = config.buffer.channels;
  const results = {};

  // 1. Instagram Reels
  if (channels.instagram) {
    console.log(`📲 Programando en Instagram (@soycamiferrari)...`);
    try {
      const postArgs = {
        channelId: channels.instagram,
        mode: dueAt ? 'customScheduled' : 'addToQueue',
        text: copyText,
        assets: [{ video: { url: publicVideoUrl } }],
        metadata: {
          instagram: {
            type: 'reel',
            shouldShareToFeed: true
          }
        }
      };
      if (dueAt) postArgs.dueAt = dueAt;

      const res = await callBuffer('create_post', postArgs);
      results.instagram = { success: true, id: res.id };
      console.log(`✅ Instagram Reel programado con éxito: ID ${res.id}`);
    } catch (e) {
      console.error(`❌ Error en Instagram:`, e.message);
      results.instagram = { success: false, error: e.message };
    }
  }

  // 2. TikTok
  if (channels.tiktok && config.tiktokEnabled !== false) {
    console.log(`🎵 Programando en TikTok (@soycamiferrari)...`);
    try {
      const postArgs = {
        channelId: channels.tiktok,
        mode: dueAt ? 'customScheduled' : 'addToQueue',
        text: copyText,
        assets: [{ video: { url: publicVideoUrl } }]
      };
      if (dueAt) postArgs.dueAt = dueAt;

      const res = await callBuffer('create_post', postArgs);
      results.tiktok = { success: true, id: res.id };
      console.log(`✅ TikTok Video programado con éxito: ID ${res.id}`);
    } catch (e) {
      console.error(`❌ Error en TikTok:`, e.message);
      results.tiktok = { success: false, error: e.message };
    }
  } else if (channels.tiktok && config.tiktokEnabled === false) {
    console.log(`⏸️ TikTok de Cami Ferrari detenido por estrategia (tiktokEnabled=false).`);
  }

  // 3. Facebook
  if (channels.facebook) {
    console.log(`📘 Programando en Facebook (Cami Ferrari)...`);
    try {
      const postArgs = {
        channelId: channels.facebook,
        mode: dueAt ? 'customScheduled' : 'addToQueue',
        text: copyText,
        assets: [{ video: { url: publicVideoUrl } }],
        metadata: {
          facebook: {
            type: 'reel'
          }
        }
      };
      if (dueAt) postArgs.dueAt = dueAt;

      const res = await callBuffer('create_post', postArgs);
      results.facebook = { success: true, id: res.id };
      console.log(`✅ Facebook Reel programado con éxito: ID ${res.id}`);
    } catch (e) {
      console.error(`❌ Error en Facebook:`, e.message);
      results.facebook = { success: false, error: e.message };
    }
  }

  return results;
}

module.exports = { auditQueue, dispatchReel, callBuffer };

if (require.main === module) {
  auditQueue();
}
