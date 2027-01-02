const fs = require('fs');
const path = require('path');
const { config, uploadToPublicCDN } = require('./pipeline-utils');
const { generateStandardReel } = require('./generate_standard_reel');
const { generatePillarReel } = require('./generate_pillar_reel');
const { generateArchitectureCarousel } = require('./generate_architecture_carousel');
const { isYouTubeDirectConfigured, uploadYouTubeShort } = require('./youtube-direct-uploader');

const BUFFER_MCP_URL = 'https://mcp.buffer.com/mcp';

const PRIMARY_ACCOUNT = {
  name: 'Cuenta 1 (atencion@inmueblex.com.mx)',
  token: process.env.BUFFER_TOKEN_INMUEBLEX || process.env.BUFFER_TOKEN || (config.buffer && config.buffer.token) || '',
  organizationId: (config.buffer && config.buffer.organizationId) || '6adacfdde846ddd67bb7270e',
  channels: {
    youtube: (config.buffer && config.buffer.channels && config.buffer.channels.youtube) || '6adad1fe778b240e2f97329a',
    instagram: (config.buffer && config.buffer.channels && config.buffer.channels.instagram) || '6adad18f778b240e2f972eba',
    facebook: (config.buffer && config.buffer.channels && config.buffer.channels.facebook) || '6adad1cb778b240e2f9730d9'
  }
};

const SECONDARY_ACCOUNT = {
  name: 'Cuenta 2 (construye@inmueblex.com.mx)',
  token: process.env.BUFFER_TOKEN_CONSTRUYE || (config.bufferSecondary && config.bufferSecondary.token) || '',
  organizationId: (config.bufferSecondary && config.bufferSecondary.organizationId) || '6b243e4dc10aa1f1fc04a031',
  channels: {
    tiktok: (config.bufferSecondary && config.bufferSecondary.channels && config.bufferSecondary.channels.tiktok) || '6b244575b77058c04001b780',
    linkedin: (config.bufferSecondary && config.bufferSecondary.channels && config.bufferSecondary.channels.linkedin) || '6b2445bcb77058c04001bac9',
    googlebusiness: (config.bufferSecondary && config.bufferSecondary.channels && config.bufferSecondary.channels.googlebusiness) || '6b24463ab77058c04001c086'
  }
};

const CHANNELS = PRIMARY_ACCOUNT.channels;

async function callBufferTool(toolName, toolArgs = {}, account = PRIMARY_ACCOUNT) {
  const args = { organizationId: account.organizationId, ...toolArgs };
  const res = await fetch(BUFFER_MCP_URL, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${account.token}`,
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
  try {
    const parsed = JSON.parse(contentText);
    if (parsed && parsed.error) {
      throw new Error(`Buffer tool error (${toolName}): ${typeof parsed.error === 'string' ? parsed.error : JSON.stringify(parsed.error)}`);
    }
    return parsed;
  } catch (e) {
    if (e.message.startsWith('Buffer tool error')) throw e;
    throw new Error(`Buffer content no JSON (${toolName}): ${contentText.slice(0, 300)}`);
  }
}

async function callBufferPost(toolArgs, account = PRIMARY_ACCOUNT) {
  return callBufferTool('create_post', toolArgs, account);
}

const FORBIDDEN_TERMS_REGEX = /\b(PROFECO|NOM-247-SE-2021|NOM-247|NOM247|SIROC)\b/i;

function assertNoForbiddenTerms(text, contextLabel = 'copy') {
  const match = String(text || '').match(FORBIDDEN_TERMS_REGEX);
  if (match) {
    throw new Error(`Bloqueo editorial (${contextLabel}): contiene término prohibido "${match[0]}"`);
  }
  return text;
}

function appendUtmsToText(text, utmSource, utmCampaign = 'compra_venta_renta') {
  return String(text || '').replace(/https?:\/\/(?:www\.)?inmueblex\.com\.mx[^\s)]*/gi, (rawUrl) => {
    try {
      const u = new URL(rawUrl);
      u.searchParams.set('utm_source', utmSource);
      u.searchParams.set('utm_medium', 'social');
      u.searchParams.set('utm_campaign', utmCampaign);
      return u.toString();
    } catch (e) {
      const sep = rawUrl.includes('?') ? '&' : '?';
      return `${rawUrl}${sep}utm_source=${encodeURIComponent(utmSource)}&utm_medium=social&utm_campaign=${encodeURIComponent(utmCampaign)}`;
    }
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

function buildNom247Copy(item) {
  const isRent = (item.operacion || '').toUpperCase() === 'RENTA';
  const priceDisplay = item.precio || 'Consultar precio oficial';
  const cleanTitle = item.title.trim();
  const zona = item.zona || 'Querétaro';
  const hashtagZona = zona.replace(/\s+/g, '');

  const hooks = [
    `¿Vivirías en ${zona} por ${priceDisplay}? 👀`,
    `¿Comprarías ${isRent ? 'o rentarías ' : ''}esta propiedad en ${zona} o construirías desde cero? 🏡`,
    `¿Qué es lo primero que evalúas antes de invertir en ${zona}? 📊`,
    `¿Te convence ${zona} para ${isRent ? 'vivir' : 'tu próximo patrimonio'} en Querétaro? 👇`
  ];
  const hook = hooks[Math.abs(Number(item.index) || 0) % hooks.length];

  return `${hook}

📐 ESPECIFICACIONES TÉCNICAS | ${cleanTitle.toUpperCase()}

📍 Ubicación: ${zona}, Querétaro
🏷️ Inversión: ${priceDisplay} (${isRent ? 'Renta mensual' : 'Venta'})
• Inmueble: ${item.tipo || 'Inmueble'}
• Operación: ${item.operacion || (isRent ? 'Renta' : 'Venta')}
• Distribución: Consultar disponibilidad de recámaras y metraje en ficha técnica oficial.

💬 Comenta «FICHA» o «${zona.toUpperCase()}» y te compartimos disponibilidad y detalles.
🔁 Comparte este video con alguien que esté buscando propiedad en Querétaro y síguenos en InmuebleX para más opciones verificadas.

INFORMACIÓN Y VISITAS TÉCNICAS:
📲 WhatsApp (Solo mensajes): 442 376 4776
🌐 Ficha técnica informativa: ${item.url}

⚠️ AVISO INFORMATIVO:
Precios, disponibilidad y especificaciones sujetos a cambio sin previo aviso. Las imágenes y videos son de carácter ilustrativo para presentación de espacios. Solicita la ficha técnica actualizada por WhatsApp.

#InmuebleX #BienesRaicesQueretaro #${hashtagZona} #Queretaro #InmobiliariaQueretaro #Reels`;
}

function enhancePillarCopy(copy, pilarName, title, cursor = 0) {
  const text = String(copy || '').trim();
  if (!text || text.includes('💬')) return text;

  const ctasByPillar = {
    construccion_personalizada: [
      '💬 ¿Tú prefieres comprar casa terminada o construir a tu gusto en Querétaro? Comenta «COTIZAR» y te orientamos.',
      '💬 ¿Qué zona de Querétaro elegirías para construir tu proyecto? Comenta tu zona o «PLANO» 👇',
      '💬 ¿Ya tienes terreno o estás buscando opciones para edificar? Escribe «OBRA» y te compartimos cómo funciona el precio alzado.'
    ],
    video_blog: [
      '💬 ¿Cuál fue el gasto o trámite que más te sorprendió al comprar propiedad? Comenta «GUÍA» y te compartimos el resumen.',
      '💬 ¿Tienes alguna duda sobre impuestos, avalúos o escrituración en Querétaro? Déjala en comentarios 👇',
      '💬 ¿Sabías este dato antes de empezar tu búsqueda inmobiliaria? Comenta «INFO» si quieres la guía completa.'
    ],
    autoridad_marca: [
      '💬 ¿Qué es lo primero que revisas antes de apartar una propiedad en Querétaro? Te leemos en comentarios 👇',
      '💬 ¿Has visto ofertas inmobiliarias sin claridad legal o sin contrato registrado? Comenta «CERTEZA» y te contamos qué exigir.',
      '💬 ¿Qué te da más tranquilidad al invertir: ubicación, respaldo jurídico o supervisión técnica? 👇'
    ]
  };

  const options = ctasByPillar[pilarName] || ctasByPillar.autoridad_marca;
  const cta = options[Math.abs(Number(cursor) || 0) % options.length];

  const shareFollowVariants = [
    '🔁 Compártelo con alguien que esté planeando comprar o construir en Querétaro y síguenos en InmuebleX para más guías claras.',
    '🔁 Envía este video a quien esté evaluando invertir en Querétaro y síguenos en InmuebleX para más orientación técnica.',
    '🔁 Guárdalo para tu proyecto, compártelo con tu familia o socio y síguenos en InmuebleX para más información verificada.'
  ];
  const shareFollow = shareFollowVariants[Math.abs(Number(cursor) || 0) % shareFollowVariants.length];
  const ctaBlock = `${cta}\n${shareFollow}`;

  if (/\r?\n📲/.test(text)) {
    return text.replace(/(\r?\n)(📲)/, `\n\n${ctaBlock}$1$2`).replace(/\n{3,}/g, '\n\n');
  }
  const hashIdx = text.search(/\r?\n#[A-Za-z0-9_]/);
  if (hashIdx !== -1) {
    return `${text.slice(0, hashIdx)}\n\n${ctaBlock}${text.slice(hashIdx)}`;
  }
  return `${text}\n\n${ctaBlock}`;
}

function getNextDailySlotIso() {
  const now = new Date();
  const candidate = new Date(now);
  candidate.setUTCHours(18, 30, 0, 0); // 12:30 PM CST
  if (now.getTime() >= candidate.getTime() - 5 * 60 * 1000) {
    candidate.setUTCDate(candidate.getUTCDate() + 1);
  }
  return candidate.toISOString();
}

function buildLinkedInCopy({ title, targetUrl, utmCampaign, pilarName }) {
  const link = appendUtmsToText(targetUrl || 'https://www.inmueblex.com.mx/construccion', 'linkedin', utmCampaign);
  const focusLine = pilarName === 'construccion_personalizada'
    ? 'Análisis de eficiencia patrimonial: construir a medida en Querétaro bajo contrato a precio alzado con IVA desglosado vs. adquirir inventario terminado.'
    : 'Análisis del mercado inmobiliario en Querétaro 2026: plusvalía por zona, certeza jurídica y criterios técnicos para compradores e inversionistas.';

  return `${title}

${focusLine}

En InmuebleX acompañamos decisiones patrimoniales en Querétaro, Zibatá, Juriquilla, El Marqués y Corregidora con datos verificables, presupuestos transparentes por m² y supervisión técnica integral.

📊 Consulta información técnica y simulador de costos aquí:
${link}

📲 Atención directa: WhatsApp 442 376 4776

#InmuebleX #InversionInmobiliaria #Queretaro #BienesRaices #Patrimonio #ConstruccionQueretaro #MercadoInmobiliario`;
}

function buildGoogleBusinessCopy({ title, targetUrl, utmCampaign }) {
  const link = appendUtmsToText(targetUrl || 'https://www.inmueblex.com.mx/construccion', 'google_business', utmCampaign);
  return `${title}

InmuebleX — Bienes Raíces y Construcción en Querétaro (Zibatá, Juriquilla, El Campanario, Corregidora y El Marqués).

Cotiza tu proyecto de construcción en un minuto o consulta propiedades disponibles con precios claros: ${link}`;
}

async function dispatchSocialNetworks({ title, copy, videoUrl, videoPath, coverUrl, targetUrl, utmCampaign = 'compra_venta_renta', pilarName = 'catalogo_inmuebles', alreadyPublishedYouTubeToday = false }, log = console.log) {
  const results = { youtube: null, instagram: null, facebook: null, tiktok: null, linkedin: null, googlebusiness: null };
  const useShareNow = process.argv.includes('--now');
  const dispatchMode = useShareNow ? 'shareNow' : 'customScheduled';
  const dueAt = useShareNow ? undefined : getNextDailySlotIso();
  log(`⏰ Modo de despacho: ${dispatchMode}${dueAt ? ' -> ' + dueAt : ''}`);

  assertNoForbiddenTerms(title, 'title');
  assertNoForbiddenTerms(copy, 'baseCopy');

  // --- CUENTA 1: YouTube Shorts, Instagram Reels, Facebook Reels ---

  // 1. YouTube Short vía YouTube Data API v3 directa (1/día; sin depender de Buffer Free)
  const utcHour = new Date().getUTCHours();
  const isYouTubeWindow = !useShareNow || (!alreadyPublishedYouTubeToday && ((utcHour >= 20 || utcHour <= 1) || process.argv.includes('--force-yt')));
  if (isYouTubeWindow) {
    if (isYouTubeDirectConfigured('INMUEBLEX')) {
      try {
        const ytText = assertNoForbiddenTerms(appendUtmsToText(copy.replace('#Reels', '#Shorts'), 'youtube', utmCampaign), 'youtube');
        const ytRes = await uploadYouTubeShort({
          brandKey: 'INMUEBLEX',
          videoPath,
          videoUrl,
          title: `${title.slice(0, 80)} | InmuebleX #Shorts`,
          description: ytText,
          tags: ['InmuebleX', 'Queretaro', 'BienesRaicesQueretaro', 'Shorts'],
          categoryId: '22',
          publishAt: dueAt || undefined,
          madeForKids: false
        });
        results.youtube = ytRes.id;
        log(`✅ YouTube Short Direct API: ${ytRes.url}`);
      } catch (err) {
        log(`⚠️ Error en YouTube Direct API: ${err.message}`);
      }
    } else {
      log('⏭️ YouTube Direct API pendiente de secretos (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN_INMUEBLEX); omitiendo Buffer Free.');
    }
  } else {
    log(`⏭️ YouTube omitido en modo --now (UTC ${utcHour}h) para respetar tope diario de 1 Short/día.`);
  }

  // 2. Instagram Reel
  try {
    const igText = assertNoForbiddenTerms(appendUtmsToText(copy, 'instagram', utmCampaign), 'instagram');
    const igPayload = {
      channelId: PRIMARY_ACCOUNT.channels.instagram,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: igText,
      assets: [{ video: { url: videoUrl } }],
      metadata: {
        instagram: {
          type: 'reel',
          shouldShareToFeed: true
        }
      }
    };
    if (dueAt) igPayload.dueAt = dueAt;
    const igRes = await callBufferPost(igPayload, PRIMARY_ACCOUNT);
    results.instagram = igRes.id;
    log(`✅ Instagram Reel (${dispatchMode}): ${igRes.id}`);
  } catch (err) {
    log(`⚠️ Error en Instagram: ${err.message}`);
  }

  // 3. Facebook Reel
  try {
    const fbText = assertNoForbiddenTerms(appendUtmsToText(copy, 'facebook', utmCampaign), 'facebook');
    const fbPayload = {
      channelId: PRIMARY_ACCOUNT.channels.facebook,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: fbText,
      assets: [{ video: { url: videoUrl } }],
      metadata: {
        facebook: {
          type: 'reel'
        }
      }
    };
    if (dueAt) fbPayload.dueAt = dueAt;
    const fbRes = await callBufferPost(fbPayload, PRIMARY_ACCOUNT);
    results.facebook = fbRes.id;
    log(`✅ Facebook Reel (${dispatchMode}): ${fbRes.id}`);
  } catch (err) {
    log(`⚠️ Error en Facebook: ${err.message}`);
  }

  // --- CUENTA 2: TikTok, LinkedIn, Google Business Profile ---

  // 4. TikTok (inmueblexmx)
  try {
    const ttText = assertNoForbiddenTerms(appendUtmsToText(copy.replace('#Reels', '#TikTokInmobiliario #Queretaro'), 'tiktok', utmCampaign), 'tiktok');
    const ttPayload = {
      channelId: SECONDARY_ACCOUNT.channels.tiktok,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: ttText,
      assets: [{ video: { url: videoUrl } }]
    };
    if (dueAt) ttPayload.dueAt = dueAt;
    const ttRes = await callBufferPost(ttPayload, SECONDARY_ACCOUNT);
    results.tiktok = ttRes.id;
    log(`✅ TikTok (${dispatchMode}): ${ttRes.id}`);
  } catch (err) {
    log(`⚠️ Error en TikTok: ${err.message}`);
  }

  // 5. LinkedIn (InmuebleX Querétaro — formato ejecutivo y patrimonial)
  try {
    const liText = assertNoForbiddenTerms(buildLinkedInCopy({ title, targetUrl, utmCampaign, pilarName }), 'linkedin');
    const liPayload = {
      channelId: SECONDARY_ACCOUNT.channels.linkedin,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: liText,
      assets: [{ video: { url: videoUrl } }]
    };
    if (dueAt) liPayload.dueAt = dueAt;
    const liRes = await callBufferPost(liPayload, SECONDARY_ACCOUNT);
    results.linkedin = liRes.id;
    log(`✅ LinkedIn (${dispatchMode}): ${liRes.id}`);
  } catch (err) {
    log(`⚠️ Error en LinkedIn: ${err.message}`);
  }

  // 6. Google Business Profile (SOLO imagen limpia + texto corto SEO local + enlace UTM)
  if (coverUrl) {
    try {
      const gbpText = assertNoForbiddenTerms(buildGoogleBusinessCopy({ title, targetUrl, utmCampaign }), 'googlebusiness');
      const gbpLink = appendUtmsToText(targetUrl || 'https://www.inmueblex.com.mx/construccion', 'google_business', utmCampaign).match(/https?:\/\/\S+/)?.[0] || 'https://www.inmueblex.com.mx/construccion?utm_source=google_business&utm_medium=social&utm_campaign=construccion';
      const gbpPayload = {
        channelId: SECONDARY_ACCOUNT.channels.googlebusiness,
        mode: dispatchMode,
        schedulingType: 'automatic',
        text: gbpText,
        assets: [{ image: { url: coverUrl } }],
        metadata: {
          google: {
            type: 'whats_new',
            detailsWhatsNew: {
              button: 'learn_more',
              link: gbpLink
            }
          }
        }
      };
      if (dueAt) gbpPayload.dueAt = dueAt;
      const gbpRes = await callBufferPost(gbpPayload, SECONDARY_ACCOUNT);
      results.googlebusiness = gbpRes.id;
      log(`✅ Google Business Profile (${dispatchMode}): ${gbpRes.id}`);
    } catch (err) {
      log(`⚠️ Error en Google Business Profile: ${err.message}`);
    }
  } else {
    log('⚠️ Google Business Profile omitido: falta coverUrl de imagen limpia.');
  }

  if (!results.youtube && !results.instagram && !results.facebook && !results.tiktok && !results.linkedin && !results.googlebusiness) {
    throw new Error('Fallaron los 6 canales de Buffer (Cuenta 1 y Cuenta 2)');
  }

  return results;
}

async function dispatchCarouselNetworks(carousel, log = console.log) {
  const results = { instagram: null, facebook: null, tiktok: null, linkedin: null, googlebusiness: null };
  const useShareNow = process.argv.includes('--now');
  const dispatchMode = useShareNow ? 'shareNow' : 'customScheduled';
  const dueAt = useShareNow ? undefined : getNextDailySlotIso();
  const imageAssets = carousel.slideUrls.map(u => ({ image: { url: u } }));
  log(`🖼️ Despachando Carrusel (${carousel.style.id}) en modo ${dispatchMode}${dueAt ? ' -> ' + dueAt : ''}`);

  // 1. Instagram Carousel
  try {
    assertNoForbiddenTerms(carousel.copies.instagram, 'ig_carousel');
    const payload = {
      channelId: PRIMARY_ACCOUNT.channels.instagram,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: carousel.copies.instagram,
      assets: imageAssets,
      metadata: { instagram: { type: 'post', shouldShareToFeed: true } }
    };
    if (dueAt) payload.dueAt = dueAt;
    const r = await callBufferPost(payload, PRIMARY_ACCOUNT);
    results.instagram = r.id;
    log(`✅ Instagram Carrusel (${dispatchMode}): ${r.id}`);
  } catch (err) { log(`⚠️ Error en Instagram Carrusel: ${err.message}`); }

  // 2. Facebook Carousel
  try {
    assertNoForbiddenTerms(carousel.copies.facebook, 'fb_carousel');
    const payload = {
      channelId: PRIMARY_ACCOUNT.channels.facebook,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: carousel.copies.facebook,
      assets: imageAssets,
      metadata: { facebook: { type: 'post' } }
    };
    if (dueAt) payload.dueAt = dueAt;
    const r = await callBufferPost(payload, PRIMARY_ACCOUNT);
    results.facebook = r.id;
    log(`✅ Facebook Carrusel (${dispatchMode}): ${r.id}`);
  } catch (err) { log(`⚠️ Error en Facebook Carrusel: ${err.message}`); }

  // 3. TikTok Photo Mode Carousel (inmueblexmx)
  try {
    assertNoForbiddenTerms(carousel.copies.tiktok, 'tt_carousel');
    const payload = {
      channelId: SECONDARY_ACCOUNT.channels.tiktok,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: carousel.copies.tiktok,
      assets: imageAssets
    };
    if (dueAt) payload.dueAt = dueAt;
    const r = await callBufferPost(payload, SECONDARY_ACCOUNT);
    results.tiktok = r.id;
    log(`✅ TikTok Carrusel (${dispatchMode}): ${r.id}`);
  } catch (err) { log(`⚠️ Error en TikTok Carrusel: ${err.message}`); }

  // 4. LinkedIn Carousel (InmuebleX Querétaro)
  try {
    assertNoForbiddenTerms(carousel.copies.linkedin, 'li_carousel');
    const payload = {
      channelId: SECONDARY_ACCOUNT.channels.linkedin,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: carousel.copies.linkedin,
      assets: imageAssets
    };
    if (dueAt) payload.dueAt = dueAt;
    const r = await callBufferPost(payload, SECONDARY_ACCOUNT);
    results.linkedin = r.id;
    log(`✅ LinkedIn Carrusel (${dispatchMode}): ${r.id}`);
  } catch (err) { log(`⚠️ Error en LinkedIn Carrusel: ${err.message}`); }

  // 5. Google Business Profile (portada limpia + learn_more)
  try {
    assertNoForbiddenTerms(carousel.copies.google, 'gbp_carousel');
    const gbpLink = `${carousel.targetUrl}?utm_source=google_business&utm_medium=social&utm_campaign=construccion`;
    const payload = {
      channelId: SECONDARY_ACCOUNT.channels.googlebusiness,
      mode: dispatchMode,
      schedulingType: 'automatic',
      text: carousel.copies.google,
      assets: [{ image: { url: carousel.coverUrl } }],
      metadata: { google: { type: 'whats_new', detailsWhatsNew: { button: 'learn_more', link: gbpLink } } }
    };
    if (dueAt) payload.dueAt = dueAt;
    const r = await callBufferPost(payload, SECONDARY_ACCOUNT);
    results.googlebusiness = r.id;
    log(`✅ Google Business Carrusel (${dispatchMode}): ${r.id}`);
  } catch (err) { log(`⚠️ Error en Google Business Carrusel: ${err.message}`); }

  if (!results.instagram && !results.facebook && !results.tiktok && !results.linkedin && !results.googlebusiness) {
    throw new Error('Fallaron los 5 canales del carrusel de arquitectura');
  }
  return results;
}

async function dispatchNextSlot() {
  const logDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'auto_dispatcher.log');

  const log = (msg) => {
    const time = new Date().toISOString();
    const line = `[${time}] ${msg}`;
    console.log(line);
    fs.appendFileSync(logFile, line + '\n');
  };

  log('====== INICIANDO DISPATCHER AUTÓNOMO DE 4 PILARES (INMUEBLEX) ======');

  const forceDispatch = process.argv.includes('--force');
  const forceNow = process.argv.includes('--now');

  // Idempotencia en Buffer: si ya hay cola programada, no duplicar
  if (!forceDispatch && !forceNow) {
    try {
      const scheduled = await callBufferTool('list_posts', {
        status: ['scheduled'],
        first: 20
      });
      const scheduledCount = (scheduled && scheduled.edges ? scheduled.edges : []).length;
      if (scheduledCount > 0) {
        log(`✅ Ya existen ${scheduledCount} post(s) programados en cola de Buffer para InmuebleX. Omitiendo para evitar duplicados.`);
        return;
      }
    } catch (err) {
      log(`⚠️ No se pudo verificar cola existente en Buffer (${err.message}); continuando con precaución...`);
    }
  }

  const catalogoPath = path.join(__dirname, 'catalogo_estrategia_4_pilares.json');
  const catalogo = JSON.parse(fs.readFileSync(catalogoPath, 'utf8').replace(/^\uFEFF/, ''));

  if (!forceDispatch && !forceNow && catalogo.ultimo_despacho) {
    const minsSinceLast = (Date.now() - new Date(catalogo.ultimo_despacho).getTime()) / 60000;
    if (minsSinceLast < 90) {
      log(`🛡️ Cooldown activo: último despacho hace ${Math.round(minsSinceLast)} min (< 90 min). Omitiendo para evitar duplicados.`);
      return;
    }
  }

  const isCarouselTurn = process.argv.includes('--carousel');
  if (isCarouselTurn) {
    const styleCursor = catalogo.architecture_carousel_cursor || 0;
    const carousel = await generateArchitectureCarousel(styleCursor);
    await dispatchCarouselNetworks(carousel, log);
    catalogo.architecture_carousel_cursor = (styleCursor + 1) % 5;
    catalogo.ultimo_despacho = new Date().toISOString();
    fs.writeFileSync(catalogoPath, JSON.stringify(catalogo, null, 2), 'utf8');
    log(`🎉 CARRUSEL DE ARQUITECTURA (${carousel.style.id}) DESPACHADO. Próximo estilo cursor: ${catalogo.architecture_carousel_cursor}/5`);
    return;
  }

  const pilarIndex = catalogo.current_pillar_index || 0;
  const pilarName = catalogo.pillars_order[pilarIndex];

  log(`🎯 Pilar asignado para este ciclo: [${pilarIndex + 1}/4] -> ${pilarName.toUpperCase()}`);

  const todayCdmx = getCdmxDateStr();
  const alreadyPublishedYouTubeToday = catalogo.ultimo_youtube_dia === todayCdmx;
  let dispatched = false;
  let dispatchedPostIds = null;

  // PILAR 1: Inmueble del catálogo de inmueblex.com.mx
  if (pilarName === 'catalogo_inmuebles') {
    const invPath = path.join(__dirname, 'inventario_vivo.json');
    const inventory = JSON.parse(fs.readFileSync(invPath, 'utf8'));

    let pendingItems = inventory.filter(i => i.status !== 'PUBLICADO' && !String(i.status).startsWith('ERROR'));
    if (pendingItems.length === 0) {
      log('♻️ Reiniciando ciclo de inventario vivo para mantener rotación continua...');
      for (let k = 0; k < inventory.length; k++) {
        inventory[k].status = 'PENDIENTE';
      }
      fs.writeFileSync(invPath, JSON.stringify(inventory, null, 2), 'utf8');
      pendingItems = inventory;
    }

    for (const candidate of pendingItems) {
      log(`Intentando despachar propiedad #${candidate.index}: ${candidate.title}...`);
      try {
        const { finalVideo, publicUrl: publicVideoUrl, coverUrl } = await generateStandardReel(candidate.index);
        const postCopy = buildNom247Copy(candidate);
        const cleanTitle = candidate.title.trim();

        const postIds = await dispatchSocialNetworks({
          title: cleanTitle,
          copy: postCopy,
          videoUrl: publicVideoUrl,
          videoPath: finalVideo,
          coverUrl,
          targetUrl: candidate.url,
          utmCampaign: 'compra_venta_renta',
          pilarName: 'catalogo_inmuebles',
          alreadyPublishedYouTubeToday
        }, log);
        dispatchedPostIds = postIds;

        candidate.status = 'PUBLICADO';
        candidate.publicaciones = {
          ...candidate.publicaciones,
          ...postIds,
          videoUrl: publicVideoUrl,
          fechaReal: new Date().toISOString()
        };
        fs.writeFileSync(invPath, JSON.stringify(inventory, null, 2), 'utf8');

        try {
          const mdPath = path.join(__dirname, 'TABLA_CONTROL_EDITORIAL.md');
          if (fs.existsSync(mdPath)) {
            let md = fs.readFileSync(mdPath, 'utf8');
            const regex = new RegExp(`(\\|\\s*${candidate.index}\\s*\\|[\\s\\S]*?\\|\\s*)⏳\\s*Pendiente(\\s*\\|)`, 'i');
            md = md.replace(regex, `$1✅ **PUBLICADO**$2`);
            fs.writeFileSync(mdPath, md, 'utf8');
          }
        } catch (e) {}

        log(`🎉 PILAR 1 (INMUEBLE #${candidate.index}) DESPACHADO CON ÉXITO.`);
        dispatched = true;
        break;
      } catch (err) {
        log(`⚠️ Error en propiedad #${candidate.index}: ${err.message}. Saltando a la siguiente...`);
        candidate.status = 'ERROR_SCRAPING';
        candidate.lastError = err.message;
        candidate.lastAttempt = new Date().toISOString();
        fs.writeFileSync(invPath, JSON.stringify(inventory, null, 2), 'utf8');
      }
    }
  }

  // PILAR 2: Construcción de Casas Personalizadas
  else if (pilarName === 'construccion_personalizada') {
    const itemIndex = catalogo.construccion_cursor || 0;
    const res = await generatePillarReel('construccion', itemIndex);
    dispatchedPostIds = await dispatchSocialNetworks({
      title: res.title,
      copy: enhancePillarCopy(res.copy, 'construccion_personalizada', res.title, itemIndex),
      videoUrl: res.publicUrl,
      videoPath: res.finalVideo,
      coverUrl: res.coverUrl,
      targetUrl: (res.item && res.item.url) || 'https://www.inmueblex.com.mx/construccion',
      utmCampaign: 'construccion',
      pilarName: 'construccion_personalizada',
      alreadyPublishedYouTubeToday
    }, log);
    catalogo.construccion_cursor = (itemIndex + 1) % catalogo.construccion_personalizada.length;
    log(`🎉 PILAR 2 (CONSTRUCCIÓN PERSONALIZADA: ${res.title}) DESPACHADO CON ÉXITO.`);
    dispatched = true;
  }

  // PILAR 3: Video Blog Inmobiliario Educativo
  else if (pilarName === 'video_blog') {
    const itemIndex = catalogo.blog_cursor || 0;
    const res = await generatePillarReel('videoblog', itemIndex);
    dispatchedPostIds = await dispatchSocialNetworks({
      title: res.title,
      copy: enhancePillarCopy(res.copy, 'video_blog', res.title, itemIndex),
      videoUrl: res.publicUrl,
      videoPath: res.finalVideo,
      coverUrl: res.coverUrl,
      targetUrl: (res.item && res.item.url) || 'https://www.inmueblex.com.mx/blog',
      utmCampaign: 'compra_venta_renta',
      pilarName: 'video_blog',
      alreadyPublishedYouTubeToday
    }, log);
    catalogo.blog_cursor = (itemIndex + 1) % catalogo.video_blog.length;
    log(`🎉 PILAR 3 (VIDEO BLOG: ${res.title}) DESPACHADO CON ÉXITO.`);
    dispatched = true;
  }

  // PILAR 4: Autoridad de Marca y Decisión Patrimonial
  else if (pilarName === 'autoridad_marca') {
    const itemIndex = catalogo.autoridad_cursor || 0;
    const res = await generatePillarReel('autoridad', itemIndex);
    dispatchedPostIds = await dispatchSocialNetworks({
      title: res.title,
      copy: enhancePillarCopy(res.copy, 'autoridad_marca', res.title, itemIndex),
      videoUrl: res.publicUrl,
      videoPath: res.finalVideo,
      coverUrl: res.coverUrl,
      targetUrl: (res.item && res.item.url) || 'https://www.inmueblex.com.mx/calculadora',
      utmCampaign: 'compra_venta_renta',
      pilarName: 'autoridad_marca',
      alreadyPublishedYouTubeToday
    }, log);
    catalogo.autoridad_cursor = (itemIndex + 1) % catalogo.autoridad_marca.length;
    log(`🎉 PILAR 4 (AUTORIDAD DE MARCA: ${res.title}) DESPACHADO CON ÉXITO.`);
    dispatched = true;
  }

  // Avanzar al siguiente pilar para la próxima corrida
  if (dispatched) {
    if (dispatchedPostIds?.youtube) {
      catalogo.ultimo_youtube_dia = todayCdmx;
    }
    catalogo.current_pillar_index = (pilarIndex + 1) % catalogo.pillars_order.length;
    catalogo.ultimo_despacho = new Date().toISOString();
    fs.writeFileSync(catalogoPath, JSON.stringify(catalogo, null, 2), 'utf8');
    log(`🔄 Puntero de estrategia rotativa actualizado al pilar [${catalogo.current_pillar_index + 1}/4]: ${catalogo.pillars_order[catalogo.current_pillar_index]}`);
  } else {
    log('❌ No se pudo despachar el pilar actual. Se reintentará en el próximo ciclo.');
  }
}

if (require.main === module) {
  dispatchNextSlot().catch(err => {
    console.error('[DISPATCHER ERROR FATAL]', err);
    const logFile = path.join(__dirname, 'logs', 'auto_dispatcher.log');
    fs.appendFileSync(logFile, `[ERROR FATAL] ${new Date().toISOString()} ${err.stack || err}\n`);
    process.exit(1);
  });
}

module.exports = { dispatchNextSlot, buildNom247Copy, enhancePillarCopy };
