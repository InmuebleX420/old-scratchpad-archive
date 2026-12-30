const fs = require('fs');
const path = require('path');

// Asegurar resolución de módulos en entorno local
if (process.platform === 'win32') {
  const dailyModules = path.join(__dirname, '..', 'daily-jesus', 'node_modules');
  const rootModules = path.join(__dirname, '..', 'node_modules');
  process.env.NODE_PATH = [dailyModules, rootModules].filter(p => fs.existsSync(p)).join(path.delimiter);
  require('module').Module._initPaths();
}

const { GoogleGenAI } = require('@google/genai');

function getApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envPath)) {
    const content = fs.readFileSync(envPath, 'utf8');
    const match = content.match(/^GEMINI_API_KEY=(.+)$/m);
    if (match && match[1]) return match[1].trim();
  }
  return '';
}

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

/**
 * Carga el catálogo verificado de lugares reales de Querétaro + negocios autorizados en authorized-spots/
 */
function loadVerifiedPlaces() {
  const places = [];

  // 1. Catálogo base verificado de Wikimedia Commons
  const catalogPath = path.join(__dirname, 'places-catalog.json');
  if (fs.existsSync(catalogPath)) {
    try {
      const raw = JSON.parse(fs.readFileSync(catalogPath, 'utf8'));
      if (Array.isArray(raw.places)) {
        places.push(...raw.places.filter(p => Array.isArray(p.photos) && p.photos.length >= 4));
      }
    } catch (e) {
      console.warn('[Curator] Error leyendo places-catalog.json:', e.message);
    }
  }

  // 2. Negocios/restaurantes con fotos reales autorizadas por el propietario
  const authDir = path.join(__dirname, 'authorized-spots');
  if (fs.existsSync(authDir)) {
    for (const entry of fs.readdirSync(authDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue;
      const folder = path.join(authDir, entry.name);
      const infoPath = path.join(folder, 'info.json');
      if (!fs.existsSync(infoPath)) continue;
      try {
        const info = JSON.parse(fs.readFileSync(infoPath, 'utf8'));
        const photoFiles = fs.readdirSync(folder)
          .filter(f => /\.(jpe?g|png|webp)$/i.test(f))
          .sort()
          .map(f => ({
            title: f,
            localPath: path.join(folder, f)
          }));
        if (photoFiles.length >= 4) {
          places.push({
            id: `auth-${entry.name}`,
            name: info.name || entry.name,
            zone: info.zone || 'Querétaro',
            slots: Array.isArray(info.slots) && info.slots.length > 0 ? info.slots : [1, 2, 3, 4, 5, 6, 7, 8, 9],
            pillarHint: info.pillarHint || 'Lugar recomendado con fotos reales autorizadas en Querétaro',
            source: 'authorized_local',
            photos: photoFiles
          });
        }
      } catch (e) {
        console.warn(`[Curator] Error cargando negocio autorizado ${entry.name}:`, e.message);
      }
    }
  }

  return places;
}

/**
 * Elige UN lugar verificado del catálogo para el turno, evitando repeticiones recientes.
 */
function pickVerifiedPlace(slotNumber, recentIds = [], customTopic = null) {
  const allPlaces = loadVerifiedPlaces();
  if (allPlaces.length === 0) {
    throw new Error('No hay lugares verificados en places-catalog.json ni en authorized-spots/.');
  }

  // Si se pidió un tema específico, buscar coincidencia en el catálogo verificado
  if (customTopic) {
    const q = customTopic.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const match = allPlaces.find(p => {
      const hay = `${p.id} ${p.name} ${p.zone} ${p.pillarHint}`.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      return hay.includes(q);
    });
    if (match) return match;
  }

  const slotNum = Number(slotNumber);
  // Priorizar negocios autorizados o lugares del turno que no hayan salido recientemente
  let candidates = allPlaces.filter(p => p.slots.includes(slotNum) && !recentIds.includes(p.id));
  if (candidates.length === 0) {
    candidates = allPlaces.filter(p => !recentIds.includes(p.id));
  }
  if (candidates.length === 0) {
    candidates = allPlaces.filter(p => p.slots.includes(slotNum));
  }
  if (candidates.length === 0) {
    candidates = allPlaces;
  }

  // Selección determinista con variación para no repetir el mismo orden
  const idx = Math.floor(Math.random() * candidates.length);
  return candidates[idx];
}

/**
 * Genera una noticia o guía curada para Querétaro SIEMPRE anclada a un lugar real con fotos verificadas.
 */
async function curateNewsForSlot(slotNumber = 1, customTopic = null) {
  const slotConfig = config.scheduleSlots.find(s => s.slot === Number(slotNumber)) || config.scheduleSlots[0];

  // Cargar historial reciente de lugares para no repetir
  const recentHistoryFile = path.join(__dirname, 'news-history.json');
  let recentIds = [];
  if (fs.existsSync(recentHistoryFile)) {
    try {
      const histData = JSON.parse(fs.readFileSync(recentHistoryFile, 'utf8'));
      recentIds = Array.isArray(histData) ? histData : (histData.recentIds || histData.recent || []);
    } catch (e) {}
  }

  // 1. ELEGIR PRIMERO EL LUGAR REAL VERIFICADO CON FOTOS
  const selectedPlace = pickVerifiedPlace(slotConfig.slot, recentIds, customTopic);
  console.log(`📌 [Curator] Lugar verificado seleccionado: "${selectedPlace.name}" (${selectedPlace.photos.length} fotos reales disponibles)`);

  const temporalGuidance = {
    1: 'MOMENTO: Amanecer (06:00 AM). Saludo: "¡Amanece Querétaro!" o "¡Arrancamos tempranito!". Enfoque: Primera hora, aire fresco, paseo matutino o vista del amanecer.',
    2: 'MOMENTO: Mañana activa (08:00 AM). Saludo: "¡Buenos días, Querétaro!". Enfoque: Mañana fresca, movilidad en la ciudad y planes para arrancar el día.',
    3: 'MOMENTO: Media Mañana (10:00 AM). Saludo: "¡A media mañana en Querétaro!". Enfoque: Paseo cultural, caminatas sin calor, arquitectura y rincones fotogénicos.',
    4: 'MOMENTO: Mediodía (12:00 PM). Saludo: "¡Llegamos al mediodía en Querétaro!". Enfoque: Planes de mediodía, compras, plazas, cultura o escapada cercana.',
    5: 'MOMENTO: Hora de la Comida / Tarde (02:00 PM). Saludo OBLIGATORIO: "¡Buenas tardes, Querétaro!" o "¡Llegó la hora de la tarde!". PROHIBIDO decir "buenos días" o "amanece".',
    6: 'MOMENTO: Tarde Casual (04:00 PM). Saludo: "¡Qué buena tarde en Querétaro!". Enfoque: Paseo relajado de tarde, plazas, jardines, pueblos mágicos y ambiente familiar.',
    7: 'MOMENTO: Atardecer y Retorno (06:00 PM). Saludo: "¡Cae la tarde en Querétaro!". Enfoque: Atardecer dorado, miradores, hora de salida y vistas imperdibles.',
    8: 'MOMENTO: Noche (08:00 PM). Saludo: "¡Buenas noches, Querétaro!". Enfoque: Arquitectura iluminada, paseo nocturno, ambiente tranquilo y planes de noche.',
    9: 'MOMENTO: Cierre Nocturno (10:00 PM). Saludo: "¡Para cerrar la noche en Querétaro!". Enfoque: Encanto nocturno, luces de la ciudad, agenda del fin de semana y buenas noches.'
  };

  const currentTemporal = temporalGuidance[slotConfig.slot] || 'Buenas tardes, Querétaro';

  const systemInstruction = `Eres el editor y narrador de "Trendy Querétaro" (@trendyqueretaro), la guía local más auténtica y vista de Querétaro en TikTok, Instagram y Facebook Reels.

REGLAS CRÍTICAS DE VERACIDAD VISUAL:
1. HABLA ÚNICAMENTE DEL LUGAR EXACTO QUE SE TE INDICA ("${selectedPlace.name}" en "${selectedPlace.zone}").
2. PROHIBIDO inventar nombres de restaurantes, cafeterías o platillos de negocios que no estén en el lugar asignado, porque el video mostrará fotografías REALES de "${selectedPlace.name}".
3. Si el lugar es un espacio público, plaza, templo, mirador o Pueblo Mágico, describe su arquitectura, ambiente, historia breve, qué hacer ahí, mejor hora para visitarlo y qué disfrutar en sus alrededores sin inventar marcas privadas.
4. DURACIÓN DEL GUIÓN (voiceScript): Entre 95 y 125 palabras (~38 a 48 segundos al hablarse).
5. CERO ANGLICISMOS EN LA VOZ: nada de "vibe", "spot", "aesthetic", "rooftop", "cool", "date", "brunch", "shopping". Usa español mexicano natural y cálido.
6. Cero nota roja o política partidista. Solo orgullo queretano, planes reales, arquitectura, cultura y estilo de vida.`;

  const prompt = `Genera el guion y copy para el TURNO ${slotConfig.slot} (${slotConfig.label}) hablando EXCLUSIVAMENTE sobre este lugar real de Querétaro:
- Lugar exacto: ${selectedPlace.name}
- Zona: ${selectedPlace.zone}
- Enfoque real del lugar: ${selectedPlace.pillarHint}
- ${currentTemporal}
- Fotografías reales que aparecerán en el video: ${selectedPlace.photos.slice(0, 4).map(p => p.title).join(' | ')}

Devuelve ÚNICAMENTE un objeto JSON válido con esta estructura exacta:
{
  "slot": ${slotConfig.slot},
  "pillar": "${slotConfig.pillar}",
  "badge": "${slotConfig.badge}",
  "zone": "${selectedPlace.zone}",
  "headline": "Titular fresco y directo sobre ${selectedPlace.name} (máx 52 caracteres)",
  "subtitle": "Dato clave o por qué visitar ${selectedPlace.name} (máx 82 caracteres)",
  "voiceScript": "Guión de 95 a 125 palabras en español mexicano natural, acorde a la hora del turno, hablando 100% de ${selectedPlace.name} y cerrando con 1 oración natural invitando a comentar si ya lo conocen o con quién irían, compartir el video con su acompañante y seguir a Trendy Querétaro.",
  "caption": "Copy completo con emojis, datos reales de ${selectedPlace.name}, ubicación (${selectedPlace.zone}), mejor horario o consejo práctico, una pregunta local para comentar, invitación a compartir con alguien en Querétaro + seguir a Trendy Querétaro (puedes usar '${config.editorialStyle.callToAction}') y hashtags locales."
}`;

  let data = null;

  try {
    const ai = new GoogleGenAI({ apiKey: getApiKey() });
    const res = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json'
      }
    });
    const text = res.text.trim();
    data = JSON.parse(text);
  } catch (err) {
    console.warn(`[Curator] Gemini no disponible (${err.message.slice(0, 120)}), usando guion editorial verificado para "${selectedPlace.name}".`);
    data = buildFallbackForPlace(slotConfig, selectedPlace);
  }

  // Anclar SIEMPRE los metadatos y fotos reales verificadas del lugar elegido
  data.slot = slotConfig.slot;
  data.pillar = data.pillar || slotConfig.pillar;
  data.badge = data.badge || slotConfig.badge;
  data.zone = selectedPlace.zone;
  data.placeId = selectedPlace.id;
  data.placeName = selectedPlace.name;
  data.photoSource = selectedPlace.source;
  data.verifiedPhotos = selectedPlace.photos;
  data.searchKeyword = selectedPlace.name;

  // Guardar historial de lugares usados para rotar sin repetir
  try {
    const updatedIds = [...recentIds.filter(id => id !== selectedPlace.id), selectedPlace.id].slice(-12);
    fs.writeFileSync(recentHistoryFile, JSON.stringify({ lastUpdated: new Date().toISOString(), recentIds: updatedIds }, null, 2), 'utf8');
  } catch (e) {}

  return data;
}

function buildFallbackForPlace(slotConfig, place) {
  const greetings = {
    1: '¡Amanece Querétaro!',
    2: '¡Buenos días, Querétaro!',
    3: '¡A media mañana en Querétaro!',
    4: '¡Llegamos al mediodía en Querétaro!',
    5: '¡Buenas tardes, Querétaro!',
    6: '¡Qué buena tarde en Querétaro!',
    7: '¡Cae la tarde en Querétaro!',
    8: '¡Buenas noches, Querétaro!',
    9: '¡Para cerrar la noche en Querétaro!'
  };

  const closings = {
    1: 'Coméntanos si ya visitaste este rincón, compártelo con quien quieres empezar la mañana y síguenos en Trendy Querétaro para descubrir más lugares reales.',
    2: 'Cuéntanos en comentarios con quién vendrías hoy, comparte este video con esa persona y síguenos en Trendy Querétaro para más planes locales.',
    3: 'Comenta si ya lo conocías, guarda y comparte este recorrido para tu próxima salida y síguenos en Trendy Querétaro para conocer más joyas del estado.',
    4: 'Dinos en comentarios cuál es tu zona favorita de Querétaro, comparte este plan y síguenos en Trendy Querétaro.',
    5: 'Coméntanos con quién te lanzas esta tarde, compártele este video y síguenos en Trendy Querétaro para no perderte ni un plan.',
    6: 'Cuéntanos abajo qué otro lugar quieres ver, compártelo con tu persona favorita y síguenos en Trendy Querétaro para más recomendaciones.',
    7: 'Comenta cómo disfrutas el atardecer en la ciudad, comparte esta vista y síguenos en Trendy Querétaro.',
    8: 'Etiqueta en comentarios a tu acompañante ideal para esta noche, compártele el video y síguenos en Trendy Querétaro para más planes.',
    9: 'Cuéntanos en comentarios qué plan te falta por hacer en Querétaro, comparte este video y síguenos en Trendy Querétaro para descubrir lo mejor del estado.'
  };

  const greeting = greetings[slotConfig.slot] || '¡Hola, Querétaro!';
  const closing = closings[slotConfig.slot] || 'Síguenos en Trendy Querétaro para descubrir más rincones reales de la ciudad.';

  const cleanName = place.name.replace(/\s*\([^)]*\)/g, '').trim();
  const baseHeadline = `${cleanName}, imperdible en Querétaro`;
  const headline = baseHeadline.length <= 52 ? baseHeadline : cleanName;
  const subtitle = place.pillarHint.length <= 82
    ? place.pillarHint
    : place.pillarHint.slice(0, 82).replace(/\s+\S*$/, '').trim();

  // Badge coherente con lugares públicos vs restaurantes autorizados
  const publicBadges = {
    1: '☀️ AMANECER EN QUERÉTARO',
    2: '📍 MAÑANA EN QUERÉTARO',
    3: '🏛️ RECORRIDO QUERETANO',
    4: '🏙️ QUERÉTARO AL MEDIODÍA',
    5: '✨ PLAN DE TARDE EN QRO',
    6: '🌿 TARDE EN QUERÉTARO',
    7: '🌅 ATARDECER EN QUERÉTARO',
    8: '✨ QUERÉTARO DE NOCHE',
    9: '🌙 NOCHE EN QUERÉTARO'
  };
  const badge = place.source === 'authorized_local' ? slotConfig.badge : (publicBadges[slotConfig.slot] || slotConfig.badge);

  const voiceScript = `${greeting} Hoy te llevamos a recorrer uno de los rincones más emblemáticos de nuestro estado: ${cleanName}, ubicado en ${place.zone}. Este lugar enamora a locales y visitantes por igual gracias a su encanto auténtico: ${place.pillarHint.toLowerCase()}. Ya sea que vengas a caminar con calma, tomar fotografías increíbles de su arquitectura y paisajes, o simplemente desconectarte un rato del ritmo diario, aquí siempre encuentras un ambiente único que refleja la identidad queretana. Te recomendamos visitarlo con tiempo para disfrutar cada detalle de sus alrededores y vivir la experiencia completa. ${closing}`;

  const caption = `${badge} | 📍 ${place.zone}\n\n${greeting} Si buscas un plan auténtico en Querétaro, ${cleanName} siempre es una gran elección.\n\n✨ LO MEJOR DE ESTE LUGAR:\n• ${place.pillarHint}.\n• Escenario real perfecto para caminar, desconectarte y tomar grandes fotos.\n• Ubicación: ${place.zone}.\n\n${config.editorialStyle.callToAction}\n\n#TrendyQueretaro #Queretaro #Qro #TurismoQueretaro #LugaresDeQueretaro #Mexico`;

  return {
    slot: slotConfig.slot,
    pillar: slotConfig.pillar,
    badge,
    zone: place.zone,
    headline,
    subtitle,
    voiceScript,
    caption
  };
}

module.exports = { curateNewsForSlot, loadVerifiedPlaces };
