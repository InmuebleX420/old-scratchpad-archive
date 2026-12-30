/**
 * XIMENA CLOTHES — Cloud Autopilot (100% Autónomo y Gratuito con PC Apagada)
 * Funciona en GitHub Actions (ubuntu-latest) y Windows local.
 *
 * Itinerario diario (America/Mexico_City):
 *   - morning (09:00 CST): Reel Mirror Selfie + Frase motivacional de mujer a mujer
 *   - midday  (14:00 CST): Carrusel 4:5 Reseña de Maquillaje / Skincare (MP4 para TikTok)
 *   - night   (20:00 CST): Reel Escenario Outfit (Slow-Motion -> Stickers exactos)
 *
 * Uso:
 *   node ximena-clothes/cloud-autopilot.js [--dry-run] [--date=YYYY-MM-DD] [--slot=morning|midday|night]
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const ROOT = __dirname;
const CONFIG = JSON.parse(fs.readFileSync(path.join(ROOT, 'brand-config.json'), 'utf8'));
const CAL_PATH = path.join(ROOT, 'content_calendar.json');
const MUSIC_DIR = path.join(ROOT, 'musica');
const BUILD_DIR = path.join(os.tmpdir(), 'ximena_cloud_' + Date.now());
fs.mkdirSync(BUILD_DIR, { recursive: true });

const BUFFER_TOKEN = process.env.XIMENA_BUFFER_TOKEN || process.env.BUFFER_TOKEN || '';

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
  throw new Error('No se encontró navegador headless.');
}

function detectFfmpegBin() {
  const winLocal = path.resolve(ROOT, '../tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe');
  if (fs.existsSync(winLocal)) return winLocal;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  return 'ffmpeg';
}

const BROWSER_BIN = detectBrowserBin();
const FFMPEG_BIN = detectFfmpegBin();

function getMexicoDateStr() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: CONFIG.timezone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date());
  const m = Object.fromEntries(parts.map(p => [p.type, p.value]));
  return `${m.year}-${m.month}-${m.day}`;
}

function dayIndexFromDate(dateStr) {
  const [y, mo, d] = dateStr.split('-').map(Number);
  return Math.floor(Date.UTC(y, mo - 1, d) / 86400000);
}

function toUri(relPath) {
  const abs = path.join(ROOT, relPath);
  return `data:image/jpeg;base64,${fs.readFileSync(abs).toString('base64')}`;
}

function renderHtmlToPng(html, width, height, outputPng) {
  const id = path.basename(outputPng, '.png') + '_' + Date.now();
  const htmlFile = path.join(BUILD_DIR, `${id}.html`);
  const profileDir = path.join(BUILD_DIR, `prof_${id}`);
  fs.writeFileSync(htmlFile, html, 'utf8');
  const fileUrl = 'file:///' + htmlFile.replace(/\\/g, '/').replace(/ /g, '%20');

  const args = [
    '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
    '--disable-extensions', '--hide-scrollbars', '--force-device-scale-factor=1',
    `--window-size=${width},${height}`, '--virtual-time-budget=6000',
    `--user-data-dir=${profileDir}`, `--screenshot=${outputPng}`, fileUrl
  ];
  const res = spawnSync(BROWSER_BIN, args, { encoding: 'utf8', timeout: 45000 });
  try { fs.unlinkSync(htmlFile); } catch {}
  try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  if (!fs.existsSync(outputPng) || fs.statSync(outputPng).size === 0) {
    throw new Error(`Browser error on ${outputPng}: ${res.stderr || res.stdout}`);
  }
}

function buildSingleSlowMoReel(png, audioPath, outMp4, durSec = 7.5) {
  const frames = Math.round(durSec * 30);
  const args = [
    '-y', '-i', png, '-i', audioPath,
    '-filter_complex', `[0:v]scale=2160:3840,zoompan=z='min(zoom+0.0007,1.07)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${frames}:s=1080x1920:fps=30,format=yuv420p,setsar=1[vout]`,
    '-map', '[vout]', '-map', '1:a', '-t', String(durSec),
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-af', `afade=t=in:st=0:d=0.4,afade=t=out:st=${(durSec - 1.2).toFixed(2)}:d=1.2`,
    '-movflags', '+faststart', outMp4
  ];
  const r = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8', timeout: 90000 });
  if (r.status !== 0) throw new Error('FFmpeg error: ' + r.stderr);
}

function buildMultiStageReel(stagePngs, audioPath, outMp4, durs = [3.6, 2.0, 2.0, 3.2], isCarousel45 = false) {
  const fade = 0.35;
  const inputs = [];
  stagePngs.forEach((p, i) => {
    if (i === 0 && !isCarousel45) inputs.push('-i', p);
    else inputs.push('-loop', '1', '-t', String(durs[i]), '-i', p);
  });
  inputs.push('-i', audioPath);
  const totalDur = durs.reduce((a, b) => a + b, 0) - (stagePngs.length - 1) * fade;
  const padFilter = isCarousel45 ? 'scale=1080:1350,pad=1080:1920:0:285:#F6EFE4,' : 'scale=1080:1920,';
  const filters = stagePngs.map((_, i) => {
    if (i === 0 && !isCarousel45) {
      return `[0:v]scale=2160:3840,zoompan=z='min(zoom+0.00075,1.08)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${Math.round(durs[0] * 30)}:s=1080x1920:fps=30,format=yuv420p,setsar=1[v0]`;
    }
    return `[${i}:v]${padFilter}fps=30,format=yuv420p,setsar=1[v${i}]`;
  });
  let prev = 'v0', acc = durs[0];
  for (let i = 1; i < stagePngs.length; i++) {
    const offset = (acc - i * fade).toFixed(2);
    const out = i === stagePngs.length - 1 ? 'vout' : `x${i}`;
    filters.push(`[${prev}][v${i}]xfade=transition=fade:duration=${fade}:offset=${offset}[${out}]`);
    prev = out; acc += durs[i];
  }
  const args = [
    '-y', ...inputs, '-filter_complex', filters.join(';'), '-map', '[vout]', '-map', `${stagePngs.length}:a`,
    '-t', totalDur.toFixed(2), '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '160k', '-af', `afade=t=out:st=${(totalDur - 1.2).toFixed(2)}:d=1.2`,
    '-movflags', '+faststart', outMp4
  ];
  const r = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error('FFmpeg error: ' + r.stderr);
}

const HEAD = (w, h) => `
  <meta charset="UTF-8">
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Caveat:wght@600;700&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,600;1,700&family=DM+Sans:wght@400;500;700&display=swap" rel="stylesheet">
  <style>
    * { box-sizing:border-box; margin:0; padding:0; }
    body { width:${w}px; height:${h}px; overflow:hidden; font-family:'DM Sans',sans-serif; color:#1E1A17; background:#FAF0DF; position:relative; }
    .notebook-grid { background-color:#FAF0DF;
      background-image: linear-gradient(to right, rgba(130,150,175,.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(130,150,175,.22) 1px, transparent 1px);
      background-size:32px 32px; }
    .ivory-bg { background:#F6EFE4; }
    .blush-bg { background:radial-gradient(circle at 20% 15%, #FAF4EE 0%, #F3E6E2 60%, #EAD6CF 100%); }
    .serif { font-family:'Cormorant Garamond',serif; }
    .hand { font-family:'Caveat',cursive; }
  </style>`;

const stickerScript = (sheetUri) => `<script>
(function() {
  const img = new Image();
  img.onload = () => {
    document.querySelectorAll('canvas[data-item]').forEach(canvas => {
      const quadIdx = parseInt(canvas.getAttribute('data-item'), 10);
      const target = parseInt(canvas.getAttribute('data-size'), 10);
      const hw = Math.floor(img.width/2), hh = Math.floor(img.height/2);
      const qx = (quadIdx%2)*hw, qy = Math.floor(quadIdx/2)*hh, pad = 12;
      const sx = qx+pad, sy = qy+pad, sw = hw-pad*2, sh = hh-pad*2;
      const work = document.createElement('canvas'); work.width = sw; work.height = sh;
      const ctx = work.getContext('2d');
      ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
      const im = ctx.getImageData(0,0,sw,sh), d = im.data;
      const vis = new Uint8Array(sw*sh), q = [];
      const push = (x,y) => { if(x>=0&&y>=0&&x<sw&&y<sh){ const i=y*sw+x; if(!vis[i]){vis[i]=1;q.push(i);} } };
      for (let x=0;x<sw;x++){push(x,0);push(x,sh-1);} for (let y=0;y<sh;y++){push(0,y);push(sw-1,y);}
      for (let h=0; h<q.length; h++) {
        const i=q[h], p=i*4, r=d[p], g=d[p+1], b=d[p+2];
        const mn=Math.min(r,g,b), mx=Math.max(r,g,b);
        if (mn>=214 && (mx-mn)<=12) { d[p+3]=0; const x=i%sw, y=(i-x)/sw; push(x+1,y);push(x-1,y);push(x,y+1);push(x,y-1); }
      }
      for (let i=0;i<sw*sh;i++) { const p=i*4, r=d[p], g=d[p+1], b=d[p+2]; const mn=Math.min(r,g,b), mx=Math.max(r,g,b); if (mn>=196 && (mx-mn)<=9) d[p+3]=0; }
      ctx.putImageData(im,0,0);
      let minX=sw,minY=sh,maxX=-1,maxY=-1;
      for (let y=0;y<sh;y++) for (let x=0;x<sw;x++) if (d[(y*sw+x)*4+3]>0) { if(x<minX)minX=x; if(x>maxX)maxX=x; if(y<minY)minY=y; if(y>maxY)maxY=y; }
      const m = 14, bw = maxX-minX+1+m*2, bh = maxY-minY+1+m*2;
      const trim = document.createElement('canvas'); trim.width = bw; trim.height = bh;
      trim.getContext('2d').drawImage(work, minX, minY, bw-m*2, bh-m*2, m, m, bw-m*2, bh-m*2);
      canvas.width = bw; canvas.height = bh;
      const c2 = canvas.getContext('2d'); const rad = 8;
      for (let a=0;a<20;a++){ const ang=(a/20)*Math.PI*2; c2.drawImage(trim, Math.cos(ang)*rad, Math.sin(ang)*rad); }
      c2.globalCompositeOperation = 'source-in'; c2.fillStyle = '#FFFFFF'; c2.fillRect(0,0,bw,bh);
      c2.globalCompositeOperation = 'source-over'; c2.drawImage(trim,0,0);
      const sc = target / Math.max(bw,bh);
      canvas.style.width = (bw*sc)+'px'; canvas.style.height = (bh*sc)+'px';
    });
  };
  img.src = "${sheetUri}";
})();
</script>`;

// ---------- RENDERIZADORES POR TURNO ----------
function renderMorning(item, outDir) {
  const html = `<!DOCTYPE html><html><head>${HEAD(1080, 1920)}</head><body style="background:#1A1310; color:#FFF;">
    <img src="${toUri(item.image)}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center 5%; transform:scale(${item.cropZoom}); transform-origin:center 12%;" />
    <div style="position:absolute; top:0; left:0; right:0; height:240px; background:linear-gradient(to bottom, rgba(15,10,8,0.55) 0%, rgba(15,10,8,0) 100%);"></div>
    <div style="position:absolute; bottom:0; left:0; right:0; height:920px; background:linear-gradient(to top, rgba(15,10,8,0.88) 0%, rgba(15,10,8,0.62) 55%, rgba(15,10,8,0) 100%);"></div>
    <div style="position:absolute; top:135px; left:64px; right:96px; display:flex; justify-content:space-between; align-items:center; font-size:19px; letter-spacing:0.2em; color:#FAF4EE;">
      <span>${item.tagLeft}</span><span class="serif" style="font-style:italic; font-size:26px;">${item.tagCenter}</span><span>@XIMENA_CLOTHES_</span>
    </div>
    <div style="position:absolute; left:64px; right:110px; bottom:375px; text-align:center;">
      <div class="serif" style="font-style:italic; font-size:74px; line-height:0.96; color:#FAF0CA; text-shadow:0 6px 24px rgba(0,0,0,0.55); margin-bottom:18px;">“${item.highlight}”</div>
      <div style="font-size:31px; font-weight:500; line-height:1.38; color:#FFF; text-shadow:0 4px 16px rgba(0,0,0,0.55); margin-bottom:26px;">${item.body}</div>
      <div style="display:inline-block; background:#6D2834; color:#FFF; padding:14px 34px; border-radius:999px; font-size:26px; font-weight:700;">${item.pill}</div>
    </div>
    <div style="position:absolute; bottom:185px; left:145px; right:145px; display:flex; justify-content:space-between; align-items:center;">
      <div style="width:66px; height:66px; border-radius:50%; border:2px solid rgba(255,255,255,0.75); display:flex; align-items:center; justify-content:center; font-size:26px;">📷</div>
      <div style="width:104px; height:104px; border-radius:50%; background:#FFF;"></div>
      <div style="width:66px; height:66px; border-radius:50%; border:2px solid rgba(255,255,255,0.75); display:flex; align-items:center; justify-content:center; font-size:26px;">🔄</div>
    </div>
  </body></html>`;
  const png = path.join(outDir, 'morning.png');
  const mp4 = path.join(outDir, 'morning.mp4');
  renderHtmlToPng(html, 1080, 1920, png);
  buildSingleSlowMoReel(png, path.join(MUSIC_DIR, item.music), mp4, 7.5);
  return { mp4 };
}

function renderMidday(item, outDir) {
  const sheetUri = toUri(item.sheet);
  const s1 = `<!DOCTYPE html><html><head>${HEAD(1080, 1350)}</head><body class="blush-bg">
    <div style="padding:72px 64px 0; text-align:center;">
      <div style="font-size:20px; letter-spacing:0.24em; color:#8A5A62; margin-bottom:10px;">RESEÑA HONESTA · BEAUTY</div>
      <h1 class="serif" style="font-size:74px; font-weight:700; line-height:1.03; color:#4A1C24;">${item.title}</h1>
      <div class="hand" style="font-size:40px; color:#7A533D; margin-top:10px;">${item.subtitle}</div>
    </div>
    <canvas data-item="0" data-size="340" style="position:absolute; top:385px; left:135px; filter:drop-shadow(0 12px 22px rgba(74,28,36,0.16)); transform:rotate(-7deg);"></canvas>
    <canvas data-item="1" data-size="340" style="position:absolute; top:380px; right:135px; filter:drop-shadow(0 12px 22px rgba(74,28,36,0.16)); transform:rotate(6deg);"></canvas>
    <canvas data-item="2" data-size="330" style="position:absolute; bottom:160px; left:145px; filter:drop-shadow(0 12px 22px rgba(74,28,36,0.16)); transform:rotate(5deg);"></canvas>
    <canvas data-item="3" data-size="340" style="position:absolute; bottom:160px; right:135px; filter:drop-shadow(0 12px 22px rgba(74,28,36,0.16)); transform:rotate(-5deg);"></canvas>
    <div style="position:absolute; bottom:48px; left:0; right:0; text-align:center; font-size:22px; letter-spacing:0.18em; color:#4A1C24;">DESLIZA PARA VER LA RESEÑA →</div>
  ${stickerScript(sheetUri)}</body></html>`;

  const revSlides = item.slides.map((sl, idx) => `<!DOCTYPE html><html><head>${HEAD(1080, 1350)}</head><body class="ivory-bg">
    <div style="padding:72px 72px 0;">
      <div style="font-size:20px; letter-spacing:0.24em; color:#8A5A62; margin-bottom:44px;">RESEÑA REAL · PARTE ${idx + 1}</div>
      <div style="display:flex; align-items:center; gap:44px; margin-bottom:64px; padding-bottom:54px; border-bottom:1px solid rgba(74,28,36,0.14);">
        <div style="min-width:290px; text-align:center;"><canvas data-item="${sl.idxA}" data-size="290" style="display:block; margin:0 auto; filter:drop-shadow(0 10px 18px rgba(74,28,36,0.15)); transform:rotate(-4deg);"></canvas></div>
        <div><div class="serif" style="font-size:50px; font-weight:700; color:#4A1C24;">${sl.brandA}</div><div class="hand" style="font-size:34px; color:#8A5A62; margin-bottom:12px;">${sl.subA}</div><p style="font-size:25px; line-height:1.45; color:#3D2429;">${sl.bodyA}</p></div>
      </div>
      <div style="display:flex; align-items:center; gap:44px;">
        <div><div class="serif" style="font-size:50px; font-weight:700; color:#4A1C24;">${sl.brandB}</div><div class="hand" style="font-size:34px; color:#8A5A62; margin-bottom:12px;">${sl.subB}</div><p style="font-size:25px; line-height:1.45; color:#3D2429;">${sl.bodyB}</p></div>
        <div style="min-width:290px; text-align:center;"><canvas data-item="${sl.idxB}" data-size="290" style="display:block; margin:0 auto; filter:drop-shadow(0 10px 18px rgba(74,28,36,0.15)); transform:rotate(4deg);"></canvas></div>
      </div>
    </div>
    <div style="position:absolute; bottom:48px; left:0; right:0; text-align:center; font-size:22px; letter-spacing:0.18em; color:#6B3B44;">@XIMENA_CLOTHES_</div>
  ${stickerScript(sheetUri)}</body></html>`);

  const s3 = `<!DOCTYPE html><html><head>${HEAD(1080, 1350)}</head><body class="blush-bg">
    <div style="padding:74px 72px 0;">
      <div style="font-size:22px; letter-spacing:0.24em; color:#8A5A62; margin-bottom:10px;">VEREDICTO &amp; TIPS</div>
      <div class="serif" style="font-size:74px; font-weight:700; color:#4A1C24; line-height:1.04; margin-bottom:44px;">¿Qué conviene más?</div>
      <p style="font-size:31px; line-height:1.45; color:#3D2429; margin-bottom:48px;">${item.verdict}</p>
    </div>
    <div style="position:absolute;bottom:115px;left:72px;background:#FFF;border:4px solid #FFF;border-radius:24px;padding:16px 26px;box-shadow:0 12px 26px rgba(74,28,36,.16);transform:rotate(-4deg);text-align:center;">
      <div style="font-size:38px;line-height:1;">✨💧</div>
      <div class="hand" style="font-size:36px;color:#4A1C24;">Rutina real</div>
    </div>
    <div style="position:absolute;bottom:115px;right:72px;background:#FFF;border:4px solid #FFF;border-radius:24px;padding:16px 26px;box-shadow:0 12px 26px rgba(74,28,36,.16);transform:rotate(4deg);text-align:center;">
      <div style="font-size:38px;line-height:1;">💄💕</div>
      <div class="hand" style="font-size:36px;color:#4A1C24;">Probado</div>
    </div>
    <div style="position:absolute; bottom:38px; left:0; right:0; text-align:center; font-size:22px; letter-spacing:0.18em; color:#6B3B44;">@XIMENA_CLOTHES_</div>
  </body></html>`;

  const s4 = `<!DOCTYPE html><html><head>${HEAD(1080, 1350)}</head><body class="blush-bg">
    <div style="padding:110px 84px; text-align:center;">
      <div style="font-size:20px; letter-spacing:0.24em; color:#8A5A62; margin-bottom:16px;">RESUMEN FINAL</div>
      <div class="serif" style="font-size:66px; font-weight:700; color:#4A1C24; line-height:1.08; margin-bottom:46px;">${item.title}</div>
      <p style="font-size:30px; line-height:1.5; color:#3D2429; margin-bottom:58px;">${item.subtitle}</p>
      <div style="display:inline-block; background:#4A1C24; color:#FAF4EE; padding:26px 46px; border-radius:999px; font-size:28px; font-weight:700; box-shadow:0 12px 28px rgba(74,28,36,.2);">${item.cta}</div>
    </div>
    <div style="position:absolute; bottom:48px; left:0; right:0; text-align:center; font-size:22px; letter-spacing:0.18em; color:#6B3B44;">GUARDA ESTA RESEÑA · @XIMENA_CLOTHES_</div>
  </body></html>`;

  const pngs = [s1, ...revSlides, s3, s4].map((h, i) => {
    const p = path.join(outDir, `midday_slide_${i + 1}.png`);
    renderHtmlToPng(h, 1080, 1350, p);
    return p;
  });
  const mp4 = path.join(outDir, 'midday_tiktok.mp4');
  buildMultiStageReel(pngs, path.join(MUSIC_DIR, item.music), mp4, [3.0, 3.2, 3.2, 3.0, 3.0], true);
  return { pngs, mp4 };
}

function renderNight(item, outDir) {
  const avUri = toUri(item.avatar), sheetUri = toUri(item.sheet);
  const sizes = [310, 290, 290, 260];
  const stk = (idx, label, pos, rot) => {
    const side = pos.includes('right') ? 'padding-left:70px' : 'padding-right:70px';
    return `<div style="position:absolute; ${pos}; width:340px; text-align:center; z-index:6;">
      <canvas data-item="${idx}" data-size="${sizes[idx]}" style="display:block; margin:0 auto; filter:drop-shadow(0 10px 16px rgba(30,26,23,.2)); transform:rotate(${rot}deg);"></canvas>
      <div class="hand" style="font-size:44px; margin-top:10px; color:#1E1A17; ${side};">${label}</div>
    </div>`;
  };
  const s0 = `<!DOCTYPE html><html><head>${HEAD(1080, 1920)}</head><body>
    <img src="${avUri}" style="position:absolute; inset:0; width:100%; height:100%; object-fit:cover; object-position:center top; transform:scale(1.07);" />
    <div style="position:absolute; left:0; right:0; bottom:0; height:900px; background:linear-gradient(to top, rgba(16,10,12,.82) 0%, rgba(16,10,12,.5) 48%, rgba(16,10,12,0) 100%);"></div>
    <div style="position:absolute; left:64px; right:110px; bottom:380px; text-align:center; color:#FAF4EE;">
      <div style="font-size:22px; letter-spacing:.22em; margin-bottom:12px;">@XIMENA_CLOTHES_</div>
      <div class="serif" style="font-size:74px; font-weight:700; line-height:1.04;">${item.title}</div>
      <div class="hand" style="font-size:48px; color:#FAF0CA; margin-top:10px;">${item.sub}</div>
    </div>
  </body></html>`;
  const mkBreak = step => `<!DOCTYPE html><html><head>${HEAD(1080, 1920)}</head><body class="notebook-grid">
    <div style="position:absolute; top:250px; left:64px; right:110px; text-align:center;"><div class="serif" style="font-size:54px; font-weight:700; color:#4A1C24;">${item.title}</div></div>
    <div style="position:absolute; top:590px; left:300px; width:470px; height:790px; background:#FFF; padding:14px; box-shadow:0 18px 40px rgba(30,26,23,.18); transform:rotate(-1deg);">
      <img src="${avUri}" style="width:100%; height:100%; object-fit:cover; object-position:center 12%; transform:scale(1.07);" />
    </div>
    ${step >= 1 ? stk(0, item.labels[0], 'left:-10px; top:420px', -7) + stk(1, item.labels[1], 'right:95px; top:430px', 6) : ''}
    ${step >= 2 ? stk(2, item.labels[2], 'left:-10px; top:1080px', 5) : ''}
    ${step >= 3 ? stk(3, item.labels[3], 'right:95px; top:1085px', -5) + `<div style="position:absolute; bottom:340px; left:0; right:90px; text-align:center; font-size:24px; letter-spacing:.16em; color:#4A1C24;">GUARDA ESTA INSPO · @XIMENA_CLOTHES_</div>` : ''}
  ${stickerScript(sheetUri)}</body></html>`;

  const pngs = [s0, mkBreak(1), mkBreak(2), mkBreak(3)].map((h, i) => {
    const p = path.join(outDir, `night_s${i}.png`);
    renderHtmlToPng(h, 1080, 1920, p);
    return p;
  });
  const mp4 = path.join(outDir, 'night.mp4');
  buildMultiStageReel(pngs, path.join(MUSIC_DIR, item.music), mp4);
  return { mp4 };
}

// ---------- BUFFER MCP CLIENT ----------
async function callBufferMcp(toolName, args) {
  if (!BUFFER_TOKEN) throw new Error('Falta XIMENA_BUFFER_TOKEN en variables de entorno.');
  const res = await fetch(CONFIG.buffer.mcpUrl, {
    method: 'POST',
    headers: { 'Authorization': `Bearer ${BUFFER_TOKEN}`, 'Content-Type': 'application/json', 'Accept': 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: Date.now() + Math.floor(Math.random() * 1000), method: 'tools/call', params: { name: toolName, arguments: args } })
  });
  const text = await res.text();
  let json;
  if (text.trim().startsWith('event:') || text.includes('\ndata:')) {
    const dataLine = text.split('\n').find(l => l.startsWith('data:'));
    json = JSON.parse(dataLine.slice(5).trim());
  } else json = JSON.parse(text);
  if (json.error) throw new Error(JSON.stringify(json.error));
  const contentText = json.result?.content?.[0]?.text;
  try { return JSON.parse(contentText); } catch { return contentText || json; }
}

async function uploadBufferFile(filePath) {
  const buf = fs.readFileSync(filePath);
  const init = await callBufferMcp('upload_asset', {
    organizationId: CONFIG.buffer.organizationId,
    file: { name: path.basename(filePath), size: buf.length }
  });
  const put = await fetch(init.upload.url, { method: 'PUT', body: buf });
  if (!put.ok) throw new Error(`PUT falló (${put.status})`);
  return init.id;
}

async function scheduleInBuffer(channelName, dueAt, text, assets, isVideo, title) {
  const metadata = {};
  if (channelName === 'instagram') metadata.instagram = isVideo ? { type: 'reel', shouldShareToFeed: true } : { type: 'post', shouldShareToFeed: true };
  if (channelName === 'facebook') metadata.facebook = isVideo ? { type: 'reel' } : { type: 'post' };
  if (channelName === 'tiktok') metadata.tiktok = { isAiGenerated: false, title: title || 'Ximena Clothes ✨' };
  return callBufferMcp('create_post', {
    channelId: CONFIG.buffer.channels[channelName],
    schedulingType: 'automatic',
    mode: 'customScheduled',
    dueAt,
    text,
    assets,
    metadata
  });
}

function renderYuyaWednesday(weekIdx, outDir) {
  const w = weekIdx % 4;
  const p01 = toUri('yuya_repara_restaura/01_uso_toalla_ducha.jpg');
  const p02 = toUri('yuya_repara_restaura/02_portada_sosteniendo_mascarilla.jpg');
  const p03 = toUri('yuya_repara_restaura/03_resultado_espejo_kit.jpg');
  const p04 = toUri('yuya_repara_restaura/04_packshot_blanco.jpg');
  const pS3 = toUri('yuya_repara_restaura/variaciones/escena_semana3_ingredientes.jpg');
  const pS4 = toUri('yuya_repara_restaura/variaciones/escena_semana4_mirror_veredicto.jpg');
  const ctaText = 'Consíguelo directo en tu casa en el link de la bio 🔗✨';

  if (w === 0) {
    // Semana 1: Reel 9:16 — Reseña completa del trío
    const title = 'Yuya Repara y Restaura — Reseña completa del trío';
    const caption = 'Reseña real del trío Repara y Restaura de Yuya (Shampoo + Acondicionador + Mascarilla) 🌸✨ Ideal si tienes cabello seco o puntas abiertas.\n\n' + ctaText + '\n\n#Yuya #ReparaYRestaura #CuidadoCapilar #CabelloSano #XimenaClothes';
    const stages = [
      `${HEAD(1080, 1920)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
        <img src="${p02}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(26,20,24,0.62) 0%,rgba(26,20,24,0.08) 42%,rgba(26,20,24,0.55) 100%);"></div>
        <div style="position:absolute;top:110px;left:64px;right:64px;color:#fff;">
          <div style="font-size:24px;letter-spacing:0.22em;text-transform:uppercase;color:#F2D2DC;font-weight:700;margin-bottom:14px;">RESEÑA COMPLETA ✨</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:82px;line-height:1.02;font-weight:700;text-shadow:0 4px 18px rgba(0,0,0,0.45);">¿Vale la pena el trío de Yuya?</div>
          <div style="margin-top:20px;display:inline-block;background:rgba(255,255,255,0.92);color:#2F1E28;padding:12px 24px;border-radius:999px;font-size:25px;font-weight:700;">Shampoo + Acondicionador + Mascarilla</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1920)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
        <img src="${p01}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,0) 48%,rgba(26,20,24,0.82) 100%);"></div>
        <div style="position:absolute;bottom:140px;left:56px;right:56px;background:rgba(253,249,245,0.94);border-radius:30px;padding:34px 36px;box-shadow:0 16px 40px rgba(0,0,0,0.28);">
          <div style="font-size:22px;letter-spacing:0.18em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:10px;">CABELLO SECO Y PUNTAS ABIERTAS</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:54px;line-height:1.08;font-weight:700;color:#2F1E28;">Hidrata sin dejar sensación pesada</div>
          <div style="font-size:27px;line-height:1.38;color:#4E3A45;margin-top:12px;">Textura ligera con aceite de argán, fresa y frambuesa que suaviza desde la primera lavada.</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1920)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
        <img src="${p03}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(26,20,24,0.72) 0%,rgba(26,20,24,0.08) 46%,rgba(26,20,24,0.35) 100%);"></div>
        <div style="position:absolute;top:110px;left:56px;right:56px;background:rgba(253,249,245,0.94);border-radius:28px;padding:30px 34px;box-shadow:0 14px 32px rgba(0,0,0,0.22);">
          <div style="font-size:22px;letter-spacing:0.18em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:8px;">¿POR QUÉ COMPRAR EL KIT JUNTO?</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:52px;line-height:1.08;font-weight:700;color:#2F1E28;">Los 3 pasos se complementan</div>
          <div style="font-size:26px;line-height:1.35;color:#4E3A45;margin-top:10px;">Limpia suave, repara medios a puntas y sella el brillo sin frizz.</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1920)}<div style="width:100%;height:100%;background:#FDF9F5;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:80px 64px;text-align:center;">
        <div style="font-size:24px;letter-spacing:0.2em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:16px;">350 ML · TRÍO COMPLETO</div>
        <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.04;font-weight:700;color:#2F1E28;margin-bottom:36px;">Yuya Repara y Restaura</div>
        <img src="${p04}" style="width:760px;height:760px;object-fit:contain;margin-bottom:44px;" />
        <div style="background:#2F1E28;color:#FDF9F5;padding:22px 42px;border-radius:999px;font-size:28px;font-weight:700;box-shadow:0 12px 28px rgba(47,30,40,0.22);">${ctaText}</div>
      </div></body></html>`
    ];
    const pngs = [];
    for (let i = 0; i < stages.length; i++) {
      const p = path.join(outDir, `yuya_w1_stage_${i + 1}.png`);
      renderHtmlToPng(stages[i], 1080, 1920, p);
      pngs.push(p);
    }
    const mp4 = path.join(outDir, 'yuya_w1_reel.mp4');
    buildMultiStageReel(pngs, path.join(__dirname, 'musica', 'track_03_percha_rosa.mp3'), mp4, [2.6, 2.8, 2.8, 2.8], false);
    return { isReel: true, pngs, mp4, caption, title };
  }

  if (w === 1) {
    // Semana 2: Carrusel 4:5 — Rutina paso a paso
    const title = 'Yuya Repara y Restaura — Rutina paso a paso';
    const caption = 'El orden sí importa ✨ Así es la rutina paso a paso con el trío Repara y Restaura de Yuya para hidratar y sellar suavidad.\n\n' + ctaText + '\n\n#RutinaCapilar #Yuya #ReparaYRestaura #HairCare #XimenaClothes';
    const gridBg = 'background-color:#FDF9F5;background-image:linear-gradient(to right,rgba(155,109,131,0.08) 1px,transparent 1px),linear-gradient(to bottom,rgba(155,109,131,0.08) 1px,transparent 1px);background-size:36px 36px;';
    const slides = [
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
        <img src="${p02}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(26,20,24,0.72) 0%,rgba(26,20,24,0.12) 44%,rgba(26,20,24,0.22) 100%);"></div>
        <div style="position:absolute;top:56px;left:56px;max-width:620px;color:#fff;">
          <div style="font-size:21px;letter-spacing:0.22em;text-transform:uppercase;color:#F2D2DC;font-weight:700;margin-bottom:10px;">RUTINA PASO A PASO</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.02;font-weight:700;text-shadow:0 4px 16px rgba(0,0,0,0.4);">El orden ideal para sacarle jugo</div>
          <div style="margin-top:20px;display:inline-block;background:rgba(255,255,255,0.92);color:#2F1E28;padding:10px 24px;border-radius:999px;font-size:20px;font-weight:700;letter-spacing:0.12em;">DESLIZA PARA VER LOS PASOS →</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;position:relative;${gridBg}padding:56px;display:flex;flex-direction:column;align-items:center;">
        <div style="font-family:'Cormorant Garamond',serif;font-size:66px;font-weight:700;color:#2F1E28;text-align:center;margin-bottom:16px;">Los 3 pasos del trío ✨</div>
        <img src="${p04}" style="width:680px;height:680px;object-fit:contain;margin-top:40px;" />
        <div style="position:absolute;top:210px;left:52px;background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:16px 24px;box-shadow:0 10px 24px rgba(47,30,40,0.12);transform:rotate(-2deg);">
          <div style="font-size:26px;font-weight:700;color:#2F1E28;">🧴 01. Shampoo</div>
          <div style="font-size:21px;color:#6E5562;">En raíz, masaje suave</div>
        </div>
        <div style="position:absolute;top:230px;right:52px;background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:16px 24px;box-shadow:0 10px 24px rgba(47,30,40,0.12);transform:rotate(2deg);">
          <div style="font-size:26px;font-weight:700;color:#2F1E28;">✨ 03. Acondicionador</div>
          <div style="font-size:21px;color:#6E5562;">Sella suavidad y brillo</div>
        </div>
        <div style="position:absolute;bottom:84px;left:50%;transform:translateX(-50%) rotate(-1deg);background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:18px 28px;box-shadow:0 10px 24px rgba(47,30,40,0.12);white-space:nowrap;">
          <div style="font-size:27px;font-weight:700;color:#2F1E28;">🌸 02. Mascarilla Capilar</div>
          <div style="font-size:22px;color:#6E5562;">De medios a puntas (5–10 min)</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;background:#FDF9F5;padding:72px 68px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:22px;letter-spacing:0.2em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:14px;">TIPS DE APLICACIÓN</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.04;font-weight:700;color:#2F1E28;margin-bottom:44px;">¿Por qué en este orden?</div>
          <div style="margin-bottom:34px;padding-bottom:30px;border-bottom:2px solid #EADCE3;">
            <div style="font-family:'Cormorant Garamond',serif;font-size:44px;font-weight:700;color:#2F1E28;margin-bottom:8px;">1. Limpia sin resecar</div>
            <div style="font-size:31px;line-height:1.38;color:#4E3A45;">El shampoo prepara el cuero cabelludo y retira residuos para que la mascarilla penetre mejor.</div>
          </div>
          <div>
            <div style="font-family:'Cormorant Garamond',serif;font-size:44px;font-weight:700;color:#2F1E28;margin-bottom:8px;">2. Mascarilla antes de sellar</div>
            <div style="font-size:31px;line-height:1.38;color:#4E3A45;">Nutre puntas dañadas y luego el acondicionador cierra la cutícula para retener la hidratación.</div>
          </div>
        </div>
        <div style="display:flex;gap:20px;">
          <div style="flex:1;background:#fff;border:3px solid #E5D4DC;border-radius:22px;padding:18px 22px;font-size:25px;font-weight:700;color:#2F1E28;text-align:center;box-shadow:0 8px 20px rgba(47,30,40,0.08);">💧 Mascarilla 5–10 min</div>
          <div style="flex:1;background:#fff;border:3px solid #E5D4DC;border-radius:22px;padding:18px 22px;font-size:25px;font-weight:700;color:#2F1E28;text-align:center;box-shadow:0 8px 20px rgba(47,30,40,0.08);">✨ Enjuaga con agua tibia</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;background:#FDF9F5;padding:48px 56px 56px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;">
        <div style="width:100%;height:1040px;border-radius:42px;overflow:hidden;box-shadow:0 16px 38px rgba(47,30,40,0.14);">
          <img src="${p03}" style="width:100%;height:100%;object-fit:cover;object-position:center 20%;" />
        </div>
        <div style="background:#2F1E28;color:#FDF9F5;padding:22px 42px;border-radius:999px;font-size:26px;font-weight:700;text-align:center;box-shadow:0 12px 26px rgba(47,30,40,0.2);">${ctaText}</div>
      </div></body></html>`
    ];
    const pngs = [];
    for (let i = 0; i < slides.length; i++) {
      const p = path.join(outDir, `yuya_w2_slide_${i + 1}.png`);
      renderHtmlToPng(slides[i], 1080, 1350, p);
      pngs.push(p);
    }
    const mp4 = path.join(outDir, 'yuya_w2_tiktok.mp4');
    buildMultiStageReel(pngs, path.join(__dirname, 'musica', 'track_01_probador_dorado.mp3'), mp4, [2.8, 3.0, 3.0, 3.2], true);
    return { isReel: false, pngs, mp4, caption, title };
  }

  if (w === 2) {
    // Semana 3: Carrusel 4:5 — Ingredientes y aroma
    const title = 'Yuya Repara y Restaura — Ingredientes y aroma';
    const caption = '¿A qué huele y qué trae el trío Repara y Restaura de Yuya? 🍓🫐✨ Aceite de argán, frambuesa y fresa para hidratación sin peso.\n\n' + ctaText + '\n\n#IngredientesNaturales #Yuya #AceiteDeArgan #CabelloBrillante #XimenaClothes';
    const gridBg = 'background-color:#FDF9F5;background-image:linear-gradient(to right,rgba(155,109,131,0.08) 1px,transparent 1px),linear-gradient(to bottom,rgba(155,109,131,0.08) 1px,transparent 1px);background-size:36px 36px;';
    const slides = [
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
        <img src="${pS3}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        <div style="position:absolute;inset:0;background:linear-gradient(210deg,rgba(26,20,24,0.72) 0%,rgba(26,20,24,0.12) 48%,rgba(26,20,24,0.18) 100%);"></div>
        <div style="position:absolute;top:54px;right:54px;max-width:540px;text-align:right;color:#fff;">
          <div style="font-size:21px;letter-spacing:0.22em;text-transform:uppercase;color:#F2D2DC;font-weight:700;margin-bottom:10px;">INGREDIENTES & AROMA</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:70px;line-height:1.02;font-weight:700;text-shadow:0 4px 16px rgba(0,0,0,0.4);">El combo botánico detrás del brillo</div>
          <div style="margin-top:20px;display:inline-block;background:rgba(255,255,255,0.92);color:#2F1E28;padding:10px 24px;border-radius:999px;font-size:20px;font-weight:700;letter-spacing:0.12em;">DESLIZA PARA VER LOS ACTIVOS →</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;position:relative;${gridBg}padding:56px;display:flex;flex-direction:column;align-items:center;">
        <div style="font-family:'Cormorant Garamond',serif;font-size:66px;font-weight:700;color:#2F1E28;text-align:center;margin-bottom:16px;">3 extractos clave 🍓🌿</div>
        <img src="${p04}" style="width:660px;height:660px;object-fit:contain;margin-top:50px;" />
        <div style="position:absolute;top:210px;left:50px;background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:16px 24px;box-shadow:0 10px 24px rgba(47,30,40,0.12);transform:rotate(-2deg);">
          <div style="font-size:26px;font-weight:700;color:#2F1E28;">🍓 Fresa</div>
          <div style="font-size:21px;color:#6E5562;">Suavidad y aroma fresco</div>
        </div>
        <div style="position:absolute;top:220px;right:50px;background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:16px 24px;box-shadow:0 10px 24px rgba(47,30,40,0.12);transform:rotate(2deg);">
          <div style="font-size:26px;font-weight:700;color:#2F1E28;">🫐 Frambuesa</div>
          <div style="font-size:21px;color:#6E5562;">Vitalidad y brillo natural</div>
        </div>
        <div style="position:absolute;bottom:84px;left:50%;transform:translateX(-50%) rotate(-1deg);background:#fff;border:3px solid #E5D4DC;border-radius:24px;padding:18px 28px;box-shadow:0 10px 24px rgba(47,30,40,0.12);white-space:nowrap;">
          <div style="font-size:27px;font-weight:700;color:#2F1E28;">🌰 Aceite de Argán</div>
          <div style="font-size:22px;color:#6E5562;">Nutre desde la raíz y repara puntas</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;background:#FDF9F5;padding:72px 68px;display:flex;flex-direction:column;justify-content:space-between;">
        <div>
          <div style="font-size:22px;letter-spacing:0.2em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:14px;">EXPERIENCIA REAL</div>
          <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.04;font-weight:700;color:#2F1E28;margin-bottom:44px;">¿Cómo se siente y a qué huele?</div>
          <div style="margin-bottom:34px;padding-bottom:30px;border-bottom:2px solid #EADCE3;">
            <div style="font-family:'Cormorant Garamond',serif;font-size:44px;font-weight:700;color:#2F1E28;margin-bottom:8px;">Aroma frutal limpio (nada empalagoso)</div>
            <div style="font-size:31px;line-height:1.38;color:#4E3A45;">Se siente fresco a fresa y frambuesa desde la regadera y deja un olor rico y suave todo el día.</div>
          </div>
          <div>
            <div style="font-family:'Cormorant Garamond',serif;font-size:44px;font-weight:700;color:#2F1E28;margin-bottom:8px;">Hidratación ligera, cero efecto graso</div>
            <div style="font-size:31px;line-height:1.38;color:#4E3A45;">Suaviza puntas secas y controla el frizz manteniendo el movimiento natural del cabello.</div>
          </div>
        </div>
        <div style="display:flex;gap:20px;">
          <div style="flex:1;background:#fff;border:3px solid #E5D4DC;border-radius:22px;padding:18px 22px;font-size:25px;font-weight:700;color:#2F1E28;text-align:center;box-shadow:0 8px 20px rgba(47,30,40,0.08);">🌸 Aroma frutal limpio</div>
          <div style="flex:1;background:#fff;border:3px solid #E5D4DC;border-radius:22px;padding:18px 22px;font-size:25px;font-weight:700;color:#2F1E28;text-align:center;box-shadow:0 8px 20px rgba(47,30,40,0.08);">🪶 Cero sensación pesada</div>
        </div>
      </div></body></html>`,
      `${HEAD(1080, 1350)}<div style="width:100%;height:100%;background:#FDF9F5;padding:48px 56px 56px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;">
        <div style="width:100%;height:1040px;border-radius:42px;overflow:hidden;box-shadow:0 16px 38px rgba(47,30,40,0.14);">
          <img src="${pS3}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
        </div>
        <div style="background:#2F1E28;color:#FDF9F5;padding:22px 42px;border-radius:999px;font-size:26px;font-weight:700;text-align:center;box-shadow:0 12px 26px rgba(47,30,40,0.2);">${ctaText}</div>
      </div></body></html>`
    ];
    const pngs = [];
    for (let i = 0; i < slides.length; i++) {
      const p = path.join(outDir, `yuya_w3_slide_${i + 1}.png`);
      renderHtmlToPng(slides[i], 1080, 1350, p);
      pngs.push(p);
    }
    const mp4 = path.join(outDir, 'yuya_w3_tiktok.mp4');
    buildMultiStageReel(pngs, path.join(__dirname, 'musica', 'track_10_hilo_de_seda.mp3'), mp4, [2.8, 3.0, 3.0, 3.2], true);
    return { isReel: false, pngs, mp4, caption, title };
  }

  // Semana 4: Reel 9:16 — Veredicto y dudas frecuentes
  const title = 'Yuya Repara y Restaura — Veredicto y dudas frecuentes';
  const caption = 'Veredicto final y dudas frecuentes sobre el trío Repara y Restaura de Yuya ✨ ¿Rinde? ¿Deja el pelo pesado? Aquí te lo cuento todo.\n\n' + ctaText + '\n\n#VeredictoReal #Yuya #ReparaYRestaura #ReseñaHonesta #XimenaClothes';
  const stages = [
    `${HEAD(1080, 1920)}<div style="width:100%;height:100%;position:relative;overflow:hidden;background:#1A1418;">
      <img src="${pS4}" style="width:100%;height:100%;object-fit:cover;object-position:center;" />
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,rgba(26,20,24,0.68) 0%,rgba(26,20,24,0.08) 44%,rgba(26,20,24,0.45) 100%);"></div>
      <div style="position:absolute;top:110px;left:64px;right:64px;color:#fff;">
        <div style="font-size:24px;letter-spacing:0.22em;text-transform:uppercase;color:#F2D2DC;font-weight:700;margin-bottom:14px;">VEREDICTO FINAL ✨</div>
        <div style="font-family:'Cormorant Garamond',serif;font-size:80px;line-height:1.02;font-weight:700;text-shadow:0 4px 18px rgba(0,0,0,0.45);">Lo bueno y dudas frecuentes</div>
        <div style="margin-top:20px;display:inline-block;background:rgba(255,255,255,0.92);color:#2F1E28;padding:12px 24px;border-radius:999px;font-size:25px;font-weight:700;">Trío Yuya · 350 mL c/u</div>
      </div>
    </div></body></html>`,
    `${HEAD(1080, 1920)}<div style="width:100%;height:100%;background:#FDF9F5;padding:110px 64px;display:flex;flex-direction:column;justify-content:center;gap:34px;">
      <div style="font-size:23px;letter-spacing:0.2em;text-transform:uppercase;color:#9B6D83;font-weight:700;">RESPUESTAS REALES</div>
      <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.04;font-weight:700;color:#2F1E28;margin-bottom:10px;">Dudas frecuentes</div>
      <div style="background:#fff;border:3px solid #E5D4DC;border-radius:28px;padding:34px 36px;box-shadow:0 12px 28px rgba(47,30,40,0.08);">
        <div style="font-family:'Cormorant Garamond',serif;font-size:42px;font-weight:700;color:#2F1E28;margin-bottom:8px;">1. ¿Rinde bastante?</div>
        <div style="font-size:28px;line-height:1.38;color:#4E3A45;">Sí, son botellas de 350 mL y el dispensador del acondicionador ayuda a usar la dosis exacta.</div>
      </div>
      <div style="background:#fff;border:3px solid #E5D4DC;border-radius:28px;padding:34px 36px;box-shadow:0 12px 28px rgba(47,30,40,0.08);">
        <div style="font-family:'Cormorant Garamond',serif;font-size:42px;font-weight:700;color:#2F1E28;margin-bottom:8px;">2. ¿Deja el cabello pesado?</div>
        <div style="font-size:28px;line-height:1.38;color:#4E3A45;">No, hidrata las puntas y controla el frizz manteniendo el movimiento natural.</div>
      </div>
      <div style="background:#fff;border:3px solid #E5D4DC;border-radius:28px;padding:34px 36px;box-shadow:0 12px 28px rgba(47,30,40,0.08);">
        <div style="font-family:'Cormorant Garamond',serif;font-size:42px;font-weight:700;color:#2F1E28;margin-bottom:8px;">3. ¿Relación calidad-precio?</div>
        <div style="font-size:28px;line-height:1.38;color:#4E3A45;">Excelente al comprar los 3 juntos para rutina completa en casa.</div>
      </div>
    </div></body></html>`,
    `${HEAD(1080, 1920)}<div style="width:100%;height:100%;background:#FDF9F5;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:80px 64px;text-align:center;">
      <div style="font-size:24px;letter-spacing:0.2em;text-transform:uppercase;color:#9B6D83;font-weight:700;margin-bottom:16px;">VEREDICTO: SÍ VALE LA PENA ✨</div>
      <div style="font-family:'Cormorant Garamond',serif;font-size:74px;line-height:1.04;font-weight:700;color:#2F1E28;margin-bottom:36px;">Yuya Repara y Restaura</div>
      <img src="${p04}" style="width:760px;height:760px;object-fit:contain;margin-bottom:44px;" />
      <div style="background:#2F1E28;color:#FDF9F5;padding:22px 42px;border-radius:999px;font-size:28px;font-weight:700;box-shadow:0 12px 28px rgba(47,30,40,0.22);">${ctaText}</div>
    </div></body></html>`
  ];
  const pngs = [];
  for (let i = 0; i < stages.length; i++) {
    const p = path.join(outDir, `yuya_w4_stage_${i + 1}.png`);
    renderHtmlToPng(stages[i], 1080, 1920, p);
    pngs.push(p);
  }
  const mp4 = path.join(outDir, 'yuya_w4_reel.mp4');
  buildMultiStageReel(pngs, path.join(__dirname, 'musica', 'track_08_maniqui_chic.mp3'), mp4, [2.8, 3.4, 3.0], false);
  return { isReel: true, pngs, mp4, caption, title };
}

async function main() {
  const args = process.argv.slice(2);
  const dryRun = args.includes('--dry-run');
  const dateArg = (args.find(a => a.startsWith('--date=')) || '').split('=')[1];
  const slotArg = (args.find(a => a.startsWith('--slot=')) || '').split('=')[1];

  const targetDate = dateArg || getMexicoDateStr();
  const idx = dayIndexFromDate(targetDate);
  const cal = JSON.parse(fs.readFileSync(CAL_PATH, 'utf8'));
  cal.publishedLog[targetDate] = cal.publishedLog[targetDate] || {};

  const slots = slotArg ? [slotArg] : ['morning', 'midday', 'night'];
  const nowMs = Date.now();

  for (const slot of slots) {
    if (cal.publishedLog[targetDate][slot]?.status === 'scheduled') {
      console.log(`⏭️ [${targetDate} ${slot}] ya programado.`);
      continue;
    }
    const slotCfg = CONFIG.slots[slot];
    const dueAt = `${targetDate}T${slotCfg.time}${CONFIG.timezoneOffset}`;
    if (!dryRun && new Date(dueAt).getTime() <= nowMs + 60000) {
      console.log(`⏭️ [${targetDate} ${slot}] hora ${dueAt} ya pasó; se omite.`);
      continue;
    }

    const slotDir = path.join(BUILD_DIR, slot);
    fs.mkdirSync(slotDir, { recursive: true });
    console.log(`\n🎨 Generando [${targetDate} ${slot}] -> ${dueAt}`);

    if (slot === 'morning') {
      const item = cal.morningRotation[idx % cal.morningRotation.length];
      const { mp4 } = renderMorning(item, slotDir);
      if (dryRun) { console.log(`[DRY-RUN] Reel mañana listo: ${mp4}`); continue; }
      const vidId = await uploadBufferFile(mp4);
      for (const ch of slotCfg.channels) await scheduleInBuffer(ch, dueAt, item.caption, [{ video: { id: vidId } }], true, item.highlight);
      cal.publishedLog[targetDate][slot] = { status: 'scheduled', dueAt };
    } else if (slot === 'midday') {
      const isWednesday = new Date(targetDate + 'T12:00:00Z').getUTCDay() === 3;
      if (isWednesday) {
        const weekIdx = Math.floor(idx / 7) % 4;
        const yuya = renderYuyaWednesday(weekIdx, slotDir);
        if (dryRun) {
          console.log(`[DRY-RUN] Miércoles Yuya (Semana ${weekIdx + 1}, ${yuya.isReel ? 'Reel' : 'Carrusel'}) listo (${yuya.pngs.length} PNGs + MP4)`);
          continue;
        }
        if (yuya.isReel) {
          const vidId = await uploadBufferFile(yuya.mp4);
          for (const ch of ['instagram', 'facebook', 'tiktok']) await scheduleInBuffer(ch, dueAt, yuya.caption, [{ video: { id: vidId } }], true, yuya.title);
        } else {
          const imgAssets = [];
          for (const p of yuya.pngs) imgAssets.push({ image: { id: await uploadBufferFile(p) } });
          for (const ch of ['instagram', 'facebook']) await scheduleInBuffer(ch, dueAt, yuya.caption, imgAssets, false, yuya.title);
          const vidId = await uploadBufferFile(yuya.mp4);
          await scheduleInBuffer('tiktok', dueAt, yuya.caption, [{ video: { id: vidId } }], true, yuya.title);
        }
        cal.publishedLog[targetDate][slot] = { status: 'scheduled', dueAt, campaign: `yuya_week_${weekIdx + 1}` };
      } else {
        const item = cal.middayRotation[idx % cal.middayRotation.length];
        const { pngs, mp4 } = renderMidday(item, slotDir);
        if (dryRun) { console.log(`[DRY-RUN] Carrusel comida listo (${pngs.length} PNGs + MP4 TikTok)`); continue; }
        const imgAssets = [];
        for (const p of pngs) imgAssets.push({ image: { id: await uploadBufferFile(p) } });
        for (const ch of ['instagram', 'facebook']) await scheduleInBuffer(ch, dueAt, item.caption, imgAssets, false, item.title);
        const vidId = await uploadBufferFile(mp4);
        await scheduleInBuffer('tiktok', dueAt, item.caption, [{ video: { id: vidId } }], true, item.title);
        cal.publishedLog[targetDate][slot] = { status: 'scheduled', dueAt };
      }
    } else if (slot === 'night') {
      const item = cal.nightRotation[idx % cal.nightRotation.length];
      const { mp4 } = renderNight(item, slotDir);
      if (dryRun) { console.log(`[DRY-RUN] Reel noche listo: ${mp4}`); continue; }
      const vidId = await uploadBufferFile(mp4);
      for (const ch of slotCfg.channels) await scheduleInBuffer(ch, dueAt, item.caption, [{ video: { id: vidId } }], true, item.title);
      cal.publishedLog[targetDate][slot] = { status: 'scheduled', dueAt };
    }

    fs.writeFileSync(CAL_PATH, JSON.stringify(cal, null, 2));
    console.log(`✅ [${targetDate} ${slot}] programado en Buffer.`);
  }
}

main().catch(e => { console.error('❌ Fatal:', e); process.exit(1); });
