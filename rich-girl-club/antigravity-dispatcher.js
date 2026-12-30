const fs = require('fs');
const path = require('path');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));
const schedulePath = path.join(__dirname, 'cloud_schedule.json');

async function uploadScheduleToFirebase(scheduleData) {
  const bucket = 'inmueblex-3e5e3.firebasestorage.app';
  const objectPath = 'rich-girl-club/cloud_schedule.json';
  const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`;

  const res = await fetch(uploadUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(scheduleData, null, 2)
  });

  if (!res.ok) {
    const txt = await res.text();
    console.warn('⚠️ No se pudo sincronizar el schedule en Firebase:', txt);
  } else {
    console.log('☁️ Base de datos en la nube sincronizada exitosamente en Firebase Storage.');
  }
}

async function callBuffer(method, args) {
  args.organizationId = config.buffer.organizationId;
  const res = await fetch(config.buffer.mcpUrl, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + (process.env.BUFFER_TOKEN_RICH_GIRL || process.env.BUFFER_TOKEN || config.buffer.token),
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: Date.now(),
      method: 'tools/call',
      params: { name: method, arguments: args }
    })
  });
  const txt = await res.text();
  if (!res.ok) {
    throw new Error(`Buffer HTTP ${res.status}: ${txt.slice(0, 300)}`);
  }
  const sseMatch = txt.match(/data:\s*(\{.*\})/);
  const data = JSON.parse(sseMatch ? sseMatch[1] : txt);
  if (data.error) throw new Error(JSON.stringify(data.error));
  const text = data.result?.content?.[0]?.text;
  if (data.result?.isError) {
    throw new Error(text || JSON.stringify(data.result));
  }
  if (text) {
    if (text.startsWith('MCP error')) {
      throw new Error(text);
    }
    const parsed = JSON.parse(text);
    if (parsed && parsed.error) {
      throw new Error(typeof parsed.error === 'object' ? JSON.stringify(parsed.error) : parsed.error);
    }
    return parsed;
  }
  return data;
}

async function dispatchReel(item, mode = 'shareNow') {
  console.log(`\n🚀 [DISPATCH] Disparando Reel #${item.index} (${item.id}): "${item.h1}"...`);
  console.log(`📹 Video CDN: ${item.videoUrl}`);
  console.log(`⏰ Modo de emisión a Buffer: ${mode} (sin saturar cola)`);

  const channels = ['instagram', 'facebook', 'tiktok'];
  const postResults = {};

  for (const ch of channels) {
    const channelId = config.buffer.channels[ch];
    if (!channelId) continue;

    const metadata = {};
    if (ch === 'instagram') metadata.instagram = { type: 'reel', shouldShareToFeed: true };
    if (ch === 'facebook') metadata.facebook = { type: 'reel' };
    if (ch === 'tiktok') metadata.tiktok = { isAiGenerated: false };

    try {
      console.log(`  📤 Emitiendo a ${ch.toUpperCase()}...`);
      const res = await callBuffer('create_post', {
        channelId: channelId,
        schedulingType: 'automatic',
        mode: mode,
        text: item.caption,
        assets: [{ video: { url: item.videoUrl } }],
        metadata: metadata
      });

      const postId = res.id || 'OK';
      postResults[ch] = postId;
      console.log(`  ✅ Éxito en ${ch}: Post ID ${postId}`);
    } catch(err) {
      console.error(`  ❌ Error en ${ch}:`, err.message);
      postResults[ch] = `ERROR: ${err.message}`;
    }
  }

  item.status = 'dispatched';
  item.dispatchedAt = new Date().toISOString();
  item.bufferPostIds = postResults;

  return item;
}

async function checkAndFire() {
  if (!fs.existsSync(schedulePath)) {
    console.error('No se encontró el archivo cloud_schedule.json.');
    process.exit(1);
  }

  const schedule = JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
  const now = new Date();
  console.log(`🔍 [ANTIGRAVITY SCHEDULER] Verificando cola en la nube. Hora actual: ${now.toISOString()}`);

  const dueItems = schedule.items.filter(item => {
    return item.status === 'pending' && new Date(item.scheduledAt) <= now;
  });

  if (dueItems.length === 0) {
    const nextItem = schedule.items.find(item => item.status === 'pending');
    if (nextItem) {
      const diffMinutes = Math.round((new Date(nextItem.scheduledAt) - now) / 60000);
      console.log(`⏳ No hay publicaciones vencidas en este minuto.`);
      console.log(`👉 Próxima publicación: Reel #${nextItem.index} (${nextItem.id}) programada para ${nextItem.scheduledAt} (en ~${diffMinutes} minutos).`);
    } else {
      console.log(`🎉 ¡Todos los 40 contenidos han sido disparados exitosamente!`);
    }
    return;
  }

  console.log(`🔥 Se encontraron ${dueItems.length} publicaciones listas; despachando máximo 1 por ciclo para proteger límites de API.`);
  await dispatchReel(dueItems[0], 'shareNow');
  if (dueItems.length > 1) {
    console.log(`⏳ Quedan ${dueItems.length - 1} Reel(s) pendientes para los siguientes ciclos programados.`);
  }

  schedule.updatedAt = new Date().toISOString();
  fs.writeFileSync(schedulePath, JSON.stringify(schedule, null, 2), 'utf8');
  await uploadScheduleToFirebase(schedule);
}

async function fireNext() {
  const schedule = JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
  const nextItem = schedule.items.find(item => item.status === 'pending');

  if (!nextItem) {
    console.log('No quedan reels pendientes en el catálogo.');
    return;
  }

  await dispatchReel(nextItem, 'shareNow');
  schedule.updatedAt = new Date().toISOString();
  fs.writeFileSync(schedulePath, JSON.stringify(schedule, null, 2), 'utf8');
  await uploadScheduleToFirebase(schedule);
}

function showStatus() {
  const schedule = JSON.parse(fs.readFileSync(schedulePath, 'utf8'));
  const dispatched = schedule.items.filter(i => i.status === 'dispatched');
  const pending = schedule.items.filter(i => i.status === 'pending');
  const nextItem = pending[0];

  console.log('====================================================');
  console.log('🌸 ANTIGRAVITY CLOUD SCHEDULER — ESTADO DE LA COLA');
  console.log('====================================================');
  console.log(`Total de Reels: ${schedule.totalReels}`);
  console.log(`Disparados:     ${dispatched.length}`);
  console.log(`Pendientes:     ${pending.length}`);
  console.log(`Intervalo:      Cada ${schedule.intervalMinutes} minutos`);
  if (nextItem) {
    console.log(`\n👉 Siguiente en turno:`);
    console.log(`   Reel #${nextItem.index} (${nextItem.id}): ${nextItem.pillar}`);
    console.log(`   Hook: "${nextItem.h1} ${nextItem.h2}"`);
    console.log(`   Programado: ${nextItem.scheduledAt}`);
  }
  console.log('====================================================');
}

async function main() {
  const arg = process.argv[2] || '--status';
  if (arg === '--check-and-fire') {
    await checkAndFire();
  } else if (arg === '--fire-next') {
    await fireNext();
  } else if (arg === '--status') {
    showStatus();
  } else {
    console.log('Uso: node antigravity-dispatcher.js [--check-and-fire | --fire-next | --status]');
  }
}

main().catch(err => {
  console.error('Error en dispatcher:', err);
  process.exit(1);
});
