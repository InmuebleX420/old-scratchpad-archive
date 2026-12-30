/**
 * Despachador Automático Diario para "Mi Zodiaco Hoy" (@mizodiacohoy)
 * Estrategia Oficial: 4 Reels Diarios por Elemento (Fuego, Tierra, Aire, Agua)
 * Duración óptima: ~25-70s cada uno (<90s, 100% compatible con Reels y TikTok sin degradación)
 * 1. Genera predicciones del día con Gemini 3.8 Flash
 * 2. Renderiza los 4 Reels de Elementos con FFmpeg (+faststart, voz mexicana y música cósmica 432Hz)
 * 3. Prepara copies individuales con hashtags específicos
 * 4. Programa o publica en Buffer (Instagram Reels, TikTok, Facebook Reels)
 * 5. Sistema Anti-Duplicados e Idempotencia Estricta (history_published.json + lock file)
 */

const fs = require('fs');
const path = require('path');

// Asegurar resolución de módulos en entorno local si existen en subproyectos
if (process.platform === 'win32') {
  const localModules = path.join(__dirname, '..', 'daily-jesus', 'node_modules');
  if (fs.existsSync(localModules)) {
    process.env.NODE_PATH = (process.env.NODE_PATH ? process.env.NODE_PATH + path.delimiter : '') + localModules;
    require('module').Module._initPaths();
  }
}

const { generateDailyPackage } = require('./script_generator');
const { renderAll4Elements } = require('./video_renderer');
const { scheduleAll4Elements, scheduleElementReel } = require('./publisher');
const { generateDailyThumbnail } = require('./thumbnail_generator');

const HISTORY_FILE = path.join(__dirname, 'history_published.json');
const LOCK_FILE = path.join(__dirname, '.dispatch_lock');

function getCstDateSlug(d = new Date()) {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Mexico_City',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(d);
  } catch (e) {
    return d.toISOString().slice(0, 10);
  }
}

function loadHistory() {
  if (fs.existsSync(HISTORY_FILE)) {
    try {
      return JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'));
    } catch (e) {
      console.warn('⚠️ No se pudo leer history_published.json, iniciando nuevo registro:', e.message);
    }
  }
  return {};
}

function saveHistory(history) {
  try {
    fs.writeFileSync(HISTORY_FILE, JSON.stringify(history, null, 2), 'utf8');
  } catch (e) {
    console.error('❌ Error guardando history_published.json:', e.message);
  }
}

async function runDailyDispatcher(targetDate = new Date(), options = {}) {
  const isForce = options.force || process.argv.includes('--force');
  const autoSchedule = options.schedule || options.publish;
  const isImmediate = options.immediate || options.publish;
  const scheduleMode = isImmediate ? 'shareNow' : 'customScheduled';
  const dateSlug = getCstDateSlug(targetDate);

  console.log(`\n======================================================`);
  console.log(`🚀 INICIANDO DESPACHO DIARIO: MI ZODIACO HOY (4 ELEMENTOS)`);
  console.log(`Fecha objetivo (CST): ${dateSlug}`);
  console.log(`Modo despacho Buffer: ${autoSchedule ? scheduleMode.toUpperCase() : 'NO DESPACHAR'}`);
  if (isForce) console.log(`⚡ MODO FORCE ACTIVADO: Omitiendo comprobación de duplicados.`);
  console.log(`======================================================\n`);

  // 1. SISTEMA ANTI-DUPLICADOS (IDEMPOTENCIA ESTRICTA)
  const history = loadHistory();
  if (!isForce && history[dateSlug] && (history[dateSlug].status === 'DISPATCHED' || history[dateSlug].status === 'SCHEDULED')) {
    const prev = history[dateSlug];
    console.log(`🛑 [IDEMPOTENCIA ACTIVADA] Los 4 horóscopos para la fecha ${dateSlug} YA fueron ${prev.status === 'SCHEDULED' ? 'programados' : 'publicados'} con éxito.`);
    console.log(`   Despacho previo registrado: ${prev.dispatchedAt}`);
    console.log(`   Elementos emitidos: ${prev.elements?.join(', ') || 'Fuego, Tierra, Aire, Agua'}`);
    console.log(`   Canales: Instagram, Facebook, TikTok`);
    console.log(`\n⏩ Omitiendo ejecución para evitar publicaciones duplicadas.`);
    console.log(`   (Si requieres forzar una nueva publicación manual, usa el parámetro --force).\n`);
    return { skipped: true, reason: 'ALREADY_DISPATCHED', dateSlug, dispatchedAt: prev.dispatchedAt };
  }

  // 2. CONTROL DE CONCURRENCIA (LOCK FILE)
  if (fs.existsSync(LOCK_FILE)) {
    try {
      const lockStat = fs.statSync(LOCK_FILE);
      const ageMinutes = (Date.now() - lockStat.mtimeMs) / 1000 / 60;
      if (ageMinutes < 25) {
        console.warn(`⚠️ [BLOQUEO ACTIVO] Hay otro despacho en ejecución iniciado hace ${ageMinutes.toFixed(1)} min.`);
        console.warn(`   Omitiendo este proceso para evitar colisiones y publicaciones dobles.\n`);
        return { skipped: true, reason: 'LOCK_ACTIVE', ageMinutes };
      }
    } catch (e) {
      // Ignorar error de stat y continuar
    }
  }

  // Activar candado de ejecución
  try {
    fs.writeFileSync(LOCK_FILE, JSON.stringify({ startedAt: new Date().toISOString(), dateSlug }), 'utf8');
  } catch (e) {
    // Continúa si no puede escribir lock
  }

  try {
    // 3. Generar contenido y guiones
    const pkg = await generateDailyPackage(targetDate);
    const pkgFile = path.join(__dirname, `horoscopo_${dateSlug}.json`);
    fs.writeFileSync(pkgFile, JSON.stringify(pkg, null, 2), 'utf8');
    console.log(`✅ Contenido generado y guardado en: ${pkgFile}`);

    // 4. Renderizar los 4 Reels de Elementos
    console.log(`\n🎬 Renderizando los 4 Reels de Elementos (Fuego, Tierra, Aire, Agua)...`);
    const renderResults = await renderAll4Elements(pkgFile);

    // 5. Generar miniatura oficial
    const thumbFile = path.join(__dirname, 'assets', `miniatura_${dateSlug}.jpg`);
    generateDailyThumbnail(pkg.astralContent.dateTitle, thumbFile);

    // 6. Preparar payload para Buffer
    const elementsPayload = renderResults.map(r => ({
      element: r.element,
      videoPath: r.finalOutputPath,
      caption: (pkg.elementCaptions && pkg.elementCaptions[r.element]) || pkg.socialCaption
    }));

    // Guardar copies en disco
    const copiesFile = path.join(__dirname, `copies_elementos_${dateSlug}.json`);
    fs.writeFileSync(copiesFile, JSON.stringify(pkg.elementCaptions, null, 2), 'utf8');

    // 7. Publicar / Programar en Buffer
    let bufferResults = null;
    if (autoSchedule) {
      console.log(`\n📡 Despachando los 4 Reels a Buffer (${scheduleMode})...`);
      bufferResults = await scheduleAll4Elements(elementsPayload, dateSlug, scheduleMode);

      // 8. REGISTRAR EN EL HISTORIAL INMUTABLE DE PUBLICACIONES
      history[dateSlug] = {
        dateStr: dateSlug,
        status: (scheduleMode === 'customScheduled') ? 'SCHEDULED' : 'DISPATCHED',
        dispatchedAt: new Date().toISOString(),
        mode: scheduleMode,
        targetTime: (scheduleMode === 'customScheduled') ? `${dateSlug}T12:00:00.000Z (06:00 AM CST)` : 'IMMEDIATE',
        elements: renderResults.map(r => r.element),
        channels: ['instagram', 'facebook', 'tiktok'],
        bufferResults: bufferResults
      };
      saveHistory(history);
      console.log(`🔒 [IDEMPOTENCIA SELLADA] Fecha ${dateSlug} registrada en history_published.json.`);
    }

    console.log(`\n======================================================`);
    console.log(`🎉 DESPACHO COMPLETADO EXITOSAMENTE`);
    console.log(`Reels renderizados: ${renderResults.map(r => r.element).join(', ')}`);
    console.log(`======================================================\n`);

    return { pkgFile, renderResults, bufferResults };
  } finally {
    // Liberar candado siempre
    if (fs.existsSync(LOCK_FILE)) {
      try { fs.unlinkSync(LOCK_FILE); } catch (e) {}
    }
  }
}

function getCstHour(d = new Date()) {
  try {
    const h = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Mexico_City',
      hour: '2-digit',
      hour12: false
    }).format(d);
    return parseInt(h, 10) % 24;
  } catch (e) {
    return (d.getUTCHours() + 18) % 24;
  }
}

if (require.main === module) {
  const isPublish = process.argv.includes('--publish');
  const isSchedule = process.argv.includes('--schedule');
  const isForce = process.argv.includes('--force');
  const isAutoSmart = process.argv.includes('--auto-smart');

  let targetDate = new Date();
  const dateIdx = process.argv.indexOf('--date');
  if (dateIdx !== -1 && process.argv[dateIdx + 1]) {
    targetDate = new Date(`${process.argv[dateIdx + 1]}T12:00:00.000Z`);
  } else if (isAutoSmart) {
    const now = new Date();
    const todaySlug = getCstDateSlug(now);
    const cstHour = getCstHour(now);
    const history = loadHistory();
    const todayDone = Boolean(history[todaySlug] && (history[todaySlug].status === 'DISPATCHED' || history[todaySlug].status === 'SCHEDULED'));

    console.log(`🧭 [AUTO-SMART] Hoy CST: ${todaySlug} | Hora CST: ${String(cstHour).padStart(2, '0')}:00 | Hoy ya despachado: ${todayDone}`);

    if (!todayDone) {
      // Prioridad absoluta: si HOY aún no se ha despachado, despachar HOY (nunca saltarse un día)
      console.log(`🎯 [AUTO-SMART] Objetivo seleccionado: HOY (${todaySlug}).`);
      targetDate = now;
    } else if (cstHour >= 18) {
      // Si HOY ya está cubierto y ya es noche en México (>= 6:00 PM CST), pre-programar MAÑANA para las 6:00 AM CST
      targetDate = new Date(now.getTime() + 24 * 60 * 60 * 1000);
      console.log(`🌙 [AUTO-SMART] Hoy ya cubierto y es de noche. Objetivo seleccionado: MAÑANA (${getCstDateSlug(targetDate)}).`);
    } else {
      // Hoy ya está cubierto y aún es de día: salir limpiamente sin duplicar
      console.log(`✅ [AUTO-SMART] Hoy (${todaySlug}) ya está cubierto y aún no es horario nocturno de pre-programación. Nada pendiente.`);
      process.exit(0);
    }
  } else if (process.argv.includes('--tomorrow')) {
    targetDate = new Date(Date.now() + 24 * 60 * 60 * 1000);
  }

  runDailyDispatcher(targetDate, { publish: isPublish, schedule: isSchedule, force: isForce }).catch(err => {
    console.error('Error en despacho diario:', err);
    process.exit(1);
  });
}

module.exports = { runDailyDispatcher, getCstDateSlug };
