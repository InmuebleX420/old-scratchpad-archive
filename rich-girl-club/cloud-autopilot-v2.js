/**
 * RICH GIRL CLUB — Cloud Autopilot V2 (100% Autónomo con PC Apagada)
 * Funciona en GitHub Actions (ubuntu-latest) y Windows local.
 * Flujo por día objetivo (America/Mexico_City):
 *   1. Lee plan_30_dias_v2.json y busca los 3 turnos pendientes del día:
 *      - morning   (08:30 CST) -> Carrusel 4:5 (4 slides PNG -> Firebase -> Buffer IG/FB)
 *      - afternoon (13:30 CST) -> Reel Aspiracional 9:16 (MP4 -> Firebase -> Buffer IG/TikTok/FB)
 *      - night     (20:30 CST) -> Reel Consejos Rich Girl 9:16 (MP4 c/ EdgeTTS o Cascada -> Buffer)
 *   2. Renderiza con HTML/CSS/SVG en Headless Chrome/Edge + FFmpeg + audio-library/
 *   3. Sube a Firebase Storage (cdn-uploader.js) y programa en Buffer (customScheduled)
 *   4. Persiste estado en plan_30_dias_v2.json para 0 duplicados.
 *
 * Uso:
 *   node rich-girl-club/cloud-autopilot-v2.js [--dry-run] [--date=YYYY-MM-DD] [--slot=morning|afternoon|night]
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');
const { uploadToPublicCDN } = require('./cdn-uploader');

const ROOT = __dirname;
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'brand-config.json'), 'utf8'));
const PLAN_PATH = path.join(ROOT, 'plan_30_dias_v2.json');
const BANK_DIR = path.join(ROOT, 'photo-bank');
const AUDIO_DIR = path.join(ROOT, 'audio-library');
const BUILD_DIR = path.join(os.tmpdir(), 'rgc_cloud_v2_' + Date.now());

fs.mkdirSync(BUILD_DIR, { recursive: true });

function detectBrowserBin() {
  const candidates = [
    process.env.CHROME_BIN,
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/snap/bin/chromium'
  ].filter(Boolean);
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  for (const cmd of ['google-chrome', 'chromium', 'chromium-browser']) {
    const r = spawnSync('which', [cmd], { encoding: 'utf8' });
    if (r.status === 0 && r.stdout.trim()) return r.stdout.trim();
  }
  throw new Error('No se encontró navegador headless (Edge/Chrome/Chromium).');
}

function detectFfmpegBin() {
  const winLocal = path.resolve(ROOT, '../tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe');
  if (fs.existsSync(winLocal)) return winLocal;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  return 'ffmpeg';
}

const BROWSER_BIN = detectBrowserBin();
const FFMPEG_BIN = detectFfmpegBin();

function getTodayCST() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Mexico_City',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

function toDataUri(fileName) {
  const p = path.join(BANK_DIR, fileName);
  const ext = path.extname(p).toLowerCase().replace('.', '');
  return `data:${ext === 'png' ? 'image/png' : 'image/jpeg'};base64,${fs.readFileSync(p).toString('base64')}`;
}

function getAudioDuration(mp3Path) {
  const r = spawnSync(FFMPEG_BIN, ['-i', mp3Path], { encoding: 'utf8' });
  const m = ((r.stderr || '') + (r.stdout || '')).match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  if (!m) return 4.5;
  return parseFloat(m[1]) * 3600 + parseFloat(m[2]) * 60 + parseFloat(m[3]);
}

function renderHtmlToPng(html, width, height, outPng) {
  const id = path.basename(outPng, '.png') + '_' + Math.random().toString(36).slice(2, 7);
  const htmlFile = path.join(BUILD_DIR, `${id}.html`);
  const profDir = path.join(BUILD_DIR, `prof_${id}`);
  fs.writeFileSync(htmlFile, html, 'utf8');
  const url = 'file:///' + htmlFile.replace(/\\/g, '/').replace(/ /g, '%20');

  const modes = ['--headless=new', '--headless'];
  for (const mode of modes) {
    const args = [
      mode,
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--no-first-run',
      '--disable-extensions',
      '--hide-scrollbars',
      '--force-device-scale-factor=1',
      `--window-size=${width},${height}`,
      '--virtual-time-budget=5000',
      `--user-data-dir=${profDir}`,
      `--screenshot=${outPng}`,
      url
    ];
    spawnSync(BROWSER_BIN, args, { timeout: 40000, encoding: 'utf8' });
    if (fs.existsSync(outPng) && fs.statSync(outPng).size > 5000) {
      try { fs.rmSync(profDir, { recursive: true, force: true }); } catch (_) {}
      return outPng;
    }
  }
  throw new Error(`Headless render falló para ${outPng}`);
}

function makeClipFromPng(pngPath, durationSec, outMp4, withZoom = true) {
  const frames = Math.max(15, Math.round(durationSec * 30));
  const vf = withZoom
    ? `scale=2160:3840:flags=lanczos,zoompan=z='1+0.035*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,format=yuv420p`
    : `scale=1080:1920,format=yuv420p`;

  const r = spawnSync(FFMPEG_BIN, [
    '-y', '-loop', '1', '-framerate', '30', '-t', durationSec.toFixed(2),
    '-i', pngPath, '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    outMp4
  ], { encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error(`FFmpeg clip error: ${(r.stderr || '').slice(-400)}`);
  return outMp4;
}

function concatClipsWithAudio({ clips, musicMp3, musicStart = 10, musicVol = 0.9, voiceMp3 = null, outputMp4 }) {
  const listFile = path.join(BUILD_DIR, `concat_${Date.now()}.txt`);
  fs.writeFileSync(listFile, clips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'), 'utf8');
  const vOnly = path.join(BUILD_DIR, `vonly_${Date.now()}.mp4`);
  const rc = spawnSync(FFMPEG_BIN, ['-y', '-f', 'concat', '-safe', '0', '-i', listFile, '-c', 'copy', vOnly], { encoding: 'utf8' });
  if (rc.status !== 0) throw new Error(`Concat error: ${(rc.stderr || '').slice(-400)}`);

  const totalDur = getAudioDuration(vOnly);
  const fadeOut = Math.max(0.5, totalDur - 0.9).toFixed(2);
  let args;
  if (voiceMp3) {
    const fc = `[1:a]volume=1.05,apad[vo];[2:a]atrim=start=${musicStart}:duration=${totalDur.toFixed(2)},asetpts=PTS-STARTPTS,volume=${musicVol},afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOut}:d=0.9[bg];[vo][bg]amix=inputs=2:duration=first:dropout_transition=2[a]`;
    args = ['-y', '-i', vOnly, '-i', voiceMp3, '-i', musicMp3, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', outputMp4];
  } else {
    const fc = `[1:a]atrim=start=${musicStart}:duration=${totalDur.toFixed(2)},asetpts=PTS-STARTPTS,volume=${musicVol},afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOut}:d=0.9[a]`;
    args = ['-y', '-i', vOnly, '-i', musicMp3, '-filter_complex', fc, '-map', '0:v', '-map', '[a]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', outputMp4];
  }
  const rm = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8', timeout: 120000 });
  if (rm.status !== 0) throw new Error(`Mux error: ${(rm.stderr || '').slice(-400)}`);
  return outputMp4;
}

const FONTS = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&family=Inter:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;1,400;1,500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
`;

function wrapHtml(w, h, css, body) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">${FONTS}<style>*{box-sizing:border-box;margin:0;padding:0;}html,body{width:${w}px;height:${h}px;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased;}${css}</style></head><body>${body}</body></html>`;
}

const PALETTE_THEMES = {
  A_darkChocolateSakura: { bg: '#F4D5D7', dark: '#443025', accent: '#EC9C9D', mid: '#7F5836', cream: '#F7F1E8' },
  B_twilightClouds:      { bg: '#F5DCDE', dark: '#4A3A4B', accent: '#C98A91', mid: '#7E7285', cream: '#FAF8F5' },
  C_espressoCream:       { bg: '#F7F1E8', dark: '#2C1E18', accent: '#AA7F66', mid: '#8C7260', cream: '#FAF8F5' },
  D_modernFounder:       { bg: '#DCEBF7', dark: '#5C212C', accent: '#F7F1A9', mid: '#443025', cream: '#FAF8F5' }
};

/* =========================================================================
 * RENDERIZADOR DE CARRUSEL (4:5 para IG/FB y 9:16 Safe-Zone MP4 para TikTok)
 * ========================================================================= */
function renderCarouselSlides(item, isTikTok9x16 = false) {
  const W = 1080;
  const H = isTikTok9x16 ? 1920 : 1350;
  // En 9:16 TikTok respetamos Zona Segura estricta (X: 84–920, Y: 275–1380)
  const pad = isTikTok9x16 ? '280px 160px 545px 84px' : '78px 82px';
  const suffix = isTikTok9x16 ? 'tt' : 'ig';
  const pal = PALETTE_THEMES[item.palette] || PALETTE_THEMES.A_darkChocolateSakura;
  const p1 = toDataUri(item.photos[0]);
  const p2 = toDataUri(item.photos[1] || item.photos[0]);
  const outSlides = [];

  // Slide 1: Portada limpia con resaltador (T4)
  const s1Html = wrapHtml(W, H, `
    body { background:${pal.bg}; color:${pal.dark}; font-family:'Plus Jakarta Sans',sans-serif; padding:${pad}; display:flex; flex-direction:column; justify-content:space-between; }
    .top { display:flex; justify-content:space-between; font-family:'Inter',sans-serif; font-size:17px; letter-spacing:2.2px; text-transform:uppercase; color:${pal.mid}; font-weight:600; }
    .center { text-align:center; display:flex; flex-direction:column; align-items:center; }
    .kicker { font-family:'Caveat',cursive; font-size:${isTikTok9x16 ? 42 : 48}px; color:${pal.mid}; margin-bottom:14px; }
    .h1 { font-size:${isTikTok9x16 ? 66 : 80}px; font-weight:800; line-height:1.06; letter-spacing:-2.2px; max-width:820px; }
    .hl { background:${pal.cream}; padding:6px 20px 12px 20px; border-radius:16px; display:inline-block; margin-top:10px; box-shadow:0 5px 0 ${pal.accent}; }
    .sub { margin-top:32px; font-family:'Inter',sans-serif; font-size:${isTikTok9x16 ? 27 : 30}px; line-height:1.4; color:${pal.dark}; opacity:0.88; max-width:720px; }
    .foot { display:flex; justify-content:space-between; align-items:center; border-top:1.5px solid rgba(68,48,37,0.16); padding-top:22px; font-family:'Inter',sans-serif; font-size:20px; color:${pal.mid}; font-weight:500; }
    .swipe { font-family:'Caveat',cursive; font-size:36px; color:${pal.dark}; }
  `, `
    <div class="top"><span>RICH GIRL CLUB</span><span>${item.pillar} · 01/04</span></div>
    <div class="center">
      <div class="kicker">hablemos claro...</div>
      <div class="h1"><span class="hl">${item.content.hook}</span></div>
      <div class="sub">${item.content.sub}</div>
    </div>
    <div class="foot"><span>@richgirlclub_xime</span><span class="swipe">${isTikTok9x16 ? 'mira el paso a paso →' : 'desliza para ver el paso a paso →'}</span></div>
  `);
  outSlides.push(renderHtmlToPng(s1Html, W, H, path.join(BUILD_DIR, `${item.id}_${suffix}_s1.png`)));

  // Slide 2: Foto 35mm + Paso 1 (T2)
  const s2Html = wrapHtml(W, H, `
    body { background:#2C1E18; color:#FAF8F5; font-family:'Playfair Display',serif; }
    .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
    .ov { position:absolute; inset:0; background:linear-gradient(180deg, rgba(44,30,24,0.62) 0%, rgba(44,30,24,0.18) 50%, rgba(44,30,24,0.78) 100%); }
    .wrap { position:absolute; inset:0; padding:${pad}; display:flex; flex-direction:column; justify-content:space-between; }
    .top { display:flex; justify-content:space-between; font-family:'Inter',sans-serif; font-size:17px; letter-spacing:2.2px; color:rgba(250,248,245,0.88); }
    .title { font-size:${isTikTok9x16 ? 54 : 60}px; line-height:1.1; font-weight:400; max-width:640px; text-shadow:0 6px 24px rgba(0,0,0,0.45); margin-top:20px; }
    .title em { font-style:italic; color:#F4D5D7; }
    .card { background:rgba(68,48,37,0.82); backdrop-filter:blur(12px); border:1px solid rgba(244,213,215,0.35); border-radius:22px; padding:30px 34px; }
    .lbl { font-family:'Inter',sans-serif; font-size:17px; font-weight:700; letter-spacing:2px; color:#EC9C9D; text-transform:uppercase; margin-bottom:10px; }
    .txt { font-family:'Inter',sans-serif; font-size:${isTikTok9x16 ? 28 : 31}px; line-height:1.38; color:#FAF8F5; }
  `, `
    <img class="bg" src="${p1}" />
    <div class="ov"></div>
    <div class="wrap">
      <div>
        <div class="top"><span>RICH GIRL CLUB · GUÍA PRÁCTICA</span><span>02/04</span></div>
        <div class="title">El primer paso para <em>ordenarlo hoy</em></div>
      </div>
      <div class="card">
        <div class="lbl">Paso 01</div>
        <div class="txt">${item.content.steps[0]}</div>
      </div>
    </div>
  `);
  outSlides.push(renderHtmlToPng(s2Html, W, H, path.join(BUILD_DIR, `${item.id}_${suffix}_s2.png`)));

  // Slide 3: Pasos 01, 02 y 03 en Tarjeta Editorial Oscura
  const s3Html = wrapHtml(W, H, `
    body { background:${pal.dark}; color:#FAF8F5; font-family:'Plus Jakarta Sans',sans-serif; padding:${pad}; display:flex; flex-direction:column; justify-content:space-between; }
    .top { display:flex; justify-content:space-between; font-family:'Inter',sans-serif; font-size:17px; letter-spacing:2.2px; color:#EC9C9D; font-weight:600; }
    .title { font-family:'Playfair Display',serif; font-size:${isTikTok9x16 ? 54 : 62}px; line-height:1.08; font-weight:400; margin-top:14px; }
    .title em { font-style:italic; color:#F4D5D7; }
    .list { display:flex; flex-direction:column; gap:${isTikTok9x16 ? 18 : 22}px; }
    .row { background:rgba(255,255,255,0.08); border:1px solid rgba(244,213,215,0.25); border-radius:20px; padding:${isTikTok9x16 ? '22px 26px' : '28px 34px'}; display:flex; gap:20px; align-items:center; }
    .num { font-family:'Playfair Display',serif; font-style:italic; font-size:${isTikTok9x16 ? 40 : 48}px; color:#EC9C9D; min-width:54px; }
    .txt { font-family:'Inter',sans-serif; font-size:${isTikTok9x16 ? 24 : 28}px; line-height:1.36; color:#FAF8F5; }
    .foot { display:flex; justify-content:space-between; font-family:'Inter',sans-serif; font-size:19px; color:rgba(250,248,245,0.72); border-top:1px solid rgba(250,248,245,0.18); padding-top:20px; }
  `, `
    <div>
      <div class="top"><span>SISTEMA ACCIONABLE</span><span>03/04</span></div>
      <div class="title">3 pasos para tu <em>calma financiera</em></div>
    </div>
    <div class="list">
      <div class="row"><div class="num">01</div><div class="txt">${item.content.steps[0]}</div></div>
      <div class="row"><div class="num">02</div><div class="txt">${item.content.steps[1]}</div></div>
      <div class="row"><div class="num">03</div><div class="txt">${item.content.steps[2]}</div></div>
    </div>
    <div class="foot"><span>@richgirlclub_xime</span><span>Guarda este resumen</span></div>
  `);
  outSlides.push(renderHtmlToPng(s3Html, W, H, path.join(BUILD_DIR, `${item.id}_${suffix}_s3.png`)));

  // Slide 4: Cierre iOS New Message + CTA Guardar / Compartir / Seguir (T6)
  const s4Html = wrapHtml(W, H, `
    body { background:#2C1E18; font-family:'Inter',sans-serif; }
    .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:brightness(0.8); }
    .wrap { position:absolute; inset:0; padding:${pad}; display:flex; flex-direction:column; justify-content:space-between; }
    .top { display:flex; justify-content:space-between; font-size:17px; letter-spacing:2.2px; color:rgba(250,248,245,0.9); text-shadow:0 2px 8px rgba(0,0,0,0.5); }
    .msg { background:rgba(255,255,255,0.96); border-radius:26px; padding:${isTikTok9x16 ? '34px 36px' : '42px 44px'}; box-shadow:0 26px 60px rgba(0,0,0,0.45); max-width:840px; margin:0 auto; }
    .mh { display:flex; justify-content:space-between; align-items:center; margin-bottom:18px; }
    .mt { font-size:30px; font-weight:700; color:#181615; }
    .btn { width:48px; height:48px; border-radius:50%; background:#EC9C9D; display:flex; align-items:center; justify-content:center; color:#fff; font-size:24px; font-weight:700; }
    .mb { font-size:${isTikTok9x16 ? 28 : 32}px; line-height:1.4; color:#443025; font-weight:500; }
    .cta-row { display:flex; flex-wrap:wrap; gap:12px; justify-content:center; }
    .pill { background:rgba(250,248,245,0.95); color:#443025; font-size:20px; font-weight:600; padding:13px 22px; border-radius:999px; box-shadow:0 8px 20px rgba(0,0,0,0.25); }
    .pill.accent { background:#EC9C9D; color:#2C1E18; font-weight:700; }
  `, `
    <img class="bg" src="${p2}" />
    <div class="wrap">
      <div class="top"><span>RICH GIRL CLUB</span><span>04/04</span></div>
      <div class="msg">
        <div class="mh"><div class="mt">New Message</div><div class="btn">↑</div></div>
        <div class="mb">${item.content.closing}</div>
      </div>
      <div class="cta-row">
        <div class="pill">Guarda este post</div>
        <div class="pill">Compártelo</div>
        <div class="pill accent">Sigue @richgirlclub_xime</div>
      </div>
    </div>
  `);
  outSlides.push(renderHtmlToPng(s4Html, W, H, path.join(BUILD_DIR, `${item.id}_${suffix}_s4.png`)));

  return outSlides;
}

function renderTikTokCarouselMp4(item) {
  const slides9x16 = renderCarouselSlides(item, true);
  const clips = slides9x16.map((png, idx) =>
    makeClipFromPng(png, idx === 3 ? 3.5 : 2.8, path.join(BUILD_DIR, `${item.id}_tt_c${idx}.mp4`), true)
  );
  const musicPath = path.join(AUDIO_DIR, item.audioTrack || 'track_08_fade.mp3');
  const outMp4 = path.join(BUILD_DIR, `${item.id}_tiktok.mp4`);
  return concatClipsWithAudio({ clips, musicMp3: musicPath, musicStart: 10, musicVol: 0.9, outputMp4: outMp4 });
}

/* =========================================================================
 * RENDERIZADOR DE REELS 9:16 (CON SAFE ZONES Y CTA)
 * ========================================================================= */
const CTA_BAR_CSS = `
  .cta-bar { display:flex; flex-wrap:wrap; gap:12px; align-items:center; }
  .cta-pill { font-family:'Inter',sans-serif; font-size:21px; font-weight:600; padding:13px 22px; border-radius:999px; background:rgba(250,248,245,0.94); color:#443025; box-shadow:0 8px 22px rgba(0,0,0,0.25); }
  .cta-pill.accent { background:#EC9C9D; color:#2C1E18; font-weight:700; }
`;
const CTA_BAR_HTML = `
  <div class="cta-bar">
    <div class="cta-pill">Guarda este reel</div>
    <div class="cta-pill">Compártelo</div>
    <div class="cta-pill accent">Sigue @richgirlclub_xime</div>
  </div>
`;

async function renderReelMp4(item) {
  const musicPath = path.join(AUDIO_DIR, item.audioTrack || 'track_08_fade.mp3');
  const outMp4 = path.join(BUILD_DIR, `${item.id}.mp4`);

  if (item.template === 'editorial_serif') {
    const bgUri = toDataUri(item.photos[0]);
    const html = wrapHtml(1080, 1920, `
      body { background:#2C1E18; font-family:'Playfair Display',serif; color:#FAF8F5; }
      .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
      .veil { position:absolute; inset:0; background:linear-gradient(180deg, rgba(44,30,24,0.68) 0%, rgba(44,30,24,0.45) 45%, rgba(44,30,24,0.72) 100%); }
      .safe { position:absolute; left:86px; top:280px; width:820px; height:1065px; display:flex; flex-direction:column; justify-content:space-between; }
      .micro { font-family:'Inter',sans-serif; font-size:16px; letter-spacing:2.8px; text-transform:uppercase; color:rgba(250,248,245,0.86); display:flex; justify-content:space-between; border-bottom:1px solid rgba(250,248,245,0.24); padding-bottom:16px; }
      .title { font-size:78px; line-height:1.08; font-weight:400; text-shadow:0 8px 30px rgba(0,0,0,0.45); margin-top:40px; }
      .title em { font-style:italic; color:#F4D5D7; }
      .sub { margin-top:30px; font-size:34px; line-height:1.38; font-style:italic; color:rgba(250,248,245,0.92); max-width:660px; }
      .note { background:rgba(68,48,37,0.74); backdrop-filter:blur(10px); border:1px solid rgba(244,213,215,0.35); border-radius:20px; padding:22px 28px; font-family:'Inter',sans-serif; font-size:23px; line-height:1.35; margin-bottom:16px; }
      ${CTA_BAR_CSS}
    `, `
      <img class="bg" src="${bgUri}" />
      <div class="veil"></div>
      <div class="safe">
        <div>
          <div class="micro"><span>RICH GIRL CLUB</span><span>${item.pillar}</span><span>@RICHGIRLCLUB_XIME</span></div>
          <div class="title">${item.content.titleHtml}</div>
          <div class="sub">${item.content.sub}</div>
        </div>
        <div>
          <div class="note">${item.content.note}</div>
          ${CTA_BAR_HTML}
        </div>
      </div>
    `);
    const png = renderHtmlToPng(html, 1080, 1920, path.join(BUILD_DIR, `${item.id}_f.png`));
    const clip = makeClipFromPng(png, 10, path.join(BUILD_DIR, `${item.id}_c.mp4`), true);
    return concatClipsWithAudio({ clips: [clip], musicMp3: musicPath, musicStart: 10, musicVol: 0.92, outputMp4: outMp4 });
  }

  if (item.template === 'cut_to_the_beat') {
    const bullets = [item.content.sub, item.content.note, 'Aplica 1 paso hoy sin presión', 'Construye calma patrimonial cada semana'];
    const clips = [];
    for (let i = 0; i < 4; i++) {
      const bgUri = toDataUri(item.photos[i % item.photos.length]);
      const html = wrapHtml(1080, 1920, `
        body { background:#2C1E18; font-family:'Plus Jakarta Sans',sans-serif; color:#FAF8F5; }
        .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center 25%; }
        .shade { position:absolute; inset:0; background:linear-gradient(180deg, rgba(28,20,16,0.58) 0%, rgba(28,20,16,0.18) 48%, rgba(28,20,16,0.72) 100%); }
        .safe { position:absolute; left:84px; top:280px; width:824px; height:1065px; display:flex; flex-direction:column; justify-content:space-between; }
        .top { display:flex; justify-content:space-between; font-family:'Inter',sans-serif; font-size:17px; letter-spacing:2.4px; text-transform:uppercase; }
        .big { font-size:66px; font-weight:800; line-height:1.04; letter-spacing:-2px; color:#F7F1A9; text-shadow:0 8px 26px rgba(0,0,0,0.55); margin-top:20px; }
        .big em { font-style:normal; color:#F4B8D4; }
        .pill { background:rgba(255,255,255,0.95); color:#443025; font-family:'Inter',sans-serif; font-size:27px; font-weight:700; padding:20px 28px; border-radius:20px; max-width:780px; box-shadow:0 12px 30px rgba(0,0,0,0.3); margin-bottom:14px; }
        ${CTA_BAR_CSS}
      `, `
        <img class="bg" src="${bgUri}" />
        <div class="shade"></div>
        <div class="safe">
          <div>
            <div class="top"><span>FOUNDER DIARIES · ${item.pillar}</span><span>0${i + 1}/04</span></div>
            <div class="big">${item.content.titleHtml}</div>
          </div>
          <div>
            <div class="pill">0${i + 1} · ${bullets[i]}</div>
            ${i === 3 ? CTA_BAR_HTML : ''}
          </div>
        </div>
      `);
      const png = renderHtmlToPng(html, 1080, 1920, path.join(BUILD_DIR, `${item.id}_b${i}.png`));
      clips.push(makeClipFromPng(png, i === 3 ? 3.2 : 2.3, path.join(BUILD_DIR, `${item.id}_bc${i}.mp4`), true));
    }
    return concatClipsWithAudio({ clips, musicMp3: musicPath, musicStart: 12, musicVol: 0.92, outputMp4: outMp4 });
  }

  if (item.template === 'micropodcast_tts') {
    const tts = new EdgeTTS({ voice: 'es-MX-DaliaNeural', lang: 'es-MX', outputFormat: 'audio-24khz-96kbitrate-mono-mp3', rate: '+3%' });
    const segTexts = [
      item.content.voiceText,
      `Paso uno: ${item.content.cards[0]} Paso dos: ${item.content.cards[1]}`,
      `Paso tres: ${item.content.cards[2]} Guarda este reel, compártelo y sigue a Rich Girl Club.`
    ];
    const clips = [];
    const auds = [];
    for (let i = 0; i < 3; i++) {
      const mp3 = path.join(BUILD_DIR, `${item.id}_v${i}.mp3`);
      await tts.ttsPromise(segTexts[i], mp3);
      const dur = getAudioDuration(mp3) + 0.45;
      auds.push(mp3);
      const bgUri = toDataUri(item.photos[i % item.photos.length]);
      const html = wrapHtml(1080, 1920, `
        body { background:#362833; color:#FAF8F5; font-family:'Playfair Display',serif; }
        .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; }
        .veil { position:absolute; inset:0; background:linear-gradient(180deg, rgba(44,30,24,0.6) 0%, rgba(44,30,24,0.35) 50%, rgba(44,30,24,0.72) 100%); }
        .safe { position:absolute; left:86px; top:280px; width:820px; height:1065px; display:flex; flex-direction:column; justify-content:space-between; }
        .micro { font-family:'Inter',sans-serif; font-size:16px; letter-spacing:2.8px; text-transform:uppercase; display:flex; justify-content:space-between; border-bottom:1px solid rgba(250,248,245,0.24); padding-bottom:16px; }
        .wave { display:inline-block; background:rgba(244,213,215,0.2); border:1px solid rgba(244,213,215,0.45); padding:10px 18px; border-radius:999px; font-family:'Inter',sans-serif; font-size:17px; color:#F5DCDE; margin-bottom:24px; }
        .q { font-size:60px; line-height:1.15; text-shadow:0 8px 28px rgba(0,0,0,0.5); }
        ${CTA_BAR_CSS}
      `, `
        <img class="bg" src="${bgUri}" />
        <div class="veil"></div>
        <div class="safe">
          <div class="micro"><span>AUDIO DIARY · ${item.pillar}</span><span>0${i + 1}/03</span><span>@RICHGIRLCLUB_XIME</span></div>
          <div><div class="wave">● NOTA DE VOZ RICH GIRL</div><div class="q">${segTexts[i]}</div></div>
          <div>${i === 2 ? CTA_BAR_HTML : ''}</div>
        </div>
      `);
      const png = renderHtmlToPng(html, 1080, 1920, path.join(BUILD_DIR, `${item.id}_p${i}.png`));
      clips.push(makeClipFromPng(png, dur, path.join(BUILD_DIR, `${item.id}_pc${i}.mp4`), true));
    }
    const vList = path.join(BUILD_DIR, `${item.id}_vlist.txt`);
    fs.writeFileSync(vList, auds.map(a => `file '${a.replace(/\\/g, '/')}'`).join('\n'), 'utf8');
    const fullV = path.join(BUILD_DIR, `${item.id}_fullv.mp3`);
    spawnSync(FFMPEG_BIN, ['-y', '-f', 'concat', '-safe', '0', '-i', vList, '-c', 'copy', fullV], { encoding: 'utf8' });
    return concatClipsWithAudio({ clips, musicMp3: musicPath, musicStart: 10, musicVol: 0.16, voiceMp3: fullV, outputMp4: outMp4 });
  }

  // Fallback / ios_cascade / ios_highlight_pills
  const bgUri = toDataUri(item.photos[0]);
  const cards = item.content.cards || [];
  const clips = [];
  for (let step = 1; step <= 4; step++) {
    const showCta = step === 4;
    const listHtml = cards.slice(0, Math.min(step, cards.length)).map((c, idx) => `
      <div class="card"><div class="ct"><span>New Message · 0${idx + 1}</span><span>ahora</span></div><div class="cm">${c}</div></div>
    `).join('');
    const html = wrapHtml(1080, 1920, `
      body { background:#2C1E18; font-family:'Inter',sans-serif; color:#FAF8F5; }
      .bg { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; filter:brightness(0.76); }
      .safe { position:absolute; left:84px; top:278px; width:824px; height:1075px; display:flex; flex-direction:column; justify-content:space-between; }
      .title { font-family:'Playfair Display',serif; font-size:50px; line-height:1.1; text-shadow:0 6px 20px rgba(0,0,0,0.55); margin-top:8px; }
      .stack { display:flex; flex-direction:column; gap:18px; }
      .card { background:rgba(255,255,255,0.96); color:#443025; border-radius:22px; padding:22px 26px; box-shadow:0 16px 36px rgba(0,0,0,0.4); }
      .ct { display:flex; justify-content:space-between; font-size:17px; font-weight:700; color:#7F5836; margin-bottom:8px; }
      .cm { font-size:27px; line-height:1.34; color:#2C1E18; }
      ${CTA_BAR_CSS}
    `, `
      <img class="bg" src="${bgUri}" />
      <div class="safe">
        <div>
          <div style="font-size:16px;letter-spacing:2.4px;text-transform:uppercase;">CONSEJOS RICH GIRL · ${item.pillar}</div>
          <div class="title">${item.content.voiceText}</div>
        </div>
        <div class="stack">${listHtml}</div>
        <div>${showCta ? CTA_BAR_HTML : ''}</div>
      </div>
    `);
    const png = renderHtmlToPng(html, 1080, 1920, path.join(BUILD_DIR, `${item.id}_c${step}.png`));
    clips.push(makeClipFromPng(png, showCta ? 3.4 : 2.1, path.join(BUILD_DIR, `${item.id}_cc${step}.mp4`), false));
  }
  return concatClipsWithAudio({ clips, musicMp3: musicPath, musicStart: 8, musicVol: 0.92, outputMp4: outMp4 });
}

/* =========================================================================
 * BUFFER MCP CLIENT
 * ========================================================================= */
async function callBuffer(method, args) {
  const res = await fetch(CONFIG.buffer.mcpUrl, {
    method: 'POST',
    headers: {
      'Authorization': 'Bearer ' + (process.env.BUFFER_TOKEN_RICH_GIRL || process.env.BUFFER_TOKEN || CONFIG.buffer.token),
      'Content-Type': 'application/json',
      'Accept': 'application/json, text/event-stream'
    },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now(), method: 'tools/call', params: { name: method, arguments: args } })
  });
  const txt = await res.text();
  if (!res.ok) throw new Error(`Buffer HTTP ${res.status}: ${txt.slice(0, 300)}`);
  const sse = txt.match(/data:\s*(\{.*\})/);
  const data = JSON.parse(sse ? sse[1] : txt);
  if (data.error) throw new Error(JSON.stringify(data.error));
  const text = data.result?.content?.[0]?.text;
  if (data.result?.isError) throw new Error(text || JSON.stringify(data.result));
  if (text) {
    if (text.startsWith('MCP error')) throw new Error(text);
    const parsed = JSON.parse(text);
    if (parsed && parsed.error) throw new Error(typeof parsed.error === 'object' ? JSON.stringify(parsed.error) : parsed.error);
    return parsed;
  }
  return data;
}

async function getActiveChannelsMap() {
  const list = await callBuffer('list_channels', { organizationId: CONFIG.buffer.organizationId });
  const active = {};
  for (const ch of list) {
    if (!ch.isDisconnected && !ch.isLocked) {
      active[ch.service] = ch.id;
    } else {
      console.log(`⚠️ Canal ${ch.service} (${ch.displayName}) omitido por estado: disconnected=${ch.isDisconnected}, locked=${ch.isLocked}`);
    }
  }
  return active;
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const shareNow = args.includes('--share-now');
  const dateArg = (args.find(a => a.startsWith('--date=')) || '').split('=')[1];
  const slotArg = (args.find(a => a.startsWith('--slot=')) || '').split('=')[1];

  const targetDate = dateArg || getTodayCST();
  const plan = JSON.parse(fs.readFileSync(PLAN_PATH, 'utf8'));

  const pendingForDate = plan.items.filter(it =>
    it.date === targetDate &&
    it.status !== 'scheduled' &&
    it.status !== 'dispatched' &&
    (!slotArg || it.slot === slotArg)
  );

  console.log(`🌸 [RICH GIRL CLUB AUTOPILOT V2] Fecha objetivo: ${targetDate} CST | Dry-Run: ${dryRun}`);
  console.log(`🌐 Browser: ${BROWSER_BIN} | 🎥 FFmpeg: ${FFMPEG_BIN}`);

  if (pendingForDate.length === 0) {
    console.log(`✅ No hay publicaciones pendientes para ${targetDate}.`);
    return;
  }

  const activeChannels = dryRun ? CONFIG.buffer.channels : await getActiveChannelsMap();
  console.log('📡 Canales activos:', Object.keys(activeChannels).join(', '));

  const now = new Date();

  for (const item of pendingForDate) {
    console.log(`\n------------------------------------------------------`);
    console.log(`🚀 Procesando [${item.slot.toUpperCase()}] ${item.id} (${item.dueAt}) — ${item.category}`);

    if (!dryRun && !shareNow && new Date(item.dueAt) <= new Date(now.getTime() + 60000)) {
      console.log(`⏭️ La hora programada (${item.dueAt}) ya pasó; se omite para evitar error en customScheduled.`);
      continue;
    }

    let assetsPayload = [];
    let tiktokAssetsPayload = null;
    if (item.format === 'carousel_4x5') {
      const slideFiles = renderCarouselSlides(item, false);
      const needsTikTokVideo = item.channels.includes('tiktok') && Boolean(activeChannels.tiktok);
      const ttMp4 = needsTikTokVideo ? renderTikTokCarouselMp4(item) : null;

      if (dryRun) {
        console.log(`🧪 [DRY-RUN] ${slideFiles.length} slides 4:5 (IG/FB) renderizados en ${BUILD_DIR}`);
        if (ttMp4) console.log(`🧪 [DRY-RUN] Carrusel 9:16 Safe-Zone MP4 para TikTok renderizado: ${ttMp4}`);
      } else {
        const urls = [];
        for (const sf of slideFiles) {
          urls.push(await uploadToPublicCDN(sf));
        }
        assetsPayload = urls.map(url => ({ image: { url } }));
        item.cdnUrls = urls;
        if (ttMp4) {
          const ttUrl = await uploadToPublicCDN(ttMp4);
          tiktokAssetsPayload = [{ video: { url: ttUrl } }];
          item.tiktokCdnUrl = ttUrl;
        }
      }
    } else {
      const mp4File = await renderReelMp4(item);
      if (dryRun) {
        console.log(`🧪 [DRY-RUN] Reel renderizado: ${mp4File}`);
      } else {
        const url = await uploadToPublicCDN(mp4File);
        assetsPayload = [{ video: { url } }];
        item.cdnUrls = [url];
      }
    }

    if (dryRun) {
      console.log(`🧪 [DRY-RUN] Omitiendo subida a Buffer para ${item.id}`);
      continue;
    }

    const postIds = {};
    let anySuccess = false;
    for (const chName of item.channels) {
      const channelId = activeChannels[chName];
      if (!channelId) continue;

      const metadata = {};
      let chAssets = assetsPayload;
      if (chName === 'instagram') {
        metadata.instagram = item.format === 'carousel_4x5'
          ? { type: 'post', shouldShareToFeed: true }
          : { type: 'reel', shouldShareToFeed: true };
      } else if (chName === 'facebook') {
        metadata.facebook = { type: item.format === 'carousel_4x5' ? 'post' : 'reel' };
      } else if (chName === 'tiktok') {
        if (item.format === 'carousel_4x5') {
          if (!tiktokAssetsPayload) continue;
          chAssets = tiktokAssetsPayload;
        }
        metadata.tiktok = { isAiGenerated: false };
      }

      try {
        const postArgs = {
          organizationId: CONFIG.buffer.organizationId,
          channelId,
          schedulingType: 'automatic',
          mode: shareNow ? 'shareNow' : 'customScheduled',
          text: item.caption,
          assets: chAssets,
          metadata
        };
        if (!shareNow) postArgs.dueAt = item.dueAt;
        const res = await callBuffer('create_post', postArgs);
        postIds[chName] = res.id || 'OK';
        anySuccess = true;
        console.log(`  ✅ Programado en ${chName} (${item.dueAt}): Post ID ${postIds[chName]}`);
      } catch (err) {
        console.error(`  ❌ Error en ${chName}:`, err.message);
        postIds[chName] = `ERROR: ${err.message}`;
      }
    }

    if (anySuccess) {
      item.status = 'scheduled';
      item.scheduledAt = new Date().toISOString();
      item.bufferPostIds = postIds;
      fs.writeFileSync(PLAN_PATH, JSON.stringify(plan, null, 2), 'utf8');
    }
  }

  console.log('\n🎉 Ciclo de Autopilot V2 finalizado.');
}

main().catch(err => {
  console.error('❌ Error fatal en cloud-autopilot-v2:', err);
  process.exit(1);
});
