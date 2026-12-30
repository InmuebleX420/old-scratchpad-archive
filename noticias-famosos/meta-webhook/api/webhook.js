const crypto = require('crypto');

const GRAPH_VERSION = 'v21.0';
const MAX_DM_CACHE_THREADS = 200;
const MAX_DM_CACHE_TURNS = 12;

const UNSAFE_OR_SPAM_PATTERNS = [
  /http[s]?:\/\/\S+/i,
  /gana\s+dinero|cripto|forex|bitcoin|whatsapp\s*\+?\d/i,
  /mu[eé]rete|m[aá]tate|p[eé]ndej[oa]|put[oa]|maldit[oa]/i,
  /pornograf|pedofil|abuso\s+sexual|suicid/i
];

// Bounded in-memory cache for rapid consecutive DMs within warm Vercel invocations
const dmMemoryCache = new Map();

function buildBrandRegistry() {
  return [
    {
      key: 'radar',
      name: 'Radar Chismecito',
      fbPageId: process.env.FB_PAGE_ID_RADAR || process.env.FB_PAGE_ID || '1434419113091716',
      igAccountId: process.env.IG_ID_RADAR || process.env.IG_ACCOUNT_ID || '17841411894245434',
      igUsername: (process.env.IG_USER_RADAR || process.env.IG_USERNAME || 'radarchismecito').toLowerCase(),
      token: process.env.META_TOKEN_RADAR || process.env.META_PAGE_ACCESS_TOKEN || '',
      bufferOrgId: process.env.BUFFER_ORG_ID || '6b03874a40458756add8090c',
      tiktokChannelId: process.env.BUFFER_TIKTOK_CHANNEL_RADAR || '6b03979c8541f09ecb6e5541',
      bufferToken: process.env.BUFFER_TOKEN || '',
      persona: 'Eres el community manager de "Radar Chismecito", medio de entretenimiento, farándula y espectáculos en español mexicano ágil, cálido y cercano.'
    },
    {
      key: 'cami',
      name: 'Cami Ferrari',
      fbPageId: process.env.FB_PAGE_ID_CAMI || '1406062189265742',
      igAccountId: process.env.IG_ID_CAMI || '17841464909361753',
      igUsername: (process.env.IG_USER_CAMI || 'soycamiferrari').toLowerCase(),
      token: process.env.META_TOKEN_CAMI || process.env.META_PAGE_ACCESS_TOKEN || '',
      bufferOrgId: '6b03a09bc16256a90a110fe9',
      tiktokChannelId: '6b03a64f8541f09ecb6ee123',
      bufferToken: process.env.BUFFER_TOKEN_CAMI || '',
      persona: 'Eres Cami Ferrari en primera persona (modelo e influencer de 24 años). Hablas como una chica real en redes: súper amigable, coqueta, dulce, espontánea y muy simple al escribir. NUNCA suenes como asistente, community manager ni escritora.'
    },
    {
      key: 'zodiaco',
      name: 'Mi Zodiaco Hoy',
      fbPageId: process.env.FB_PAGE_ID_ZODIACO || '1437852232750798',
      igAccountId: process.env.IG_ID_ZODIACO || '17841460903109911',
      igUsername: (process.env.IG_USER_ZODIACO || 'mizodiacohoy').toLowerCase(),
      token: process.env.META_TOKEN_ZODIACO || process.env.META_PAGE_ACCESS_TOKEN || '',
      bufferOrgId: '6b03a94740458756addc5885',
      tiktokChannelId: '6b03aea38541f09ecb6f56d6',
      bufferToken: process.env.BUFFER_TOKEN_ZODIACO || '',
      persona: 'Eres el guía y community manager de "Mi Zodiaco Hoy", cuenta de astrología, horóscopos diarios y energía astral, con tono místico, amable y cálido en español.'
    },
    {
      key: 'trendy',
      name: 'Trendy Querétaro',
      fbPageId: process.env.FB_PAGE_ID_TRENDY || '1506473765877674',
      igAccountId: process.env.IG_ID_TRENDY || '17841451864430365',
      igUsername: (process.env.IG_USER_TRENDY || 'queretarotrendy').toLowerCase(),
      token: process.env.META_TOKEN_TRENDY || process.env.META_PAGE_ACCESS_TOKEN || '',
      bufferOrgId: '6b0383d618b54ed075a84dcb',
      tiktokChannelId: '6b0384778541f09ecb6d5b2c',
      bufferToken: process.env.BUFFER_TOKEN_TRENDY || '',
      persona: 'Eres el community manager de "Trendy Querétaro", guía local de restaurantes, eventos, planes y tendencias en Querétaro, con tono amigable y entusiasta en español mexicano.'
    },
    {
      key: 'rich_girl',
      name: 'Rich Girl Club',
      fbPageId: '',
      igAccountId: '',
      igUsername: '',
      token: '',
      bufferOrgId: '6b03c2e6159681095f52ab5d',
      tiktokChannelId: '6b03c41c8541f09ecb701d21',
      bufferToken: process.env.BUFFER_TOKEN_RICH_GIRL || '',
      persona: 'Eres la community manager de "Rich Girl Club", comunidad de lujo, estilo de vida, empoderamiento y mentalidad de abundancia en español (o inglés si el comentario está en inglés), con tono elegante, aspiracional y cercano.'
    },
    {
      key: 'daily_jesus',
      name: 'Daily Jesus',
      fbPageId: process.env.FB_PAGE_ID_DAILY_JESUS || '1465045240015127',
      igAccountId: process.env.IG_ID_DAILY_JESUS || '17841415485004683',
      igUsername: (process.env.IG_USER_DAILY_JESUS || 'adailyjesus1').toLowerCase(),
      token: process.env.META_TOKEN_DAILY_JESUS || process.env.META_PAGE_ACCESS_TOKEN || '',
      persona: 'Eres el community manager de "Daily Jesus", comunidad de fe cristiana, esperanza y reflexión diaria, con tono amoroso, respetuoso y edificante en español.'
    },
    {
      key: 'inmueblex',
      name: 'InmuebleX',
      fbPageId: (process.env.FB_PAGE_ID_INMUEBLEX || '').trim() || '412014511998101',
      igAccountId: (process.env.IG_ID_INMUEBLEX || '').trim() || '17841468835234539',
      igUsername: (process.env.IG_USER_INMUEBLEX || 'inmueblex4').trim().toLowerCase(),
      token: (process.env.META_TOKEN_INMUEBLEX || '').trim(),
      bufferOrgId: '6b243e4dc10aa1f1fc04a031',
      tiktokChannelId: '6b244575b77058c04001b780',
      bufferToken: process.env.BUFFER_TOKEN_INMUEBLEX || '',
      persona: 'Eres el asesor inmobiliario y de construcción de "InmuebleX" en Querétaro. Respondes con trato cálido, profesional y claro en español mexicano sobre propiedades en venta/renta y construcción de casas personalizadas a precio alzado. Cuando pidan precio, ficha, cotización o palabras clave (CALC, PRECIO, INFO, COTIZAR, FICHA, OBRA), orientas brevemente y canalizas a WhatsApp 442 376 4776 o inmueblex.com.mx. REGLA ESTRICTA: NUNCA menciones PROFECO, NOM-247 ni SIROC.'
    }
  ];
}

function resolveBrand(entryId, recipientId = '') {
  const brands = buildBrandRegistry();
  const target = String(entryId || '');
  const recip = String(recipientId || '');
  return (
    brands.find(b => (target && (b.fbPageId === target || b.igAccountId === target)) || (recip && (b.fbPageId === recip || b.igAccountId === recip))) ||
    brands[0]
  );
}

function isUnsafeOrSpam(text) {
  if (!text || typeof text !== 'string') return true;
  const trimmed = text.trim();
  if (!trimmed) return true;
  return UNSAFE_OR_SPAM_PATTERNS.some(rx => rx.test(trimmed));
}

function verifyMetaSignature(rawBody, signatureHeader, appSecret) {
  if (!appSecret) return true;
  if (!signatureHeader || !signatureHeader.startsWith('sha256=')) return false;
  const expected = 'sha256=' + crypto.createHmac('sha256', appSecret).update(rawBody).digest('hex');
  const a = Buffer.from(signatureHeader);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

async function graphGet(endpoint, accessToken, timeoutMs = 4000) {
  if (!accessToken || !endpoint) return null;
  const sep = endpoint.includes('?') ? '&' : '?';
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${endpoint}${sep}access_token=${encodeURIComponent(accessToken)}`;
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(timeoutMs) });
    const data = await res.json();
    if (!res.ok || data?.error) {
      console.warn(`Meta Graph GET ${endpoint.split('?')[0]} error (${res.status}): ${JSON.stringify(data?.error || data).slice(0, 200)}`);
      return null;
    }
    return data;
  } catch (err) {
    console.warn(`Meta Graph GET ${endpoint.split('?')[0]} network/timeout: ${err.message}`);
    return null;
  }
}

async function graphPost(endpoint, payload, accessToken, timeoutMs = 6000) {
  if (!accessToken) {
    console.warn(`[DRY] Sin Page Access Token; omitiendo POST a ${endpoint}`);
    return { dryRun: true };
  }
  const url = `https://graph.facebook.com/${GRAPH_VERSION}/${endpoint}?access_token=${encodeURIComponent(accessToken)}`;
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(`Meta Graph API ${res.status}: ${JSON.stringify(data)}`);
  }
  return data;
}

function getCachedDmTurns(brandKey, senderId) {
  const key = `${brandKey}:${senderId}`;
  return (dmMemoryCache.get(key) || []).map(t => ({ ...t }));
}

function setCachedDmTurns(brandKey, senderId, turns) {
  const key = `${brandKey}:${senderId}`;
  if (dmMemoryCache.has(key)) {
    dmMemoryCache.delete(key);
  } else if (dmMemoryCache.size >= MAX_DM_CACHE_THREADS) {
    const oldestKey = dmMemoryCache.keys().next().value;
    if (oldestKey) dmMemoryCache.delete(oldestKey);
  }
  dmMemoryCache.set(key, (turns || []).slice(-MAX_DM_CACHE_TURNS));
}

function mergeDmTurns(graphTurns, cachedTurns) {
  const merged = [...(graphTurns || [])];
  for (const ct of cachedTurns || []) {
    const exists = merged.some(gt => gt.role === ct.role && gt.text === ct.text);
    if (!exists) merged.push(ct);
  }
  return merged.slice(-10);
}

async function fetchDmContext(brand, senderId, isInstagram) {
  const cached = getCachedDmTurns(brand.key, senderId);
  const sid = String(senderId || '');
  if (!brand.token || !brand.fbPageId || !sid) {
    return { authorName: '', history: cached.slice(-10) };
  }

  const platformParam = isInstagram ? '&platform=instagram' : '';
  const fields = 'id,participants,messages.limit(12){id,from,message,created_time}';

  let thread = null;
  const directRes = await graphGet(
    `${brand.fbPageId}/conversations?user_id=${encodeURIComponent(sid)}${platformParam}&fields=${encodeURIComponent(fields)}`,
    brand.token,
    4000
  );
  if (directRes?.data?.length) {
    thread = directRes.data[0];
  } else {
    const listRes = await graphGet(
      `${brand.fbPageId}/conversations?${isInstagram ? 'platform=instagram&' : ''}fields=${encodeURIComponent(fields)}&limit=10`,
      brand.token,
      4000
    );
    const threads = listRes?.data || [];
    thread = threads.find(t =>
      (t.participants?.data || []).some(p => String(p.id) === sid) ||
      (t.messages?.data || []).some(m => String(m.from?.id || '') === sid)
    ) || null;
  }

  let authorName = '';
  const graphTurns = [];

  if (thread) {
    const ownSet = new Set([brand.fbPageId, brand.igAccountId].map(String).filter(Boolean));
    const participants = thread.participants?.data || [];
    const matchedParticipant =
      participants.find(p => String(p.id) === sid) ||
      participants.find(p => !ownSet.has(String(p.id)));
    if (matchedParticipant) {
      authorName = matchedParticipant.username
        ? `@${matchedParticipant.username}`
        : (matchedParticipant.name || '');
    }

    const msgs = [...(thread.messages?.data || [])]
      .filter(m => m && typeof m.message === 'string' && m.message.trim())
      .sort((a, b) => new Date(a.created_time || 0) - new Date(b.created_time || 0));

    for (const m of msgs) {
      const fromId = String(m.from?.id || '');
      const isOwn = ownSet.has(fromId);
      if (!isOwn && !authorName) {
        authorName = m.from?.username ? `@${m.from.username}` : (m.from?.name || '');
      }
      graphTurns.push({
        role: isOwn ? 'assistant' : 'user',
        text: m.message.trim()
      });
    }
  }

  if (!authorName) {
    const profile = await graphGet(`${sid}?fields=name,username`, brand.token, 2500);
    if (profile) {
      authorName = profile.username ? `@${profile.username}` : (profile.name || '');
    }
  }

  const history = mergeDmTurns(graphTurns, cached);
  return { authorName, history };
}

function buildNormalizedTurns(history = [], incomingText = '', defaultAuthor = '', tagAuthors = false) {
  const incomingTrimmed = String(incomingText || '').trim();
  const rawTurns = [];

  for (const h of history || []) {
    if (!h || typeof h.text !== 'string') continue;
    const rawText = h.text.trim();
    if (!rawText) continue;
    const role = (h.role === 'assistant' || h.role === 'model') ? 'model' : 'user';
    const formatted = (tagAuthors && role === 'user' && h.author)
      ? `[${h.author}]: ${rawText}`
      : rawText;
    rawTurns.push({ role, text: formatted, rawText });
  }

  // Avoid duplicating the current incoming message if Graph API already returned it as the last turn
  const last = rawTurns[rawTurns.length - 1];
  if (last && last.role === 'user' && last.rawText === incomingTrimmed) {
    rawTurns.pop();
  }

  const incomingFormatted = (tagAuthors && defaultAuthor)
    ? `[${defaultAuthor}]: ${incomingTrimmed}`
    : incomingTrimmed;
  rawTurns.push({ role: 'user', text: incomingFormatted, rawText: incomingTrimmed });

  const merged = [];
  for (const t of rawTurns) {
    if (merged.length > 0 && merged[merged.length - 1].role === t.role) {
      merged[merged.length - 1].text += `\n${t.text}`;
    } else {
      merged.push({ role: t.role, text: t.text });
    }
  }

  while (merged.length > 0 && merged[0].role !== 'user') {
    merged.shift();
  }

  return merged;
}

function buildSystemInstruction({ brand, mode, platform = 'instagram', authorName = '', contextText = '', hasHistory = false, userMemoryNote = '' }) {
  const isDm = mode === 'dm';
  const platformLabel = platform === 'facebook' ? 'Facebook' : 'Instagram';
  const lines = [
    brand.persona,
    `Canal actual: ${platformLabel} (${isDm ? 'Mensaje Directo privado' : 'Comentario público'}).`
  ];
  if (brand.key === 'inmueblex') {
    const utmSource = platform === 'facebook' ? 'facebook' : 'instagram';
    lines.push(
      'REGLA EDITORIAL INMUEBLEX: NUNCA menciones PROFECO, NOM-247 ni SIROC.',
      `Si compartes enlace web, usa https://www.inmueblex.com.mx/calculadora?utm_source=${utmSource}&utm_medium=social&utm_campaign=social_dm (o /construccion o /catalogo con los mismos UTM) o invita a WhatsApp 442 376 4776.`
    );
  } else if (brand.key === 'cami') {
    lines.push(
      'ESTILO OBLIGATORIO DE CAMI FERRARI (MODELO, NO ESCRITORA):',
      '- Habla siempre en primera persona como Cami (tú misma), con trato súper amigable, cálido y coqueto.',
      '- Sé MUY SIMPLE y breve al escribir, como chatea una modelo real en Instagram/Facebook (nada de textos largos, lenguaje rebuscado, poesía ni discursos).',
      isDm
        ? '- En DM: responde en 1 o 2 frases cortitas y coquetas (máximo 15-25 palabras), tuteando con naturalidad y con 1 o 2 emojis (ej. 😘, 😉, 🤍, ✨). Si preguntan algo, contesta directo y sigue la plática con picardía ligera.'
        : '- En comentarios: responde en 1 línea súper corta y coqueta (máximo 6-14 palabras + 1 o 2 emojis, ej. "Ay gracias guapo 😘✨", "Qué lindo eres, mándame DM 😉🤍").'
    );
  }

  if (authorName) {
    lines.push(`Usuario con el que interactúas: ${authorName}.`);
  }
  if (contextText) {
    lines.push(`Contenido de la publicación: "${String(contextText).trim().slice(0, 350)}"`);
  }
  if (userMemoryNote) {
    lines.push(`Memoria de interacciones previas con este usuario en la página:\n${userMemoryNote}`);
  }

  if (isDm) {
    lines.push(
      '',
      'REGLAS OBLIGATORIAS PARA DM:',
      '- Tienes el historial de la conversación en los mensajes anteriores: recuerda todo lo que ya se habló.',
      hasHistory
        ? '- Ya están en medio de una conversación activa: NO repitas saludos introductorios (nada de "¡Hola! Qué gusto saludarte...") ni vuelvas a preguntar datos que el usuario ya compartió.'
        : '- Saluda con calidez acorde a la marca y responde directo a su mensaje.',
      authorName ? `- Cuando sea natural, llama al usuario por su nombre (${authorName}).` : '',
      '- Responde en 2 a 3 líneas máximo, natural y sin inventar hechos ni promesas falsas.',
      '- Termina SIEMPRE con una pregunta abierta conectada directamente con lo que acaban de hablar para continuar la charla.',
      '- Devuelve SOLO el texto del mensaje, sin comillas ni explicaciones.'
    );
  } else {
    lines.push(
      '',
      'REGLAS OBLIGATORIAS PARA COMENTARIO:',
      '- Toma en cuenta el tema de la publicación, el historial del hilo de comentarios y con qué usuario hablas.',
      authorName
        ? `- Dirígete naturalmente al usuario (${authorName}); en Instagram puedes mencionarlo con @usuario dentro de un hilo o seguimiento.`
        : '',
      hasHistory
        ? '- Ya hay conversación previa en este hilo: responde dando continuidad directa al comentario más reciente sin repetir saludos genéricos.'
        : '- Si reconoces al usuario de interacciones previas en la página, mantén coherencia y cercanía.',
      '- Responde corto (1 a 2 líneas), natural en español, empático si el tema es sensible e invitando al diálogo sano.',
      '- Devuelve SOLO el texto de la respuesta, sin comillas ni explicaciones.'
    );
  }

  return lines.filter(Boolean).join('\n');
}

async function callGroq(systemInstruction, turns, groqKey, timeoutMs = 7000) {
  const messages = [
    { role: 'system', content: systemInstruction },
    ...turns.map(t => ({
      role: t.role === 'model' ? 'assistant' : 'user',
      content: t.text
    }))
  ];

  const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${groqKey}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      model: 'llama-3.3-70b-versatile',
      temperature: 0.7,
      max_tokens: 220,
      messages
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Groq ${res.status}: ${errText}`);
  }
  const data = await res.json();
  return (data.choices?.[0]?.message?.content || '').trim().replace(/^["']|["']$/g, '');
}

async function generateAIReply({
  brand,
  mode,
  platform = 'instagram',
  incomingText,
  authorName = '',
  contextText = '',
  history = [],
  userMemoryNote = '',
  timeoutMs = 7000
}) {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const isDm = mode === 'dm';
  const hasHistory = Array.isArray(history) && history.length > 0;

  const fallbackReply = isDm
    ? (hasHistory
      ? `¡Qué bueno seguir platicando${authorName ? `, ${authorName}` : ''}! Cuéntame un poco más de lo que buscas para ayudarte mejor en ${brand.name} ✨`
      : `¡Hola${authorName ? ` ${authorName}` : ''}! 👋 Qué gusto saludarte en ${brand.name}. Cuéntanos, ¿de qué tema te gustaría que hablemos hoy? ✨`)
    : `¡Gracias por comentar${authorName ? `, ${authorName}` : ''}, en ${brand.name}! ¿Tú qué opinas de este tema? 👇✨`;

  if (!groqKey && !geminiKey) {
    return fallbackReply;
  }

  const tagAuthors = !isDm && hasHistory;
  const turns = buildNormalizedTurns(history, incomingText, authorName, tagAuthors);
  const systemInstruction = buildSystemInstruction({
    brand,
    mode,
    platform,
    authorName,
    contextText,
    hasHistory,
    userMemoryNote
  });

  if (groqKey) {
    try {
      const groqReply = await callGroq(systemInstruction, turns, groqKey, timeoutMs);
      if (groqReply) return groqReply;
    } catch (err) {
      console.warn(`Groq error (${err.message}), intentando respaldo...`);
    }
  }

  if (geminiKey) {
    const models = ['gemini-3.1-flash-lite', 'gemini-3.5-flash', 'gemini-3.8-flash'];
    const contents = turns.map(t => ({ role: t.role, parts: [{ text: t.text }] }));
    for (const model of models) {
      try {
        const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${geminiKey}`;
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemInstruction }] },
            contents
          }),
          signal: AbortSignal.timeout(timeoutMs)
        });

        if (!res.ok) {
          const errText = await res.text();
          console.warn(`Gemini ${model} falló (${res.status}): ${errText.slice(0, 180)}`);
          continue;
        }

        const data = await res.json();
        const textPart = data.candidates?.[0]?.content?.parts?.find(p => p.text);
        const reply = (textPart?.text || '').trim().replace(/^["']|["']$/g, '');
        if (reply) return reply;
      } catch (err) {
        console.warn(`Gemini ${model} error de red (${err.message})`);
      }
    }
  }

  return fallbackReply;
}

async function handleMessagingEvent(event, entryId, ownIds, sourceField = 'messaging', isInstagram = true) {
  const senderId = event?.sender?.id;
  const recipientId = event?.recipient?.id;
  const isEcho = Boolean(event?.message?.is_echo);
  const text = event?.message?.text;
  const hasAttachments = Boolean(event?.message?.attachments?.length);

  console.log('DM_EVENT', JSON.stringify({
    sourceField,
    entryId,
    senderId,
    recipientId,
    isEcho,
    hasText: Boolean(text),
    hasAttachments
  }));

  if (!event || !event.message || isEcho) {
    console.log('DM_SKIP', JSON.stringify({ reason: isEcho ? 'is_echo' : 'no_message', entryId, senderId }));
    return null;
  }
  if (!senderId || !text || ownIds.has(String(senderId))) {
    console.log('DM_SKIP', JSON.stringify({ reason: !senderId ? 'no_sender' : !text ? 'no_text' : 'own_id', entryId, senderId, hasAttachments }));
    return null;
  }

  const brand = resolveBrand(entryId, recipientId);
  if (isUnsafeOrSpam(text)) {
    console.log('DM_SKIP', JSON.stringify({ reason: 'unsafe_or_spam', brand: brand.name, senderId }));
    return { skipped: 'unsafe_or_spam', brand: brand.name, senderId };
  }

  const platform = isInstagram ? 'instagram' : 'facebook';
  const dmCtx = await fetchDmContext(brand, senderId, isInstagram);
  console.log('DM_CONTEXT', JSON.stringify({
    brand: brand.name,
    platform,
    senderId,
    authorName: dmCtx.authorName,
    historyLen: dmCtx.history.length
  }));

  const replyText = await generateAIReply({
    brand,
    mode: 'dm',
    platform,
    incomingText: text,
    authorName: dmCtx.authorName,
    history: dmCtx.history
  });
  const result = await graphPost('me/messages', {
    recipient: { id: senderId },
    message: { text: replyText }
  }, brand.token);

  const nextCache = [...dmCtx.history];
  const cleanIn = text.trim();
  const lastCached = nextCache[nextCache.length - 1];
  if (!lastCached || lastCached.role !== 'user' || lastCached.text !== cleanIn) {
    nextCache.push({ role: 'user', text: cleanIn });
  }
  nextCache.push({ role: 'assistant', text: replyText });
  setCachedDmTurns(brand.key, senderId, nextCache);

  console.log('DM_REPLIED', JSON.stringify({
    brand: brand.name,
    senderId,
    messageId: result?.message_id || null,
    dryRun: Boolean(result?.dryRun)
  }));

  return { type: 'dm', brand: brand.name, senderId, replyText, result };
}

function ownUsernameMatches(fromUsername, ownUsernames) {
  return Boolean(fromUsername && ownUsernames.has(fromUsername));
}

async function fetchIgCommentContext(brand, commentId, mediaId, parentId, fromUsername) {
  let resolvedMediaId = mediaId ? String(mediaId) : '';
  let resolvedParentId = parentId ? String(parentId) : '';
  let contextText = '';

  if ((!resolvedMediaId || !resolvedParentId) && brand.token) {
    const meta = await graphGet(`${commentId}?fields=media{id,caption},parent_id`, brand.token, 3500);
    if (meta) {
      if (!resolvedMediaId && meta.media?.id) resolvedMediaId = String(meta.media.id);
      if (meta.media?.caption) contextText = meta.media.caption;
      if (!resolvedParentId && meta.parent_id) resolvedParentId = String(meta.parent_id);
    }
  }

  const [mediaData, parentData, mediaCommentsData] = await Promise.all([
    (!contextText && resolvedMediaId && brand.token)
      ? graphGet(`${resolvedMediaId}?fields=caption`, brand.token, 4000)
      : Promise.resolve(null),
    (resolvedParentId && brand.token)
      ? graphGet(`${resolvedParentId}?fields=id,text,username,timestamp,replies.limit(10){id,text,username,timestamp}`, brand.token, 4000)
      : Promise.resolve(null),
    (resolvedMediaId && fromUsername && brand.token)
      ? graphGet(`${resolvedMediaId}/comments?fields=id,text,username,timestamp,replies.limit(4){id,text,username,timestamp}&limit=25`, brand.token, 4000)
      : Promise.resolve(null)
  ]);

  if (!contextText && mediaData?.caption) contextText = mediaData.caption;

  const history = [];
  const threadSeenIds = new Set([String(commentId)]);
  if (parentData && parentData.text) {
    const items = [
      {
        id: String(parentData.id || resolvedParentId),
        text: parentData.text,
        username: (parentData.username || '').toLowerCase(),
        timestamp: parentData.timestamp || 0
      },
      ...((parentData.replies?.data || []).map(r => ({
        id: String(r.id || ''),
        text: r.text,
        username: (r.username || '').toLowerCase(),
        timestamp: r.timestamp || 0
      })))
    ]
      .filter(x => x.text && String(x.id) !== String(commentId))
      .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

    for (const x of items) {
      if (x.id) threadSeenIds.add(x.id);
      const isOwn = x.username && x.username === brand.igUsername;
      history.push({
        role: isOwn ? 'assistant' : 'user',
        author: x.username ? `@${x.username}` : '',
        text: x.text
      });
    }
  }

  const userPrior = [];
  if (mediaCommentsData?.data && fromUsername) {
    for (const c of mediaCommentsData.data) {
      const cId = String(c.id || '');
      const cUser = (c.username || '').toLowerCase();
      if (cUser === fromUsername && c.text && !threadSeenIds.has(cId)) {
        userPrior.push(`- "${c.text.trim().slice(0, 140)}"`);
      }
      for (const r of c.replies?.data || []) {
        const rId = String(r.id || '');
        const rUser = (r.username || '').toLowerCase();
        if (rUser === fromUsername && r.text && !threadSeenIds.has(rId)) {
          userPrior.push(`- "${r.text.trim().slice(0, 140)}"`);
        }
      }
      if (userPrior.length >= 3) break;
    }
  }

  return {
    parentId: resolvedParentId || null,
    contextText,
    history: history.slice(-10),
    userMemoryNote: userPrior.slice(0, 3).join('\n')
  };
}

async function handleIgCommentChange(value, entryId, ownIds, ownUsernames) {
  const commentId = value?.id;
  const text = value?.text;
  const fromId = value?.from?.id;
  const fromUsername = (value?.from?.username || '').toLowerCase();
  const brand = resolveBrand(entryId);

  console.log('IG_COMMENT_EVENT', JSON.stringify({ brand: brand.name, entryId, commentId, fromId, fromUsername, hasText: Boolean(text) }));

  if (!commentId || !text) return null;
  if ((fromId && ownIds.has(String(fromId))) || ownUsernameMatches(fromUsername, ownUsernames)) {
    console.log('IG_COMMENT_SKIP_OWN', JSON.stringify({ brand: brand.name, fromId, fromUsername }));
    return null;
  }
  if (isUnsafeOrSpam(text)) return { skipped: 'unsafe_or_spam', brand: brand.name, commentId };

  const ctx = await fetchIgCommentContext(brand, commentId, value?.media?.id, value?.parent_id, fromUsername);
  const authorHandle = value?.from?.username ? `@${value.from.username}` : '';

  console.log('COMMENT_CONTEXT', JSON.stringify({
    brand: brand.name,
    platform: 'instagram',
    commentId,
    targetReplyId: ctx.parentId || commentId,
    authorName: authorHandle,
    historyLen: ctx.history.length,
    hasPostContext: Boolean(ctx.contextText),
    hasUserMemory: Boolean(ctx.userMemoryNote)
  }));

  const replyText = await generateAIReply({
    brand,
    mode: 'comment',
    platform: 'instagram',
    incomingText: text,
    authorName: authorHandle,
    contextText: ctx.contextText,
    history: ctx.history,
    userMemoryNote: ctx.userMemoryNote
  });
  const replyTarget = ctx.parentId || commentId;
  const result = await graphPost(`${replyTarget}/replies`, { message: replyText }, brand.token);
  return { type: 'ig_comment', brand: brand.name, commentId, replyTarget, replyText, result };
}

async function fetchFbCommentContext(brand, commentId, postId, parentId, fromId) {
  const pid = postId ? String(postId) : '';
  const parId = parentId ? String(parentId) : '';
  const isReply = Boolean(parId && pid && parId !== pid);
  const fid = fromId ? String(fromId) : '';

  const [postData, parentData, postCommentsData] = await Promise.all([
    (pid && brand.token)
      ? graphGet(`${pid}?fields=message`, brand.token, 4000)
      : Promise.resolve(null),
    (isReply && brand.token)
      ? graphGet(`${parId}?fields=id,message,from,created_time,comments.limit(10){id,message,from,created_time}`, brand.token, 4000)
      : Promise.resolve(null),
    (pid && fid && brand.token)
      ? graphGet(`${pid}/comments?fields=id,message,from,created_time,comments.limit(4){id,message,from,created_time}&limit=25`, brand.token, 4000)
      : Promise.resolve(null)
  ]);

  const contextText = postData?.message || '';
  const history = [];
  const threadSeenIds = new Set([String(commentId)]);

  if (parentData && parentData.message) {
    const items = [
      {
        id: String(parentData.id || parId),
        message: parentData.message,
        fromId: String(parentData.from?.id || ''),
        fromName: parentData.from?.name || '',
        created_time: parentData.created_time || 0
      },
      ...((parentData.comments?.data || []).map(r => ({
        id: String(r.id || ''),
        message: r.message,
        fromId: String(r.from?.id || ''),
        fromName: r.from?.name || '',
        created_time: r.created_time || 0
      })))
    ]
      .filter(x => x.message && String(x.id) !== String(commentId))
      .sort((a, b) => new Date(a.created_time || 0) - new Date(b.created_time || 0));

    for (const x of items) {
      if (x.id) threadSeenIds.add(x.id);
      const isOwn = x.fromId && x.fromId === String(brand.fbPageId);
      history.push({
        role: isOwn ? 'assistant' : 'user',
        author: x.fromName,
        text: x.message
      });
    }
  }

  const userPrior = [];
  if (postCommentsData?.data && fid) {
    for (const c of postCommentsData.data) {
      const cId = String(c.id || '');
      if (String(c.from?.id || '') === fid && c.message && !threadSeenIds.has(cId)) {
        userPrior.push(`- "${c.message.trim().slice(0, 140)}"`);
      }
      for (const r of c.comments?.data || []) {
        const rId = String(r.id || '');
        if (String(r.from?.id || '') === fid && r.message && !threadSeenIds.has(rId)) {
          userPrior.push(`- "${r.message.trim().slice(0, 140)}"`);
        }
      }
      if (userPrior.length >= 3) break;
    }
  }

  return {
    isReply,
    replyTarget: isReply ? parId : commentId,
    contextText,
    history: history.slice(-10),
    userMemoryNote: userPrior.slice(0, 3).join('\n')
  };
}

async function handleFbCommentChange(value, entryId, ownIds) {
  const brand = resolveBrand(entryId);
  console.log('FB_FEED_EVENT', JSON.stringify({
    brand: brand.name,
    entryId,
    item: value?.item,
    verb: value?.verb,
    commentId: value?.comment_id,
    fromId: value?.from?.id,
    fromName: value?.from?.name,
    hasMessage: Boolean(value?.message)
  }));

  if (value?.item !== 'comment' || value?.verb !== 'add') return null;
  const commentId = value?.comment_id;
  const text = value?.message;
  const fromId = value?.from?.id;

  if (!commentId || !text) return null;
  if (fromId && ownIds.has(String(fromId))) {
    console.log('FB_COMMENT_SKIP_OWN', JSON.stringify({ brand: brand.name, fromId }));
    return null;
  }

  if (isUnsafeOrSpam(text)) return { skipped: 'unsafe_or_spam', brand: brand.name, commentId };

  const ctx = await fetchFbCommentContext(brand, commentId, value?.post_id, value?.parent_id, fromId);
  const authorName = value?.from?.name || '';

  console.log('COMMENT_CONTEXT', JSON.stringify({
    brand: brand.name,
    platform: 'facebook',
    commentId,
    targetReplyId: ctx.replyTarget,
    authorName,
    historyLen: ctx.history.length,
    hasPostContext: Boolean(ctx.contextText),
    hasUserMemory: Boolean(ctx.userMemoryNote)
  }));

  const replyText = await generateAIReply({
    brand,
    mode: 'comment',
    platform: 'facebook',
    incomingText: text,
    authorName,
    contextText: ctx.contextText,
    history: ctx.history,
    userMemoryNote: ctx.userMemoryNote
  });
  const result = await graphPost(`${ctx.replyTarget}/comments`, { message: replyText }, brand.token);
  return { type: 'fb_comment', brand: brand.name, commentId, replyTarget: ctx.replyTarget, replyText, result };
}

async function processWebhookPayload(body) {
  const brands = buildBrandRegistry();
  const ownIds = new Set(brands.flatMap(b => [b.fbPageId, b.igAccountId]).filter(Boolean).map(String));
  const ownUsernames = new Set(brands.map(b => b.igUsername).filter(Boolean));
  const actions = [];

  if (!body || !Array.isArray(body.entry)) return actions;

  const isInstagramObject = body.object === 'instagram';

  console.log('WEBHOOK_INCOMING', JSON.stringify({
    object: body.object,
    entries: body.entry.map(e => ({
      id: e.id,
      messaging: Array.isArray(e.messaging) ? e.messaging.length : 0,
      standby: Array.isArray(e.standby) ? e.standby.length : 0,
      changes: Array.isArray(e.changes) ? e.changes.map(c => c.field) : []
    }))
  }));

  for (const entry of body.entry) {
    const entryId = entry.id;

    if (Array.isArray(entry.messaging) && entry.messaging.length > 0) {
      for (const msgEvent of entry.messaging) {
        const res = await handleMessagingEvent(msgEvent, entryId, ownIds, 'messaging', isInstagramObject);
        if (res) actions.push(res);
      }
    } else if (Array.isArray(entry.standby) && entry.standby.length > 0) {
      for (const standbyEvent of entry.standby) {
        const res = await handleMessagingEvent(standbyEvent, entryId, ownIds, 'standby', isInstagramObject);
        if (res) actions.push(res);
      }
    }

    if (Array.isArray(entry.changes)) {
      for (const change of entry.changes) {
        if (body.object === 'instagram' && change.field === 'comments') {
          const res = await handleIgCommentChange(change.value, entryId, ownIds, ownUsernames);
          if (res) actions.push(res);
        } else if (body.object === 'page' && change.field === 'feed') {
          const res = await handleFbCommentChange(change.value, entryId, ownIds);
          if (res) actions.push(res);
        }
      }
    }
  }

  return actions;
}

module.exports = async function handler(req, res) {
  if (req.method === 'GET') {
    const mode = req.query['hub.mode'];
    const token = req.query['hub.verify_token'];
    const challenge = req.query['hub.challenge'];

    if (mode === 'subscribe' && token && token === process.env.META_VERIFY_TOKEN) {
      return res.status(200).send(challenge);
    }
    return res.status(403).json({ error: 'Verification token mismatch' });
  }

  if (req.method === 'POST') {
    try {
      const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body || {});
      const sig = req.headers['x-hub-signature-256'];
      if (!verifyMetaSignature(rawBody, sig, process.env.META_APP_SECRET)) {
        return res.status(401).json({ error: 'Invalid X-Hub-Signature-256' });
      }

      const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
      const actions = await processWebhookPayload(body);
      return res.status(200).json({ status: 'EVENT_RECEIVED', processed: actions.length, actions });
    } catch (err) {
      console.error('Webhook error:', err);
      return res.status(200).json({ status: 'EVENT_RECEIVED', error: err.message });
    }
  }

  return res.status(405).json({ error: 'Method not allowed' });
};

module.exports.processWebhookPayload = processWebhookPayload;
module.exports.isUnsafeOrSpam = isUnsafeOrSpam;
module.exports.verifyMetaSignature = verifyMetaSignature;
module.exports.resolveBrand = resolveBrand;
module.exports.buildBrandRegistry = buildBrandRegistry;
module.exports.generateAIReply = generateAIReply;
module.exports.buildNormalizedTurns = buildNormalizedTurns;
module.exports.fetchDmContext = fetchDmContext;
module.exports._clearDmMemoryCache = () => dmMemoryCache.clear();
