/**
 * Auto-Dispatcher Autónomo para Cami Ferrari (@soycamiferrari)
 * Ejecutado automáticamente por GitHub Actions o localmente.
 * 
 * Cadencia: 5 publicaciones diarias (08:00, 11:30, 14:30, 18:00, 21:30 CST).
 * 
 * Reglas de Producción:
 * 1. Todos los CTAs invitan a mandar MENSAJE DIRECTO (DM) para conversar.
 * 2. Nube propia: Videos alojados permanentemente en Google Cloud Firebase Storage.
 * 3. Cero repetición de música: Margen estricto de 10 videos (audio-rotator.js).
 * 4. Rotación de Etiqueta IA: En 1 de cada 3 publicaciones (33%) NO se envía la etiqueta de IA.
 * 5. Mantenimiento de cola: Mantiene entre 6 y 8 publicaciones de colchón en Buffer (sin rebasar el límite de 10 del plan free).
 */

const fs = require('fs');
const path = require('path');
const { createStaticReelVideo } = require('./build-cami-reel');
const { getNextTrack } = require('./audio-rotator');
const { getCaption } = require('./generate-captions');
const { callBuffer, auditQueue } = require('./buffer-dispatcher');
const { uploadToPublicCDN } = require('../pipeline-utils');

const configPath = path.join(__dirname, 'brand-config.json');
const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));

const matrixPath = path.join(__dirname, 'content-matrix.json');
const matrix = JSON.parse(fs.readFileSync(matrixPath, 'utf8'));

const catalogPath = path.join(__dirname, 'posts-catalog.json');

const apiKey = process.env.GEMINI_API_KEY || '';

const referencePath = path.resolve(__dirname, 'assets/cami_ferrari_reference.jpg');
const referenceBase64 = fs.readFileSync(referencePath).toString('base64');

const TOTAL_SLOTS_PER_DAY = 5;
const SLOT_HOURS = [8, 11.5, 14.5, 18, 21.5]; // CST hours
const SLOT_KEYS = ['early_morning', 'late_morning', 'midday', 'afternoon', 'night'];
const TARGET_QUEUE_COUNT = 8; // Máximo colchón seguro para plan gratuito de Buffer (límite 10)

function loadCatalog() {
  if (!fs.existsSync(catalogPath)) {
    return { lastIndex: 0, published: [] };
  }
  try {
    return JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
  } catch (e) {
    return { lastIndex: 0, published: [] };
  }
}

function saveCatalog(catalog) {
  fs.writeFileSync(catalogPath, JSON.stringify(catalog, null, 2), 'utf8');
}

/**
 * Obtiene la siguiente escena de la matriz de 5 slots diarios
 */
function getSceneForIndex(index) {
  const adjustedIndex = index > 0 ? index - 1 : 0;
  const dayIndex = Math.floor(adjustedIndex / TOTAL_SLOTS_PER_DAY) % matrix.days.length;
  const slotModulo = adjustedIndex % TOTAL_SLOTS_PER_DAY;
  const slotKey = SLOT_KEYS[slotModulo];
  const dayObj = matrix.days[dayIndex];
  const scene = dayObj[slotKey];

  return { day: dayObj.day, slotKey, scene };
}

/**
 * Genera la imagen vertical 9:16 con Nano Banana multirreferenciado
 * REGLA ESTRICTA 100% INDOORS & SELFIES:
 * - Formato: ÚNICAMENTE Handheld Selfie (POV íntimo en primera persona) o Mirror Selfie (cuerpo entero/3/4 frente al espejo).
 * - Ambientación: 100% INDOORS (recámara de lujo, vestidor con piso de madera y luces LED, baño de mármol, sillón lounge).
 * - PROHIBIDO: Cero fondos exteriores, cero ciudades nocturnas falsas, cero edificios CGI.
 * - Estilo: Sexy, sugerente, ligeramente erótica, silueta de reloj de arena, ojos de recámara seductores.
 */
async function generateSceneImage(scene, outPath) {
  const prompt = `
A vertical 9:16 authentic intimate smartphone selfie photo of the exact same woman in this reference photo (Cami Ferrari).
Identity features must match 100%: fair porcelain pale ivory skin with natural fine pores and realistic skin texture, sleek straight dark brown silky hair falling over her bare shoulders, dark well-defined natural brows, terracotta matte plump lips, captivating dark hazel-brown eyes.
Setting (STRICTLY INDOORS ONLY): ${scene.setting}. Completely authentic indoor home interior, warm ambient indoor shadows, soft warm lighting, ZERO outdoor elements, ZERO fake city skylines, ZERO green-screen look, 100% realistic luxury home environment.
Photo Composition & Style: Authentic intimate selfie (her arm visibly extended holding the smartphone, intimate close-up high-angle POV perspective, or authentic full-length mirror selfie posing with smartphone in hand). STRICTLY NEVER a distant third-person photo, NEVER a professional catalog shot. It MUST look like an intimate private selfie she took herself on her phone.
Outfit: ${scene.outfit}.
Pose & Expression: ${scene.pose}. Alluring captivating gaze with heavy-lidded eyes looking directly into the lens/reflection, full lips slightly parted in a confident sensual expression, radiant skin texture with realistic micro-pores.
Lighting & Camera: Warm sensual interior lighting, authentic modern smartphone camera (24mm, f/1.8), realistic natural depth of field, sharp foreground details, softly blurred cozy indoor background, zero CGI, zero 3D plastic look, 100% authentic real photo.
`.trim();

  console.log(`📸 Generando selfie 9:16 INDOORS seductora: ${scene.title}...`);

  async function callGenAI(pText) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash-image:generateContent?key=${apiKey}`;
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            role: 'user',
            parts: [
              { inlineData: { mimeType: 'image/jpeg', data: referenceBase64 } },
              { text: pText }
            ]
          }
        ],
        generationConfig: {
          responseModalities: ['TEXT', 'IMAGE'],
          imageConfig: { aspectRatio: '9:16' }
        }
      }),
      signal: AbortSignal.timeout(20000)
    });
    return await res.json();
  }

  function pickFromPoseBank() {
    const poseBankDir = path.resolve(__dirname, 'assets', 'pose-bank');
    let poseCandidates = fs.existsSync(poseBankDir)
      ? fs.readdirSync(poseBankDir)
          .filter(f => /\.(jpg|jpeg|png)$/i.test(f))
          .sort()
          .map(f => path.join(poseBankDir, f))
      : [];

    if (poseCandidates.length === 0) {
      const assetsDir = path.resolve(__dirname, 'assets');
      const curated = [
        'cami_indoor_dressing_room_lbd.jpg',
        'cami_sexy_mirror_selfie.jpg',
        'cami_sexy_red_dress_mirror.jpg',
        'cami_sultry_sexy_selfie.jpg',
        'cami_indoor_armchair_selfie.jpg'
      ];
      poseCandidates = curated.map(f => path.join(assetsDir, f)).filter(p => fs.existsSync(p));
    }

    if (poseCandidates.length === 0) {
      throw new Error('No hay fotos disponibles en el banco de poses de Cami Ferrari.');
    }

    // Rotación estricta sin repetir hasta agotar todo el banco
    const catalog = loadCatalog();
    const used = new Set(catalog.usedPoseFiles || []);
    let available = poseCandidates.filter(p => !used.has(path.basename(p)));
    if (available.length === 0) {
      catalog.usedPoseFiles = [];
      available = poseCandidates;
    }

    const chosen = available[0];
    const chosenName = path.basename(chosen);
    catalog.usedPoseFiles = [...(catalog.usedPoseFiles || []), chosenName];
    saveCatalog(catalog);

    fs.copyFileSync(chosen, outPath);
    console.log(`📸 Banco de Poses (${available.length}/${poseCandidates.length} disponibles): ${chosenName} -> ${path.basename(outPath)}`);
    return outPath;
  }

  let data;
  try {
    data = await callGenAI(prompt);
  } catch (err) {
    console.warn(`⚠️ Error de red en Gemini Imagen (${err.message}). Usando Banco de Poses...`);
    return pickFromPoseBank();
  }

  // Fallback si la escena toca algún filtro de seguridad o cuota gratuita agotada (402/429)
  if (!data.candidates?.[0]?.content?.parts?.some(p => p.inlineData)) {
    const reason = data.error ? `${data.error.code} ${data.error.status}: ${data.error.message}` : data.candidates?.[0]?.finishReason;
    console.warn(`⚠️ Aviso de filtro/API para "${scene.title}" (${reason}).`);
    if (data.error?.code === 402 || data.error?.code === 429 || data.error?.status === 'RESOURCE_EXHAUSTED') {
      console.warn('🔄 Cuota de Gemini Imagen no disponible en Free Tier. Usando Banco de Poses estático...');
      return pickFromPoseBank();
    }
    const fallbackPrompt = `
A vertical 9:16 authentic full-length mirror selfie photograph of the exact same woman in this reference photo (Cami Ferrari).
Identity: fair porcelain pale ivory skin, sleek straight dark brown silky hair, terracotta matte lips, hazel brown eyes.
Setting (STRICTLY INDOORS ONLY): Inside a luxury penthouse walk-in dressing room with polished hardwood floors, warm soft recessed ceiling lighting, full-length mirror, completely indoor setting, zero outdoor buildings.
Composition: Full-length mirror selfie, standing gracefully holding her smartphone in one hand at waist level taking the photo, looking at the mirror reflection with an alluring seductive smile.
Outfit: Ultra form-fitting black bodycon mini dress with thin spaghetti straps, tightly hugging her curvy hourglass silhouette, narrow waist, and bare toned legs.
`.trim();
    try {
      data = await callGenAI(fallbackPrompt);
    } catch (err) {
      return pickFromPoseBank();
    }
  }

  if (data.candidates && data.candidates[0]?.content?.parts) {
    for (const part of data.candidates[0].content.parts) {
      if (part.inlineData) {
        const buf = Buffer.from(part.inlineData.data, 'base64');
        fs.writeFileSync(outPath, buf);
        console.log(`✅ Selfie 9:16 guardada: ${outPath} (${buf.length} bytes)`);
        return outPath;
      }
    }
  }
  return pickFromPoseBank();
}

/**
 * Obtiene la fecha más lejana actualmente programada en la cola de Buffer
 */
async function getLatestScheduledDueAt() {
  const token = process.env.BUFFER_TOKEN_CAMI || process.env.BUFFER_TOKEN || config.buffer.token;
  const chId = config.buffer.channels.instagram;

  const res = await fetch('https://mcp.buffer.com/mcp', {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + token,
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
          organizationId: config.buffer.organizationId,
          channelIds: [chId],
          status: ['scheduled'],
          first: 20
        }
      }
    })
  });

  const data = await res.json();
  const text = data.result?.content?.[0]?.text;
  if (!text) return null;
  const parsed = JSON.parse(text);
  if (!parsed.edges || parsed.edges.length === 0) return null;

  let maxDue = 0;
  for (const edge of parsed.edges) {
    const dueTime = new Date(edge.node.dueAt).getTime();
    if (dueTime > maxDue) maxDue = dueTime;
  }
  return maxDue > 0 ? new Date(maxDue) : null;
}

/**
 * Calcula el siguiente slot cronológico continuo a partir de una fecha previa
 */
function calculateNextSlotFrom(latestDate) {
  if (!latestDate) {
    // Si no hay posts en cola, tomar el siguiente slot de hoy (CST UTC-6)
    const nowCST = new Date(Date.now() - 6 * 3600 * 1000);
    const curHour = nowCST.getUTCHours() + nowCST.getUTCMinutes() / 60;
    
    let targetSlot = 0;
    let advanceDay = false;
    for (let i = 0; i < SLOT_HOURS.length; i++) {
      if (SLOT_HOURS[i] > curHour + 0.5) {
        targetSlot = i;
        break;
      }
      if (i === SLOT_HOURS.length - 1) {
        targetSlot = 0;
        advanceDay = true;
      }
    }
    const d = new Date(nowCST);
    if (advanceDay) d.setUTCDate(d.getUTCDate() + 1);
    const h = Math.floor(SLOT_HOURS[targetSlot]);
    const m = (SLOT_HOURS[targetSlot] % 1 === 0.5) ? 30 : 0;
    d.setUTCHours(h, m, 0, 0);
    return new Date(d.getTime() + 6 * 3600 * 1000).toISOString();
  }

  // Convertir a CST (UTC-6)
  const cstTime = new Date(latestDate.getTime() - 6 * 3600 * 1000);
  const hour = cstTime.getUTCHours() + cstTime.getUTCMinutes() / 60;

  let matchedSlot = -1;
  for (let i = 0; i < SLOT_HOURS.length; i++) {
    if (Math.abs(SLOT_HOURS[i] - hour) < 0.25) {
      matchedSlot = i;
      break;
    }
  }

  const nextSlot = (matchedSlot + 1) % SLOT_HOURS.length;
  const nextDateCST = new Date(cstTime);
  if (nextSlot === 0 || matchedSlot === -1) {
    nextDateCST.setUTCDate(nextDateCST.getUTCDate() + 1);
  }

  const nextHour = Math.floor(SLOT_HOURS[nextSlot]);
  const nextMin = (SLOT_HOURS[nextSlot] % 1 === 0.5) ? 30 : 0;
  nextDateCST.setUTCHours(nextHour, nextMin, 0, 0);

  return new Date(nextDateCST.getTime() + 6 * 3600 * 1000).toISOString();
}

/**
 * Ejecutor principal de despacho
 */
async function autoDispatchCami(customCount = null) {
  console.log('\n======================================================');
  console.log('👑 GUARDIÁN AUTÓNOMO CAMI FERRARI (@soycamiferrari)');
  console.log('📌 Cadencia: 5 Publicaciones Diarias | CTAs con Invitación a DM');
  console.log(`⏰ Timestamp: ${new Date().toISOString()}`);
  console.log('======================================================');

  const status = await auditQueue();
  const igQueue = status.instagram?.queuedPosts || 0;
  console.log(`📊 Publicaciones actuales en cola de Instagram: ${igQueue}`);

  let postsNeeded = customCount !== null ? customCount : (TARGET_QUEUE_COUNT - igQueue);

  if (postsNeeded <= 0) {
    console.log(`✅ La cola está cubierta (${igQueue} >= ${TARGET_QUEUE_COUNT}). No se requiere generar más por hoy.`);
    return;
  }

  console.log(`⚡ Se generarán ${postsNeeded} publicaciones para mantener el ritmo de 5 diarias.`);

  const catalog = loadCatalog();
  const channels = config.buffer.channels;

  // Obtener la fecha ancla inicial para encadenar sin desfases
  let lastAnchorDate = await getLatestScheduledDueAt();

  for (let i = 0; i < postsNeeded; i++) {
    const nextIndex = catalog.lastIndex + 1;
    const { day, slotKey, scene } = getSceneForIndex(nextIndex);
    const dueAt = calculateNextSlotFrom(lastAnchorDate);
    lastAnchorDate = new Date(dueAt);

    console.log(`\n------------------------------------------------------`);
    console.log(`🎯 Procesando Post #${nextIndex} (Día ${day} - ${slotKey}): "${scene.title}"`);
    console.log(`⏰ Fecha programada (UTC): ${dueAt}`);

    // 1. Imagen 9:16
    const imgName = `cami_post_${nextIndex}_9_16.jpg`;
    const imgPath = path.resolve(__dirname, 'assets', imgName);
    await generateSceneImage(scene, imgPath);

    // 2. Audio único rotativo (Regla de 10 videos)
    const audioTrack = getNextTrack();
    console.log(`🎵 Pista musical asignada: "${audioTrack.title}" (${audioTrack.filename})`);

    // 3. Compilar Reel MP4 1080x1920 con movimiento Ken Burns y duración variable
    const videoName = `cami_reel_${nextIndex}.mp4`;
    const videoPath = path.resolve(__dirname, 'assets', videoName);
    createStaticReelVideo({
      imagePath: imgPath,
      audioPath: audioTrack.path,
      outputPath: videoPath,
      duration: 8 + (nextIndex % 4),
      audioStartTime: 10,
      variant: nextIndex
    });

    // 4. Subir a Google Cloud Firebase Storage Permanente
    console.log(`☁️ Subiendo a Google Cloud Firebase Storage CDN...`);
    const publicUrl = await uploadToPublicCDN(videoPath);
    console.log(`🔗 URL pública CDN: ${publicUrl}`);

    // 5. Generar Copy SEO & Hashtags con CTA a DM
    const captionData = getCaption(slotKey, nextIndex);
    const postCopy = captionData.fullCaption;

    // 6. Política de Etiqueta IA:
    // ACTIVADA en Instagram y TikTok para cumplir Normas de Recomendación de Meta/TikTok
    console.log(`🏷️ Política de Etiqueta IA: ACTIVADA en IG/TikTok (isAiGenerated: true)`);

    // 7. Enviar a Buffer para los 3 canales
    const pubRecord = { index: nextIndex, title: scene.title, dueAt, publicUrl, channels: {} };

    // Instagram Reel (con shouldShareToFeed: true obligatorio)
    if (channels.instagram) {
      try {
        const metadata = {
          instagram: {
            type: 'reel',
            shouldShareToFeed: true,
            isAiGenerated: true
          }
        };
        const igRes = await callBuffer('create_post', {
          channelId: channels.instagram,
          schedulingType: 'automatic',
          mode: 'customScheduled',
          dueAt: dueAt,
          text: postCopy,
          assets: [{ video: { url: publicUrl } }],
          metadata: metadata
        });
        pubRecord.channels.instagram = igRes.id;
        console.log(`✅ Instagram Reel programado: ID ${igRes.id}`);
      } catch (e) {
        console.error(`⚠️ Error Instagram:`, e.message);
      }
    }

    // TikTok Video (controlado por config.tiktokEnabled; máx 2/día en slots midday y night)
    const TIKTOK_SLOTS = new Set(['midday', 'night']);
    if (channels.tiktok && config.tiktokEnabled !== false) {
      if (!TIKTOK_SLOTS.has(slotKey)) {
        console.log(`⏭️ TikTok omitido en slot ${slotKey} (cadencia saludable máx 2/día: midday y night).`);
      } else {
        try {
          const metadata = {
            tiktok: {
              isAiGenerated: true
            }
          };
          const ttRes = await callBuffer('create_post', {
            channelId: channels.tiktok,
            schedulingType: 'automatic',
            mode: 'customScheduled',
            dueAt: dueAt,
            text: postCopy,
            assets: [{ video: { url: publicUrl } }],
            metadata: metadata
          });
          pubRecord.channels.tiktok = ttRes.id;
          console.log(`✅ TikTok Video programado: ID ${ttRes.id}`);
        } catch (e) {
          console.error(`⚠️ Error TikTok:`, e.message);
        }
      }
    } else if (channels.tiktok && config.tiktokEnabled === false) {
      console.log(`⏸️ TikTok de Cami Ferrari detenido por estrategia (tiktokEnabled=false).`);
    }

    // Facebook Reel
    if (channels.facebook) {
      try {
        const fbRes = await callBuffer('create_post', {
          channelId: channels.facebook,
          schedulingType: 'automatic',
          mode: 'customScheduled',
          dueAt: dueAt,
          text: postCopy,
          assets: [{ video: { url: publicUrl } }],
          metadata: { facebook: { type: 'reel' } }
        });
        pubRecord.channels.facebook = fbRes.id;
        console.log(`✅ Facebook Reel programado: ID ${fbRes.id}`);
      } catch (e) {
        console.error(`⚠️ Error Facebook:`, e.message);
      }
    }

    // Actualizar catálogo preservando usedPoseFiles actualizado por pickFromPoseBank
    const latestCat = loadCatalog();
    catalog.usedPoseFiles = latestCat.usedPoseFiles || catalog.usedPoseFiles || [];
    catalog.lastIndex = nextIndex;
    catalog.published.push(pubRecord);
    saveCatalog(catalog);
  }

  console.log('\n🎉 Despacho completado con éxito.');
  await auditQueue();
}

module.exports = { autoDispatchCami };

if (require.main === module) {
  autoDispatchCami().catch(err => {
    console.error('❌ ERROR FATAL EN AUTO-DISPATCHER:', err);
    process.exit(1);
  });
}
