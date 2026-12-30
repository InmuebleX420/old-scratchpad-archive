/**
 * HOURLY QUALITY GUARD & OMISSION WATCHDOG
 * Monitoreo Autónomo Cada Hora de las 7 Marcas y 20 Canales Sociales
 * 1. Audita colas de publicación en Buffer
 * 2. Verifica integridad de copy, disclaimers y hashtags
 * 3. Valida disponibilidad de videos e imágenes en Firebase Storage CDN (HTTP 200)
 * 4. Detecta omisiones (colas vacías) y ejecuta auto-recarga (Self-Healing)
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const BUFFER_MCP_URL = 'https://mcp.buffer.com/mcp';

const BRANDS = [
  {
    name: 'Daily Jesus',
    key: 'daily-jesus',
    configFile: 'daily-jesus/brand-config.json',
    dispatcherScript: 'daily-jesus/schedule-cloud-batch.js',
    dispatcherArgs: ['1'],
    minQueue: 2,
    rules: {
      mandatoryHashtags: ['#DailyJesus', '#Jesus', '#Fe', '#Amen', '#Dios']
    }
  },
  {
    name: 'InmuebleX',
    key: 'inmueblex',
    configFile: 'brand-config.json',
    dispatcherScript: 'auto-dispatcher.js',
    dispatcherArgs: [],
    minQueue: 1,
    rules: {
      mandatoryText: ['442 376 4776']
    }
  },
  {
    name: 'LeadCracks',
    key: 'leadcracks',
    configFile: 'leadcracks/brand-config.json',
    dispatcherScript: 'leadcracks/auto-dispatcher.js',
    dispatcherArgs: [],
    minQueue: 2,
    rules: {
      mandatoryHashtags: ['#LeadCracks', '#IA', '#Tecnologia', '#TechHacks']
    }
  },
  {
    name: 'Mi Zodiaco Hoy',
    key: 'horoscopo',
    configFile: 'horoscopo/brand-config.json',
    dispatcherScript: 'horoscopo/auto-dispatcher.js',
    dispatcherArgs: ['--schedule'],
    minQueue: 1,
    rules: {
      mandatoryHashtags: ['#Horoscopo', '#Zodiaco', '#Astrologia']
    }
  },
  {
    name: 'Cami Ferrari',
    key: 'modelo-influencer',
    configFile: 'modelo-influencer/brand-config.json',
    dispatcherScript: 'modelo-influencer/auto-dispatcher.js',
    dispatcherArgs: [],
    minQueue: 2,
    rules: {
      mandatoryHashtags: ['#CamiFerrari', '#Lifestyle', '#Reels']
    }
  },
  {
    name: 'Radar Chismecito',
    key: 'noticias-famosos',
    configFile: 'noticias-famosos/brand-config.json',
    dispatcherScript: 'noticias-famosos/auto-dispatcher.js',
    dispatcherArgs: [],
    minQueue: 0,
    rules: {
      mandatoryHashtags: ['#RadarChismecito', '#Farandula', '#Chisme']
    }
  },
  {
    name: 'Trendy Querétaro',
    key: 'trendy-queretaro',
    configFile: 'trendy-queretaro/brand-config.json',
    dispatcherScript: 'trendy-queretaro/auto-dispatcher.js',
    dispatcherArgs: ['--now'],
    minQueue: 0,
    rules: {
      mandatoryHashtags: ['#TrendyQueretaro', '#Queretaro', '#QRO']
    }
  }
];

const GLITCH_PATTERNS = [
  /undefined/i,
  /\bnull\b/i,
  /\bNaN\b/i,
  /\[object Object\]/i,
  /\b(TODO|FIXME)\s*[:=_-]/i,
  /\bLOREM\s+IPSUM\b/i,
  /template_/i
];

async function callBufferTool(token, orgId, toolName, args = {}) {
  args.organizationId = orgId;
  const res = await fetch(BUFFER_MCP_URL, {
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

  const data = await res.json();
  if (data.error) throw new Error(JSON.stringify(data.error));
  return data.result ? JSON.parse(data.result.content[0].text) : data;
}

async function verifyMediaUrl(url) {
  if (!url) return { ok: false, reason: 'Media URL no proporcionada' };
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 6000);
    const resp = await fetch(url, { method: 'HEAD', signal: controller.signal });
    clearTimeout(timeout);
    if (resp.ok) {
      const type = resp.headers.get('content-type') || '';
      return { ok: true, status: resp.status, type };
    }
    return { ok: false, status: resp.status, reason: `HTTP ${resp.status}` };
  } catch (err) {
    return { ok: false, reason: err.message };
  }
}

function checkPostQuality(post, brandRules) {
  const issues = [];
  const text = (post.text || '').trim();

  // 1. Longitud básica
  if (text.length < 15) {
    issues.push(`Texto extremadamente corto (${text.length} caracteres)`);
  }

  // 2. Detección de Glitches / Plantillas Rotas
  for (const pat of GLITCH_PATTERNS) {
    if (pat.test(text)) {
      issues.push(`Contiene patrón corrupto de plantilla (${pat})`);
    }
  }

  // 3. Reglas de Marca (Texto obligatorio)
  if (brandRules.mandatoryText) {
    for (const req of brandRules.mandatoryText) {
      if (!text.includes(req)) {
        issues.push(`Falta elemento obligatorio: "${req}"`);
      }
    }
  }

  // 4. Reglas de Marca (Hashtags)
  if (brandRules.mandatoryHashtags) {
    const hasAtLeastOne = brandRules.mandatoryHashtags.some(ht => text.toLowerCase().includes(ht.toLowerCase()));
    if (!hasAtLeastOne) {
      issues.push(`Faltan hashtags oficiales esperados (${brandRules.mandatoryHashtags.slice(0, 3).join(', ')})`);
    }
  }

  // 5. Horario de programación (dueAt)
  if (post.dueAt) {
    const dueTime = new Date(post.dueAt).getTime();
    const now = Date.now();
    if (dueTime < now - 5 * 60 * 1000) {
      issues.push(`Post vencido en cola sin publicar (Programado para: ${post.dueAt})`);
    }
  }

  return issues;
}

async function inspectBrand(brand) {
  const fullConfigPath = path.resolve(__dirname, brand.configFile);
  if (!fs.existsSync(fullConfigPath)) {
    return {
      brand: brand.name,
      status: 'ERROR',
      error: `Archivo de configuración no encontrado: ${brand.configFile}`,
      scheduledCount: 0,
      posts: []
    };
  }

  const cfg = JSON.parse(fs.readFileSync(fullConfigPath, 'utf8'));
  const envByKey = {
    'daily-jesus': 'BUFFER_TOKEN_DAILY_JESUS',
    'inmueblex': 'BUFFER_TOKEN_INMUEBLEX',
    'leadcracks': 'BUFFER_TOKEN_LEADCRACKS',
    'horoscopo': 'BUFFER_TOKEN_HOROSCOPO',
    'modelo-influencer': 'BUFFER_TOKEN_CAMI',
    'noticias-famosos': 'BUFFER_TOKEN_RADAR',
    'trendy-queretaro': 'BUFFER_TOKEN_TRENDY',
    'rich-girl-club': 'BUFFER_TOKEN_RICH_GIRL'
  };
  const token = (envByKey[brand.key] && process.env[envByKey[brand.key]]) || process.env.BUFFER_TOKEN || (cfg.buffer && cfg.buffer.token) || cfg.token;
  const orgId = (cfg.buffer && cfg.buffer.organizationId) || cfg.organizationId;

  if (!token || !orgId) {
    return {
      brand: brand.name,
      status: 'ERROR',
      error: 'Token u OrganizationId no configurados',
      scheduledCount: 0,
      posts: []
    };
  }

  try {
    const postsResult = await callBufferTool(token, orgId, 'list_posts', {
      status: ['scheduled'],
      limit: 20
    });

    const posts = (postsResult.edges || []).map(e => e.node);
    const inspectedPosts = [];
    let qualityWarnings = 0;

    for (const p of posts) {
      const issues = checkPostQuality(p, brand.rules);

      let mediaCheck = null;
      const mediaSource = (p.assets && p.assets[0] && p.assets[0].source) || (p.media && p.media.url);
      if (mediaSource) {
        mediaCheck = await verifyMediaUrl(mediaSource);
        if (!mediaCheck.ok) {
          issues.push(`Video/Imagen inaccesible en CDN (${mediaCheck.reason})`);
        }
      } else {
        issues.push('Post sin archivo multimedia adjunto');
      }

      if (issues.length > 0) qualityWarnings++;

      inspectedPosts.push({
        id: p.id,
        channelId: p.channelId,
        channelType: p.channelService,
        dueAt: p.dueAt,
        issues: issues,
        qualityStatus: issues.length === 0 ? 'PERFECT' : 'WARNING',
        mediaOk: mediaCheck ? mediaCheck.ok : false
      });
    }

    let effectiveStatus = posts.length < brand.minQueue ? 'OMISSION_ALERT' : (qualityWarnings > 0 ? 'QUALITY_WARNING' : 'HEALTHY');
    if (effectiveStatus === 'OMISSION_ALERT' && brand.key === 'horoscopo') {
      const histPath = path.join(__dirname, 'horoscopo', 'history_published.json');
      if (fs.existsSync(histPath)) {
        try {
          const hist = JSON.parse(fs.readFileSync(histPath, 'utf8'));
          const todayCst = new Date(Date.now() - 6 * 3600000).toISOString().slice(0, 10);
          if (hist[todayCst] && (hist[todayCst].status === 'DISPATCHED' || hist[todayCst].status === 'SCHEDULED')) {
            effectiveStatus = qualityWarnings > 0 ? 'QUALITY_WARNING' : 'HEALTHY';
          }
        } catch (e) {}
      }
    }

    return {
      brand: brand.name,
      orgId: orgId,
      status: effectiveStatus,
      scheduledCount: posts.length,
      qualityWarnings: qualityWarnings,
      posts: inspectedPosts
    };

  } catch (err) {
    return {
      brand: brand.name,
      status: 'ERROR',
      error: err.message,
      scheduledCount: 0,
      posts: []
    };
  }
}

// Solo una instancia (GitHub Actions) debe auto-recargar; las copias locales auditan sin publicar
const AUDIT_ONLY = process.argv.includes('--audit-only') || process.env.WATCHDOG_AUDIT_ONLY === '1';

function triggerSelfHealing(brand) {
  console.log(`\n🚨 ALERTA DE OMISIÓN: ${brand.name} tiene inventario bajo o nulo.`);
  console.log(`🔄 EJECUTANDO SELF-HEALING (Auto-recarga): ${brand.dispatcherScript}...`);

  const scriptPath = path.resolve(__dirname, brand.dispatcherScript);
  if (!fs.existsSync(scriptPath)) {
    console.error(`❌ Script no existe: ${scriptPath}`);
    return false;
  }

  const rootModules = path.resolve(__dirname, 'node_modules');
  const res = spawnSync(process.execPath, [scriptPath, ...(brand.dispatcherArgs || [])], {
    cwd: path.dirname(scriptPath),
    stdio: 'inherit',
    env: {
      ...process.env,
      NODE_PATH: (process.env.NODE_PATH ? process.env.NODE_PATH + path.delimiter : '') + rootModules
    },
    timeout: 480000
  });

  return res.status === 0;
}

async function main() {
  const logDir = path.join(__dirname, 'logs');
  if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });
  const logFile = path.join(logDir, 'hourly_quality_guard.log');

  const log = (msg) => {
    const time = new Date().toISOString();
    const line = `[${time}] ${msg}`;
    console.log(line);
    fs.appendFileSync(logFile, line + '\n');
  };

  log('======================================================');
  log('🛡️ INICIANDO HOURLY QUALITY GUARD & OMISSION WATCHDOG');
  log('======================================================');

  const summary = {
    timestamp: new Date().toISOString(),
    totalBrands: BRANDS.length,
    healthyBrands: 0,
    omissionsDetected: 0,
    omissionsAutoHealed: 0,
    qualityAlerts: 0,
    results: []
  };

  for (const b of BRANDS) {
    log(`🔍 Inspeccionando marca: ${b.name}...`);
    const inspection = await inspectBrand(b);
    summary.results.push(inspection);

    if (inspection.status === 'HEALTHY') {
      summary.healthyBrands++;
      log(`   ✅ ${b.name}: Óptimo (${inspection.scheduledCount} posts en cola, 0 errores)`);
    } else if (inspection.status === 'OMISSION_ALERT') {
      summary.omissionsDetected++;
      log(`   ⚠️ ${b.name}: ALERTA DE OMISIÓN (${inspection.scheduledCount} posts en cola, mínimo ${b.minQueue})`);
      if (AUDIT_ONLY) {
        log(`   ℹ️ ${b.name}: modo --audit-only, la auto-recarga queda a cargo del watchdog en la nube.`);
        continue;
      }
      const healed = triggerSelfHealing(b);
      if (healed) {
        summary.omissionsAutoHealed++;
        log(`   🎉 ${b.name}: Auto-recarga ejecutada con éxito.`);
      } else {
        log(`   ❌ ${b.name}: Falló la auto-recarga.`);
      }
    } else if (inspection.status === 'QUALITY_WARNING') {
      summary.qualityAlerts++;
      log(`   ⚠️ ${b.name}: ADVERTENCIA DE CALIDAD en ${inspection.qualityWarnings} post(s).`);
      for (const p of inspection.posts.filter(x => x.issues.length > 0)) {
        log(`      - Post ${p.id} (${p.channelType}): ${p.issues.join(' | ')}`);
      }
    } else {
      log(`   ❌ ${b.name}: ERROR (${inspection.error})`);
    }
  }

  // Guardar reporte JSON estructurado
  const reportPath = path.join(__dirname, 'hourly_guard_report.json');
  fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2), 'utf8');

  log('======================================================');
  log(`📊 RESUMEN EJECUCIÓN HORARIA:`);
  log(`   • Marcas Óptimas: ${summary.healthyBrands} / ${summary.totalBrands}`);
  log(`   • Omisiones Detectadas: ${summary.omissionsDetected} (Recuperadas: ${summary.omissionsAutoHealed})`);
  log(`   • Alertas de Calidad: ${summary.qualityAlerts}`);
  log(`   • Reporte persistido en: ${reportPath}`);
  log('======================================================\n');
}

main().catch(err => {
  console.error('Fatal en Hourly Quality Guard:', err);
  process.exit(1);
});
