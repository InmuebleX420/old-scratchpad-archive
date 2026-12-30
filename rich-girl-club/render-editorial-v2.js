/**
 * RICH GIRL CLUB — Motor Editorial V2 (100% Gratuito)
 * HTML/CSS/SVG + Google Fonts → Microsoft Edge Headless → FFmpeg Local + Audio Rotativo
 * Genera:
 *  - 2 Reels 9:16 (1080x1920, Safe Zone Meta/TikTok, Zoom-In suave + Audio MP3)
 *  - 2 Carruseles 4:5 (1080x1350, 4 slides cada uno, estilos variados de las 6 referencias)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const OUT_DIR = path.join(ROOT, 'prueba-v2');
const TMP_DIR = path.join(os.tmpdir(), 'rgc_v2_render');

const EDGE_CANDIDATES = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
];
const EDGE_BIN = EDGE_CANDIDATES.find(p => fs.existsSync(p));
const FFMPEG_BIN = path.resolve(ROOT, '../tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe');

if (!EDGE_BIN) throw new Error('No se encontró Microsoft Edge (msedge.exe).');
if (!fs.existsSync(FFMPEG_BIN)) throw new Error('No se encontró FFmpeg en ' + FFMPEG_BIN);

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'carrusel_01_mezclar_dinero'), { recursive: true });
fs.mkdirSync(path.join(OUT_DIR, 'carrusel_02_invertir_100'), { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

function toDataUri(imgPath) {
  const ext = path.extname(imgPath).toLowerCase().replace('.', '');
  const mime = ext === 'png' ? 'image/png' : 'image/jpeg';
  return `data:${mime};base64,${fs.readFileSync(imgPath).toString('base64')}`;
}

function renderHtmlToPng(html, width, height, outputPng) {
  const id = path.basename(outputPng, '.png') + '_' + Date.now();
  const htmlFile = path.join(TMP_DIR, `${id}.html`);
  const profileDir = path.join(TMP_DIR, `prof_${id}`);
  fs.writeFileSync(htmlFile, html, 'utf8');
  const fileUrl = 'file:///' + htmlFile.replace(/\\/g, '/').replace(/ /g, '%20');

  const modes = ['--headless=new', '--headless'];
  let ok = false;
  let lastErr = '';
  for (const mode of modes) {
    const args = [
      mode,
      '--disable-gpu',
      '--no-first-run',
      '--disable-extensions',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      '--virtual-time-budget=5000',
      `--user-data-dir=${profileDir}`,
      `--screenshot=${outputPng}`,
      fileUrl
    ];
    const r = spawnSync(EDGE_BIN, args, { timeout: 35000, encoding: 'utf8' });
    if (fs.existsSync(outputPng) && fs.statSync(outputPng).size > 5000) {
      ok = true;
      break;
    }
    lastErr = (r.stderr || r.stdout || `exit ${r.status}`).slice(0, 400);
  }
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch (_) {}
  if (!ok) throw new Error(`Edge falló al renderizar ${outputPng}: ${lastErr}`);
  console.log(`✅ PNG renderizado (${width}x${height}): ${path.relative(ROOT, outputPng)}`);
  return outputPng;
}

function renderReelMp4({ framePng, audioMp3, audioStartSec = 10, durationSec = 10, outputMp4 }) {
  // Zoom suave 1.00 -> 1.045 centrado a 30fps (300 frames) sin vibración (upscale previo 2x)
  const frames = durationSec * 30;
  const filter = [
    `[0:v]scale=2160:3840:flags=lanczos,zoompan=z='1+0.045*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,format=yuv420p[v]`,
    `[1:a]afade=t=in:st=0:d=0.6,afade=t=out:st=${(durationSec - 0.8).toFixed(2)}:d=0.8[a]`
  ].join(';');

  const args = [
    '-y',
    '-loop', '1',
    '-framerate', '30',
    '-t', String(durationSec),
    '-i', framePng,
    '-ss', String(audioStartSec),
    '-t', String(durationSec),
    '-i', audioMp3,
    '-filter_complex', filter,
    '-map', '[v]',
    '-map', '[a]',
    '-c:v', 'libx264',
    '-preset', 'medium',
    '-crf', '18',
    '-movflags', '+faststart',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-shortest',
    outputMp4
  ];
  const r = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) {
    throw new Error(`FFmpeg falló en ${outputMp4}: ${(r.stderr || '').slice(-600)}`);
  }
  const mb = (fs.statSync(outputMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`🎬 Reel MP4 compilado (${durationSec}s, ${mb} MB): ${path.relative(ROOT, outputMp4)}`);
  return outputMp4;
}

const GOOGLE_FONTS = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@400;500;600&family=Inter:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&family=Plus+Jakarta+Sans:wght@500;600;700;800&display=swap" rel="stylesheet">
`;

function wrapDoc(width, height, css, bodyHtml) {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
${GOOGLE_FONTS}
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body {
    width: ${width}px;
    height: ${height}px;
    overflow: hidden;
    -webkit-font-smoothing: antialiased;
    text-rendering: optimizeLegibility;
    position: relative;
  }
  ${css}
</style>
</head>
<body>
${bodyHtml}
</body>
</html>`;
}

/* =========================================================================
 * REEL 1 — Estilo T1 (Editorial Serif Reflexiva, Ref 3) + Espresso & Sakura
 * Tema #35: Cuenta de "Play Money" — Lujos sin remordimiento
 * Safe Zone 9:16: X 80–920, Y 270–1380
 * ========================================================================= */
function htmlReel1(photoUri) {
  const css = `
    body { background: #2C1E18; font-family: 'Playfair Display', Georgia, serif; color: #FAF8F5; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center 65%;
      filter: contrast(1.03) saturate(0.92);
    }
    .vignette {
      position: absolute; inset: 0;
      background: linear-gradient(180deg,
        rgba(44,30,24,0.68) 0%,
        rgba(44,30,24,0.52) 38%,
        rgba(44,30,24,0.22) 66%,
        rgba(44,30,24,0.62) 100%);
    }
    .safe {
      position: absolute;
      left: 88px; top: 280px; width: 820px; height: 1060px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .micro-header {
      font-family: 'Inter', sans-serif;
      font-size: 16px; font-weight: 500; letter-spacing: 2.8px;
      text-transform: uppercase; color: rgba(250,248,245,0.84);
      display: flex; justify-content: space-between; align-items: center;
      border-bottom: 1px solid rgba(250,248,245,0.22);
      padding-bottom: 16px;
    }
    .hero {
      margin-top: 46px;
      max-width: 760px;
    }
    .title {
      font-size: 82px; line-height: 1.07; font-weight: 400;
      letter-spacing: -1px; color: #FAF8F5;
      text-shadow: 0 8px 32px rgba(24,14,10,0.45);
    }
    .title em {
      font-style: italic; color: #F4D5D7;
    }
    .sub {
      margin-top: 34px;
      font-size: 35px; line-height: 1.38; font-style: italic;
      color: rgba(250,248,245,0.92);
      max-width: 650px;
      text-shadow: 0 4px 18px rgba(24,14,10,0.45);
    }
    .bottom-note {
      display: flex; align-items: center; gap: 18px;
      background: rgba(68, 48, 37, 0.72);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(244, 213, 215, 0.35);
      border-radius: 20px;
      padding: 24px 30px;
      max-width: 720px;
    }
    .dot {
      width: 12px; height: 12px; border-radius: 50%; background: #EC9C9D; flex-shrink: 0;
    }
    .note-txt {
      font-family: 'Inter', sans-serif; font-size: 24px; line-height: 1.35;
      color: #FAF8F5; font-weight: 400;
    }
    .note-txt strong { color: #F4D5D7; font-weight: 600; }
  `;
  const body = `
    <img class="bg" src="${photoUri}" />
    <div class="vignette"></div>
    <div class="safe">
      <div>
        <div class="micro-header">
          <span>RICH GIRL CLUB</span>
          <span>2026</span>
          <span>@RICHGIRLCLUB_XIME</span>
        </div>
        <div class="hero">
          <div class="title">Darte gustos sin <em>culpa</em> también se planea.</div>
          <div class="sub">No necesitas privarte de todo para ahorrar. Necesitas una cuenta de Play Money.</div>
        </div>
      </div>
      <div class="bottom-note">
        <div class="dot"></div>
        <div class="note-txt"><strong>Regla del 10%:</strong> aparta cada mes un monto sagrado solo para disfrutarte en paz. Guía completa en la descripción.</div>
      </div>
    </div>
  `;
  return wrapDoc(1080, 1920, css, body);
}

/* =========================================================================
 * REEL 2 — Estilo T7 + T8 (iOS Highlight + Floating Pills, Ref 4)
 * Tema #32: Presupuestar con ingresos variables (Freelance / Emprendedora)
 * Safe Zone 9:16: X 80–920, Y 270–1380
 * ========================================================================= */
function htmlReel2(photoUri) {
  const css = `
    body { background: #1E1917; font-family: 'Plus Jakarta Sans', sans-serif; color: #FAF8F5; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center 22%;
    }
    .shade {
      position: absolute; inset: 0;
      background: linear-gradient(180deg,
        rgba(28,22,19,0.52) 0%,
        rgba(28,22,19,0.20) 42%,
        rgba(28,22,19,0.58) 72%,
        rgba(28,22,19,0.82) 100%);
    }
    .safe {
      position: absolute;
      left: 86px; top: 285px; width: 820px; height: 1065px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    /* iOS Selection Popover (Ref 4 top-center) */
    .ios-wrap { max-width: 720px; }
    .ios-menu {
      display: inline-flex; align-items: center;
      background: rgba(255,255,255,0.96);
      color: #181615;
      border-radius: 14px;
      font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 500;
      box-shadow: 0 10px 28px rgba(0,0,0,0.28);
      margin-bottom: 14px;
      position: relative;
    }
    .ios-menu span {
      padding: 12px 22px;
      border-right: 1px solid rgba(0,0,0,0.1);
    }
    .ios-menu span:last-child { border-right: none; }
    .ios-menu::after {
      content: ''; position: absolute; left: 78px; bottom: -8px;
      width: 16px; height: 16px; background: rgba(255,255,255,0.96);
      transform: rotate(45deg);
    }
    .hl-text {
      font-family: 'Inter', sans-serif; font-size: 38px; line-height: 1.38;
      font-weight: 600; color: #FFFFFF;
      text-shadow: 0 2px 12px rgba(0,0,0,0.45);
    }
    .hl-mark {
      background: rgba(247, 241, 169, 0.92);
      color: #2C1E18;
      padding: 3px 10px;
      border-radius: 6px;
      text-shadow: none;
      box-decoration-break: clone;
      -webkit-box-decoration-break: clone;
    }
    .bottom-block {
      display: flex; flex-direction: column; gap: 22px;
    }
    .big-title {
      font-size: 74px; font-weight: 800; line-height: 0.98;
      letter-spacing: -2.2px; color: #F7F1A9;
      text-shadow: 0 8px 26px rgba(0,0,0,0.5);
    }
    .big-title .pink { color: #F4B8D4; }
    .hand-note {
      font-family: 'Caveat', cursive; font-size: 40px; color: #FAF8F5;
      margin-top: -8px;
      text-shadow: 0 3px 12px rgba(0,0,0,0.5);
    }
    .pills {
      display: flex; flex-wrap: wrap; gap: 14px; max-width: 790px;
    }
    .pill {
      background: rgba(255,255,255,0.95);
      color: #443025;
      font-family: 'Inter', sans-serif; font-size: 24px; font-weight: 600;
      padding: 15px 28px; border-radius: 999px;
      box-shadow: 0 8px 22px rgba(0,0,0,0.25);
    }
    .pill.accent {
      background: #EC9C9D; color: #2C1E18;
    }
    .handle {
      font-family: 'Inter', sans-serif; font-size: 20px; font-weight: 500;
      color: rgba(250,248,245,0.85); letter-spacing: 0.6px;
    }
  `;
  const body = `
    <img class="bg" src="${photoUri}" />
    <div class="shade"></div>
    <div class="safe">
      <div class="ios-wrap">
        <div class="ios-menu">
          <span>Copiar</span><span>Seleccionar todo</span><span>Guardar</span>
        </div>
        <div class="hl-text">
          <span class="hl-mark">Si tus ingresos cambian cada mes</span> y sientes estrés cuando llega un mes flojo...
        </div>
      </div>

      <div class="bottom-block">
        <div class="big-title">tu sistema de <span class="pink">calma</span></div>
        <div class="hand-note">3 pasos para pagarte sueldo fijo (en descripción ↓)</div>
        <div class="pills">
          <div class="pill">01 Promedio base de 6 meses</div>
          <div class="pill">02 Colchón de meses altos</div>
          <div class="pill accent">03 Sueldo fijo quincenal</div>
        </div>
        <div class="handle">@richgirlclub_xime · founder diaries</div>
      </div>
    </div>
  `;
  return wrapDoc(1080, 1920, css, body);
}

/* =========================================================================
 * CARRUSEL 1 (4:5, 1080x1350) — Tema #28: No mezcles dinero personal y negocio
 * Paleta A: Dark Chocolate #443025, Aloewood #7F5836, Milk Tea #AA7F66,
 *           Sakura #EC9C9D, Misty Rose #F4D5D7 + Warm Cream #F7F1E8
 * ========================================================================= */
function htmlC1Slide1() {
  // Estilo T4: Tarjeta limpia + Resaltador (Ref 2)
  const css = `
    body {
      background: #F4D5D7;
      font-family: 'Plus Jakarta Sans', sans-serif;
      color: #443025;
      display: flex; flex-direction: column; justify-content: space-between;
      padding: 86px 88px;
    }
    .top-bar {
      font-family: 'Inter', sans-serif; font-size: 18px; font-weight: 600;
      letter-spacing: 2.6px; text-transform: uppercase; color: #7F5836;
      display: flex; justify-content: space-between;
    }
    .center {
      text-align: center; display: flex; flex-direction: column; align-items: center;
    }
    .eyebrow {
      font-family: 'Caveat', cursive; font-size: 46px; color: #7F5836;
      margin-bottom: 18px;
    }
    .headline {
      font-size: 86px; font-weight: 800; line-height: 1.04;
      letter-spacing: -2.8px; color: #443025; max-width: 880px;
    }
    .hl {
      background: #F7F1E8;
      padding: 4px 20px 10px 20px;
      border-radius: 14px;
      display: inline-block;
      margin-top: 8px;
      box-shadow: 0 4px 0 #EC9C9D;
    }
    .sub {
      margin-top: 44px;
      font-family: 'Inter', sans-serif; font-size: 30px; line-height: 1.45;
      font-weight: 500; color: #5E4335; max-width: 680px;
    }
    .footer {
      display: flex; justify-content: space-between; align-items: center;
      border-top: 1.5px solid rgba(68,48,37,0.16); padding-top: 28px;
      font-family: 'Inter', sans-serif; font-size: 22px; color: #7F5836; font-weight: 500;
    }
    .swipe {
      font-family: 'Caveat', cursive; font-size: 40px; color: #443025;
      display: flex; align-items: center; gap: 10px;
    }
  `;
  const body = `
    <div class="top-bar">
      <span>RICH GIRL CLUB</span>
      <span>ORDEN PATRIMONIAL · 01/04</span>
    </div>
    <div class="center">
      <div class="eyebrow">hablemos claro...</div>
      <div class="headline">
        no puedes crecer si<br/>
        <span class="hl">mezclas tus cuentas</span>
      </div>
      <div class="sub">Pagar el súper desde la cuenta de tu negocio es el error #1 que te impide saber cuánto ganas realmente.</div>
    </div>
    <div class="footer">
      <span>@richgirlclub_xime</span>
      <span class="swipe">desliza para ordenarlo
        <svg width="48" height="24" viewBox="0 0 48 24" fill="none">
          <path d="M2 13C14 11 28 11 43 12M43 12L35 5M43 12L35 19" stroke="#443025" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </span>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC1Slide2(photoUri) {
  // Estilo T2: Espresso & Doodles Manuscritos (Ref 1)
  const css = `
    body { background: #2C1E18; color: #FAF8F5; font-family: 'Playfair Display', serif; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center;
    }
    .overlay {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(44,30,24,0.62) 0%, rgba(44,30,24,0.22) 48%, rgba(44,30,24,0.78) 100%);
    }
    .wrap {
      position: absolute; inset: 0; padding: 72px 76px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .top {
      display: flex; justify-content: space-between; align-items: flex-start;
    }
    .tag {
      font-family: 'Inter', sans-serif; font-size: 18px; letter-spacing: 2.4px;
      text-transform: uppercase; color: rgba(250,248,245,0.85);
    }
    .arc-box {
      position: absolute; top: 130px; left: 72px; width: 520px;
    }
    .arc-title {
      font-family: 'Playfair Display', serif; font-size: 62px; line-height: 1.08;
      font-weight: 400; text-shadow: 0 6px 24px rgba(0,0,0,0.45);
    }
    .arc-title em { font-style: italic; color: #F4D5D7; }
    .doodle-arrow {
      position: absolute; top: 310px; left: 260px;
    }
    .hand-callout {
      position: absolute; top: 430px; right: 76px; width: 340px; text-align: right;
      font-family: 'Caveat', cursive; font-size: 42px; line-height: 1.1; color: #FAF8F5;
      text-shadow: 0 3px 14px rgba(0,0,0,0.55);
    }
    .bottom-card {
      background: rgba(68, 48, 37, 0.78);
      backdrop-filter: blur(12px);
      border: 1px solid rgba(244,213,215,0.32);
      border-radius: 22px;
      padding: 34px 40px;
    }
    .step-label {
      font-family: 'Inter', sans-serif; font-size: 18px; font-weight: 600;
      letter-spacing: 2px; color: #EC9C9D; text-transform: uppercase; margin-bottom: 10px;
    }
    .step-body {
      font-family: 'Inter', sans-serif; font-size: 29px; line-height: 1.42; color: #FAF8F5;
    }
    .step-body strong { color: #F4D5D7; }
  `;
  const body = `
    <img class="bg" src="${photoUri}" />
    <div class="overlay"></div>
    <div class="wrap">
      <div class="top">
        <span class="tag">RICH GIRL CLUB · GUÍA PRÁCTICA</span>
        <span class="tag">02/04</span>
      </div>
      <div class="arc-box">
        <div class="arc-title">La regla de las <em>dos cuentas</em></div>
      </div>
      <svg class="doodle-arrow" width="160" height="140" viewBox="0 0 160 140" fill="none">
        <path d="M18 14 C 65 25, 115 62, 108 118" stroke="#FAF8F5" stroke-width="3.2" stroke-linecap="round" stroke-dasharray="1 0"/>
        <path d="M92 104 L 108 122 L 126 105" stroke="#FAF8F5" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>
      <div class="hand-callout">tu negocio no es tu<br/>cajero automático ♡</div>
      <div class="bottom-card">
        <div class="step-label">Paso 01 · Separación inmediata</div>
        <div class="step-body">
          Abre una cuenta <strong>exclusiva para ingresos del negocio</strong> (puede ser digital sin comisión). Todo cliente paga ahí; tus gastos personales salen solo de tu cuenta personal.
        </div>
      </div>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC1Slide3() {
  // Tarjeta Editorial Dark Chocolate & Sakura (Paleta A pura)
  const css = `
    body {
      background: #443025;
      color: #F7F1E8;
      font-family: 'Plus Jakarta Sans', sans-serif;
      padding: 78px 80px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .top {
      display: flex; justify-content: space-between;
      font-family: 'Inter', sans-serif; font-size: 18px; letter-spacing: 2.4px;
      color: #AA7F66; text-transform: uppercase; font-weight: 600;
    }
    .head { margin-top: 20px; }
    .kicker {
      font-family: 'Caveat', cursive; font-size: 44px; color: #EC9C9D;
    }
    .title {
      font-family: 'Playfair Display', serif; font-size: 68px; line-height: 1.08;
      font-weight: 400; color: #F7F1E8; margin-top: 6px;
    }
    .title em { font-style: italic; color: #F4D5D7; }
    .list {
      display: flex; flex-direction: column; gap: 24px; margin: 30px 0;
    }
    .row {
      background: rgba(127, 88, 54, 0.24);
      border: 1px solid rgba(236, 156, 157, 0.28);
      border-radius: 22px;
      padding: 30px 34px;
      display: flex; gap: 26px; align-items: flex-start;
    }
    .num {
      font-family: 'Playfair Display', serif; font-style: italic;
      font-size: 48px; line-height: 1; color: #EC9C9D; min-width: 64px;
    }
    .rtitle {
      font-size: 30px; font-weight: 700; color: #F7F1E8; margin-bottom: 8px;
    }
    .rdesc {
      font-family: 'Inter', sans-serif; font-size: 24px; line-height: 1.4; color: #E8DFD5;
    }
    .foot {
      display: flex; justify-content: space-between;
      font-family: 'Inter', sans-serif; font-size: 20px; color: #AA7F66;
      border-top: 1px solid rgba(170,127,102,0.3); padding-top: 24px;
    }
  `;
  const body = `
    <div class="top">
      <span>SISTEMA DE 10 MINUTOS</span>
      <span>03/04</span>
    </div>
    <div class="head">
      <div class="kicker">cada viernes por la mañana</div>
      <div class="title">Tu ritual para tener <em>claridad total</em></div>
    </div>
    <div class="list">
      <div class="row">
        <div class="num">01</div>
        <div>
          <div class="rtitle">Págate un sueldo fijo</div>
          <div class="rdesc">Transfiere una cantidad fija a tu cuenta personal los días 1 y 15. Así vives con calma y sin improvisar.</div>
        </div>
      </div>
      <div class="row">
        <div class="num">02</div>
        <div>
          <div class="rtitle">Aparta impuestos al instante</div>
          <div class="rdesc">Separa un 15–20% (o tu tasa RESICO) en una subcuenta de rendimiento apenas te paguen.</div>
        </div>
      </div>
      <div class="row">
        <div class="num">03</div>
        <div>
          <div class="rtitle">Guarda facturas deducibles</div>
          <div class="rdesc">Una carpeta mensual en Drive para laptop, internet, software y equipo. Cero pánico en abril.</div>
        </div>
      </div>
    </div>
    <div class="foot">
      <span>@richgirlclub_xime</span>
      <span>Dark Chocolate &amp; Sakura Edition</span>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC1Slide4(photoUri) {
  // Estilo T6: Notificación iOS "New Message" sobre escritorio (Ref 4)
  const css = `
    body { background: #2C1E18; font-family: 'Inter', sans-serif; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center;
      filter: brightness(0.86) contrast(1.04);
    }
    .wrap {
      position: absolute; inset: 0; padding: 72px 76px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .top {
      display: flex; justify-content: space-between;
      font-size: 18px; letter-spacing: 2.4px; text-transform: uppercase;
      color: rgba(250,248,245,0.88); text-shadow: 0 2px 8px rgba(0,0,0,0.5);
    }
    .msg-card {
      background: rgba(255, 255, 255, 0.96);
      border-radius: 30px;
      padding: 42px 46px;
      box-shadow: 0 28px 65px rgba(24,14,10,0.48);
      max-width: 860px;
      margin: 0 auto;
    }
    .msg-head {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 22px;
    }
    .msg-title {
      font-size: 34px; font-weight: 700; color: #181615; letter-spacing: -0.5px;
    }
    .send-btn {
      width: 56px; height: 56px; border-radius: 50%;
      background: #EC9C9D; display: flex; align-items: center; justify-content: center;
    }
    .msg-body {
      font-size: 32px; line-height: 1.42; color: #443025; font-weight: 400;
    }
    .msg-body strong { color: #2C1E18; font-weight: 700; }
    .msg-meta {
      margin-top: 26px; padding-top: 20px;
      border-top: 1px solid rgba(68,48,37,0.12);
      display: flex; justify-content: space-between; align-items: center;
      font-size: 21px; color: #7F5836; font-weight: 500;
    }
    .bottom-cta {
      text-align: center;
      font-family: 'Caveat', cursive; font-size: 46px; color: #FAF8F5;
      text-shadow: 0 4px 16px rgba(0,0,0,0.65);
    }
  `;
  const body = `
    <img class="bg" src="${photoUri}" />
    <div class="wrap">
      <div class="top">
        <span>RICH GIRL CLUB</span>
        <span>04/04</span>
      </div>
      <div class="msg-card">
        <div class="msg-head">
          <div class="msg-title">New Message</div>
          <div class="send-btn">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <path d="M12 19V5M12 5L6 11M12 5L18 11" stroke="#FFFFFF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
            </svg>
          </div>
        </div>
        <div class="msg-body">
          El orden financiero no te quita libertad: <strong>es lo que te permite escalar tu negocio y disfrutar tu dinero en paz.</strong>
        </div>
        <div class="msg-meta">
          <span>Para: tu yo más tranquila</span>
          <span>@richgirlclub_xime</span>
        </div>
      </div>
      <div class="bottom-cta">guarda este post para ordenar tus cuentas esta semana ♡</div>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

/* =========================================================================
 * CARRUSEL 2 (4:5, 1080x1350) — Tema #36: Empieza a invertir hoy con $100
 * Paleta B (Twilight Clouds / Dusty Rose) + Paleta D (Soft Sky & Burgundy)
 * ========================================================================= */
function htmlC2Slide1(photoUri) {
  // Estilo T5: Polaroid inclinada + Clip metálico sobre Soft Sky Blue (Ref 2 "Meet your coach")
  const css = `
    body {
      background: #DCEBF7;
      font-family: 'Plus Jakarta Sans', sans-serif;
      color: #5C212C;
      padding: 72px 76px;
      display: flex; flex-direction: column; justify-content: space-between; align-items: center;
    }
    .top {
      width: 100%; display: flex; justify-content: space-between;
      font-family: 'Inter', sans-serif; font-size: 18px; letter-spacing: 2.4px;
      color: #5C212C; opacity: 0.78; font-weight: 600;
    }
    .hero-wrap {
      display: flex; flex-direction: column; align-items: center; width: 100%; position: relative;
    }
    .big-head {
      font-size: 104px; font-weight: 800; line-height: 0.94;
      letter-spacing: -3.5px; text-align: center; color: #5C212C;
      z-index: 2;
    }
    .polaroid {
      margin-top: 8px;
      background: #FAF8F5;
      padding: 24px 24px 72px 24px;
      width: 660px;
      box-shadow: 0 26px 55px rgba(44,30,24,0.22);
      transform: rotate(3.2deg);
      position: relative;
      z-index: 3;
    }
    .polaroid img {
      width: 100%; height: 470px; object-fit: cover; display: block;
    }
    .polaroid-cap {
      position: absolute; bottom: 18px; left: 26px; right: 26px;
      display: flex; justify-content: space-between; align-items: center;
      font-family: 'Caveat', cursive; font-size: 34px; color: #443025;
    }
    .clip {
      position: absolute; top: -28px; right: 54px; z-index: 5;
    }
    .sub-hand {
      text-align: center; margin-top: 24px;
    }
    .sub-hand .script {
      font-family: 'Caveat', cursive; font-size: 54px; color: #443025;
    }
    .sub-hand .desc {
      font-family: 'Inter', sans-serif; font-size: 24px; color: #5C212C;
      margin-top: 4px; opacity: 0.88; font-weight: 500;
    }
  `;
  const body = `
    <div class="top">
      <span>INVERSIÓN REAL · GUÍA BÁSICA</span>
      <span>01/04</span>
    </div>
    <div class="hero-wrap">
      <div class="big-head">Empieza<br/>con $100</div>
      <div class="polaroid">
        <svg class="clip" width="44" height="86" viewBox="0 0 44 86" fill="none">
          <path d="M16 18V62C16 70 28 70 28 62V14C28 4 10 4 10 16V66C10 79 34 79 34 66V26" stroke="#8C8C8C" stroke-width="4" stroke-linecap="round"/>
        </svg>
        <img src="${photoUri}" />
        <div class="polaroid-cap">
          <span>tu dinero también trabaja</span>
          <span>2026</span>
        </div>
      </div>
    </div>
    <div class="sub-hand">
      <div class="script">3 rutas seguras sin ser experta</div>
      <div class="desc">@richgirlclub_xime · desliza para ver el paso a paso →</div>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC2Slide2(photo1Uri, photo2Uri, photo3Uri) {
  // Estilo T5: 3 Mini-Tarjetas estilo IG feed sobre Warm Cream (Ref 2 "secrets to creating...")
  const css = `
    body {
      background: #F7F1E8;
      color: #443025;
      font-family: 'Plus Jakarta Sans', sans-serif;
      padding: 74px 66px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .top {
      display: flex; justify-content: space-between;
      font-family: 'Inter', sans-serif; font-size: 18px; letter-spacing: 2.4px;
      color: #8C7260; font-weight: 600;
    }
    .header { text-align: center; margin: 12px 0 24px 0; }
    .kicker {
      font-family: 'Playfair Display', serif; font-style: italic;
      font-size: 52px; color: #7F5836;
    }
    .title {
      font-size: 62px; font-weight: 800; line-height: 1.05; letter-spacing: -2px;
      color: #443025; margin-top: 6px;
    }
    .cards {
      display: grid; grid-template-columns: repeat(3, 1fr); gap: 22px;
      align-items: stretch;
    }
    .ig-card {
      background: #FFFFFF;
      border-radius: 18px;
      padding: 16px;
      box-shadow: 0 14px 34px rgba(68,48,37,0.09);
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .ig-head {
      display: flex; align-items: center; gap: 8px; margin-bottom: 12px;
      font-family: 'Inter', sans-serif; font-size: 14px; font-weight: 600; color: #443025;
    }
    .av { width: 22px; height: 22px; border-radius: 50%; background: #EC9C9D; }
    .ig-img {
      width: 100%; height: 290px; object-fit: cover; border-radius: 10px; display: block;
    }
    .ig-icons {
      display: flex; justify-content: space-between; margin: 12px 2px 10px 2px;
      color: #443025;
    }
    .ig-title {
      font-size: 22px; font-weight: 800; color: #5C212C; margin-bottom: 6px;
    }
    .ig-desc {
      font-family: 'Inter', sans-serif; font-size: 17px; line-height: 1.38; color: #5E4335;
    }
    .foot {
      text-align: center; font-family: 'Inter', sans-serif; font-size: 21px;
      color: #8C7260; font-weight: 500;
    }
  `;
  const heart = `<svg width="20" height="20" viewBox="0 0 24 24" fill="#EC9C9D"><path d="M12 21s-7-4.5-9.5-8.5C.5 9 2.5 5 6.5 5c2.2 0 4 1.3 5.5 3 1.5-1.7 3.3-3 5.5-3 4 0 6 4 4 7.5C19 16.5 12 21 12 21z"/></svg>`;
  const bm = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#443025" stroke-width="2"><path d="M6 4h12v17l-6-4-6 4V4z"/></svg>`;
  const body = `
    <div class="top">
      <span>RICH GIRL CLUB</span>
      <span>02/04</span>
    </div>
    <div class="header">
      <div class="kicker">las 3 rutas reales</div>
      <div class="title">para que tu dinero<br/>deje de dormir</div>
    </div>
    <div class="cards">
      <div class="ig-card">
        <div>
          <div class="ig-head"><div class="av"></div><span>01 · renta fija</span></div>
          <img class="ig-img" src="${photo1Uri}" />
          <div class="ig-icons">${heart}${bm}</div>
          <div class="ig-title">CETES Directo</div>
          <div class="ig-desc">Desde $100 MXN. Respaldado por el gobierno, ideal para tu Fondo de Paz Mental.</div>
        </div>
      </div>
      <div class="ig-card">
        <div>
          <div class="ig-head"><div class="av" style="background:#B38D98"></div><span>02 · liquidez</span></div>
          <img class="ig-img" src="${photo2Uri}" />
          <div class="ig-icons">${heart}${bm}</div>
          <div class="ig-title">SOFIPOs reguladas</div>
          <div class="ig-desc">Rendimiento diario y exención fiscal hasta 5 UMAs. Verifica siempre que sea regulada.</div>
        </div>
      </div>
      <div class="ig-card">
        <div>
          <div class="ig-head"><div class="av" style="background:#7E7285"></div><span>03 · largo plazo</span></div>
          <img class="ig-img" src="${photo3Uri}" />
          <div class="ig-icons">${heart}${bm}</div>
          <div class="ig-title">ETFs / S&amp;P 500</div>
          <div class="ig-desc">Invierte en las 500 empresas más grandes de EE.UU. y aprovecha el interés compuesto.</div>
        </div>
      </div>
    </div>
    <div class="foot">@richgirlclub_xime · empieza pequeño, pero empieza hoy</div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC2Slide3(cloudsUri) {
  // Estilo T1 + Paleta B (Twilight Clouds / Dusty Rose — Ref 5 + Ref 3)
  const css = `
    body { background: #4D4152; color: #FAF8F5; font-family: 'Playfair Display', serif; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center;
    }
    .veil {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(66,54,74,0.48) 0%, rgba(126,114,133,0.34) 50%, rgba(66,54,74,0.68) 100%);
    }
    .wrap {
      position: absolute; inset: 0; padding: 78px 84px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .micro {
      font-family: 'Inter', sans-serif; font-size: 17px; letter-spacing: 2.6px;
      display: flex; justify-content: space-between; color: rgba(250,248,245,0.88);
    }
    .center {
      text-align: center; max-width: 860px; margin: 0 auto;
    }
    .quote {
      font-size: 74px; line-height: 1.12; font-weight: 400;
      text-shadow: 0 8px 30px rgba(40,26,44,0.45);
    }
    .quote em { font-style: italic; color: #F5DCDE; }
    .sub {
      margin-top: 38px;
      font-family: 'Inter', sans-serif; font-size: 29px; line-height: 1.48;
      color: rgba(250,248,245,0.95); max-width: 720px; margin-left: auto; margin-right: auto;
      text-shadow: 0 4px 16px rgba(40,26,44,0.4);
    }
    .swatches {
      display: flex; justify-content: center; gap: 14px; align-items: center;
    }
    .sw { width: 34px; height: 8px; border-radius: 99px; opacity: 0.92; }
  `;
  const body = `
    <img class="bg" src="${cloudsUri}" />
    <div class="veil"></div>
    <div class="wrap">
      <div class="micro">
        <span>RICH GIRL CLUB</span>
        <span>INTERÉS COMPUESTO</span>
        <span>03/04</span>
      </div>
      <div class="center">
        <div class="quote">No necesitas <em>mucho</em> dinero para empezar; necesitas empezar para tener <em>mucho</em>.</div>
        <div class="sub">Invertir $100 esta semana no te hará millonaria mañana, pero construye la identidad de la mujer que sí lo será.</div>
      </div>
      <div class="swatches">
        <div class="sw" style="background:#7E7285"></div>
        <div class="sw" style="background:#B38D98"></div>
        <div class="sw" style="background:#C98A91"></div>
        <div class="sw" style="background:#E8B2B8"></div>
        <div class="sw" style="background:#F5DCDE"></div>
      </div>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function htmlC2Slide4(photoUri) {
  // Estilo Ref 3 (Checklist Journaling)
  const css = `
    body { background: #3D312B; color: #FAF8F5; font-family: 'Playfair Display', serif; }
    .bg {
      position: absolute; inset: 0; width: 100%; height: 100%;
      object-fit: cover; object-position: center;
      filter: brightness(0.76) saturate(0.88);
    }
    .wrap {
      position: absolute; inset: 0; padding: 72px 78px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .micro {
      font-family: 'Inter', sans-serif; font-size: 17px; letter-spacing: 2.6px;
      display: flex; justify-content: space-between; color: rgba(250,248,245,0.88);
    }
    .top-txt { max-width: 780px; margin-top: 14px; }
    .h1 {
      font-size: 62px; line-height: 1.1; font-weight: 400;
      text-shadow: 0 6px 24px rgba(0,0,0,0.45);
    }
    .h1 em { font-style: italic; color: #F5DCDE; }
    .paper {
      background: #F7F1E8;
      color: #443025;
      border-radius: 18px;
      padding: 46px 52px;
      width: 680px;
      align-self: flex-end;
      transform: rotate(-1.8deg);
      box-shadow: 0 26px 60px rgba(24,14,10,0.45);
    }
    .paper-head {
      font-family: 'Caveat', cursive; font-size: 56px; color: #443025;
      margin-bottom: 24px;
    }
    .chk {
      display: flex; align-items: center; gap: 20px;
      font-family: 'Caveat', cursive; font-size: 44px; line-height: 1.35;
      color: #443025; margin-bottom: 10px;
    }
    .box {
      width: 30px; height: 30px; border: 2.5px solid #7F5836; border-radius: 6px;
      display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
      background: rgba(236,156,157,0.22);
    }
    .cta {
      font-family: 'Inter', sans-serif; font-size: 22px; color: #FAF8F5;
      display: flex; justify-content: space-between; align-items: center;
      text-shadow: 0 2px 10px rgba(0,0,0,0.5);
    }
  `;
  const tick = `<svg width="18" height="18" viewBox="0 0 20 20" fill="none"><path d="M4 10.5L8 14.5L16 5.5" stroke="#5C212C" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  const body = `
    <img class="bg" src="${photoUri}" />
    <div class="wrap">
      <div class="micro">
        <span>RICH GIRL CLUB</span>
        <span>2026</span>
        <span>04/04</span>
      </div>
      <div class="top-txt">
        <div class="h1">Pequeñas decisiones también <em>transforman</em>.</div>
      </div>
      <div class="paper">
        <div class="paper-head">Hoy elijo:</div>
        <div class="chk"><span class="box">${tick}</span> Elegir 1 plataforma regulada</div>
        <div class="chk"><span class="box">${tick}</span> Invertir mis primeros $100</div>
        <div class="chk"><span class="box">${tick}</span> Automatizar cada quincena</div>
        <div class="chk"><span class="box">${tick}</span> Guardar y enviar a mi amiga</div>
      </div>
      <div class="cta">
        <span>@richgirlclub_xime</span>
        <span>¿Con cuál de las 3 rutas empiezas tú? ↓</span>
      </div>
    </div>
  `;
  return wrapDoc(1080, 1350, css, body);
}

function run(photos, opts = {}) {
  const uReel1 = toDataUri(photos.reel1);
  const uReel2 = toDataUri(photos.reel2);
  const uDesk = toDataUri(photos.c1Desk);
  const uMsg = toDataUri(photos.c1Msg);
  const uMorn = toDataUri(photos.c2Morning);
  const uCloud = toDataUri(photos.c2Clouds);

  if (!opts.carouselsOnly) {
    // 1. Renderizar frames de los 2 Reels (9:16)
    const r1Frame = renderHtmlToPng(htmlReel1(uReel1), 1080, 1920, path.join(OUT_DIR, 'reel_01_play_money_frame.png'));
    const r2Frame = renderHtmlToPng(htmlReel2(uReel2), 1080, 1920, path.join(OUT_DIR, 'reel_02_ingresos_variables_frame.png'));

    // 2. Compilar los 2 Reels MP4 con audio rotativo de audio-library
    renderReelMp4({
      framePng: r1Frame,
      audioMp3: path.join(ROOT, 'audio-library', 'track_08_fade.mp3'),
      audioStartSec: 10,
      durationSec: 10,
      outputMp4: path.join(OUT_DIR, 'reel_01_play_money.mp4')
    });
    renderReelMp4({
      framePng: r2Frame,
      audioMp3: path.join(ROOT, 'audio-library', 'track_11_apple_juice.mp3'),
      audioStartSec: 8,
      durationSec: 10,
      outputMp4: path.join(OUT_DIR, 'reel_02_ingresos_variables.mp4')
    });
  }

  // 3. Renderizar Carrusel 1 (4 slides, 4:5)
  const c1Dir = path.join(OUT_DIR, 'carrusel_01_mezclar_dinero');
  renderHtmlToPng(htmlC1Slide1(), 1080, 1350, path.join(c1Dir, 'slide_01_portada.png'));
  renderHtmlToPng(htmlC1Slide2(uDesk), 1080, 1350, path.join(c1Dir, 'slide_02_regla_dos_cuentas.png'));
  renderHtmlToPng(htmlC1Slide3(), 1080, 1350, path.join(c1Dir, 'slide_03_ritual_semanal.png'));
  renderHtmlToPng(htmlC1Slide4(uMsg), 1080, 1350, path.join(c1Dir, 'slide_04_mensaje_cierre.png'));

  // 4. Renderizar Carrusel 2 (4 slides, 4:5)
  const c2Dir = path.join(OUT_DIR, 'carrusel_02_invertir_100');
  renderHtmlToPng(htmlC2Slide1(uMorn), 1080, 1350, path.join(c2Dir, 'slide_01_portada_polaroid.png'));
  renderHtmlToPng(htmlC2Slide2(uMorn, uDesk, uCloud), 1080, 1350, path.join(c2Dir, 'slide_02_tres_rutas.png'));
  renderHtmlToPng(htmlC2Slide3(uCloud), 1080, 1350, path.join(c2Dir, 'slide_03_mentalidad_nubes.png'));
  renderHtmlToPng(htmlC2Slide4(uMorn), 1080, 1350, path.join(c2Dir, 'slide_04_checklist.png'));

  console.log('\n🎉 ¡Pack de Prueba V2 completo!');
}

if (require.main === module) {
  const manifestPath = process.argv[2];
  const carouselsOnly = process.argv.includes('--carousels-only');
  if (!manifestPath) {
    console.error('Uso: node render-editorial-v2.js <photos_manifest.json> [--carousels-only]');
    process.exit(1);
  }
  const photos = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));
  run(photos, { carouselsOnly });
}
