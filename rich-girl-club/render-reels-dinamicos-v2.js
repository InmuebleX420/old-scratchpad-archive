/**
 * RICH GIRL CLUB — Renderizador de Reels Dinámicos V2 (100% Gratuito)
 * Genera 3 formatos avanzados con CTA explícito (Seguir, Compartir, Guardar):
 *  1) Reel 3: Micro-Podcast Narrado (EdgeTTS es-MX-DaliaNeural + música Lo-Fi + subtítulos Serif)
 *  2) Reel 4: Cascada de Mensajes iOS ("New Message" progresivos sobre escritorio cálido)
 *  3) Reel 5: Cut-to-the-Beat de 4 Tomas 35mm (cortes rítmicos + pills + CTA)
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');
const { EdgeTTS } = require('node-edge-tts');

const ROOT = __dirname;
const OUT_DIR = path.join(ROOT, 'prueba-v2');
const TMP_DIR = path.join(os.tmpdir(), 'rgc_dyn_v2');

const EDGE_BIN = [
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
const FFMPEG_BIN = path.resolve(ROOT, '../tools/ffmpeg-9.0.2-essentials_build/bin/ffmpeg.exe');

if (!EDGE_BIN) throw new Error('No se encontró msedge.exe');
if (!fs.existsSync(FFMPEG_BIN)) throw new Error('No se encontró ffmpeg.exe');

fs.mkdirSync(OUT_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

function toDataUri(imgPath) {
  const ext = path.extname(imgPath).toLowerCase().replace('.', '');
  return `data:${ext === 'png' ? 'image/png' : 'image/jpeg'};base64,${fs.readFileSync(imgPath).toString('base64')}`;
}

function getAudioDuration(mp3Path) {
  const r = spawnSync(FFMPEG_BIN, ['-i', mp3Path], { encoding: 'utf8' });
  const text = (r.stderr || '') + (r.stdout || '');
  const m = text.match(/Duration:\s*(\d+):(\d+):(\d+\.\d+)/);
  if (!m) return 4.0;
  return parseFloat(m[1]) * 3600 + parseFloat(m[2]) * 60 + parseFloat(m[3]);
}

function renderHtmlToPng(html, outputPng) {
  const id = path.basename(outputPng, '.png') + '_' + Date.now();
  const htmlFile = path.join(TMP_DIR, `${id}.html`);
  const profDir = path.join(TMP_DIR, `prof_${id}`);
  fs.writeFileSync(htmlFile, html, 'utf8');
  const url = 'file:///' + htmlFile.replace(/\\/g, '/').replace(/ /g, '%20');

  for (const mode of ['--headless=new', '--headless']) {
    const r = spawnSync(EDGE_BIN, [
      mode, '--disable-gpu', '--no-first-run', '--disable-extensions',
      '--hide-scrollbars', '--force-device-scale-factor=1',
      '--window-size=1080,1920', '--virtual-time-budget=5000',
      `--user-data-dir=${profDir}`, `--screenshot=${outputPng}`, url
    ], { timeout: 35000, encoding: 'utf8' });
    if (fs.existsSync(outputPng) && fs.statSync(outputPng).size > 5000) {
      try { fs.rmSync(profDir, { recursive: true, force: true }); } catch (_) {}
      console.log(`✅ PNG: ${path.relative(ROOT, outputPng)}`);
      return outputPng;
    }
  }
  throw new Error(`Edge falló al renderizar ${outputPng}`);
}

function makeClipFromPng(pngPath, durationSec, outMp4, withZoom = true) {
  const frames = Math.max(15, Math.round(durationSec * 30));
  const vf = withZoom
    ? `scale=2160:3840:flags=lanczos,zoompan=z='1+0.035*on/${frames}':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=1:s=1080x1920:fps=30,format=yuv420p`
    : `scale=1080:1920,format=yuv420p`;

  const r = spawnSync(FFMPEG_BIN, [
    '-y', '-loop', '1', '-framerate', '30', '-t', durationSec.toFixed(2),
    '-i', pngPath,
    '-vf', vf,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-pix_fmt', 'yuv420p',
    outMp4
  ], { encoding: 'utf8', timeout: 120000 });
  if (r.status !== 0) throw new Error(`FFmpeg clip error: ${(r.stderr || '').slice(-400)}`);
  return outMp4;
}

function concatClipsWithAudio({ clips, musicMp3, musicStart = 10, musicVol = 0.9, voiceMp3 = null, outputMp4 }) {
  const concatList = path.join(TMP_DIR, `concat_${Date.now()}.txt`);
  fs.writeFileSync(concatList, clips.map(c => `file '${c.replace(/\\/g, '/')}'`).join('\n'), 'utf8');

  const videoOnly = path.join(TMP_DIR, `vonly_${Date.now()}.mp4`);
  const rc = spawnSync(FFMPEG_BIN, [
    '-y', '-f', 'concat', '-safe', '0', '-i', concatList, '-c', 'copy', videoOnly
  ], { encoding: 'utf8' });
  if (rc.status !== 0) throw new Error(`Concat error: ${(rc.stderr || '').slice(-400)}`);

  const totalDur = getAudioDuration(videoOnly);
  const fadeOutSt = Math.max(0.5, totalDur - 0.9).toFixed(2);

  let args;
  if (voiceMp3) {
    const fc = `[1:a]volume=1.05,apad[vo];[2:a]atrim=start=${musicStart}:duration=${totalDur.toFixed(2)},asetpts=PTS-STARTPTS,volume=${musicVol},afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeOutSt}:d=0.9[bg];[vo][bg]amix=inputs=2:duration=first:dropout_transition=2[a]`;
    args = [
      '-y', '-i', videoOnly, '-i', voiceMp3, '-i', musicMp3,
      '-filter_complex', fc, '-map', '0:v', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', outputMp4
    ];
  } else {
    const fc = `[1:a]atrim=start=${musicStart}:duration=${totalDur.toFixed(2)},asetpts=PTS-STARTPTS,volume=${musicVol},afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOutSt}:d=0.9[a]`;
    args = [
      '-y', '-i', videoOnly, '-i', musicMp3,
      '-filter_complex', fc, '-map', '0:v', '-map', '[a]',
      '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', '-shortest', outputMp4
    ];
  }

  const rm = spawnSync(FFMPEG_BIN, args, { encoding: 'utf8', timeout: 120000 });
  if (rm.status !== 0) throw new Error(`Mux error: ${(rm.stderr || '').slice(-500)}`);
  const mb = (fs.statSync(outputMp4).size / (1024 * 1024)).toFixed(2);
  console.log(`🎬 Reel compilado (${totalDur.toFixed(1)}s, ${mb} MB): ${path.relative(ROOT, outputMp4)}`);
  return outputMp4;
}

const FONTS = `
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Caveat:wght@500;600&family=Inter:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;1,400;1,500&family=Plus+Jakarta+Sans:wght@600;700;800&display=swap" rel="stylesheet">
`;

function doc(css, body) {
  return `<!DOCTYPE html><html lang="es"><head><meta charset="UTF-8">${FONTS}<style>*{box-sizing:border-box;margin:0;padding:0;}html,body{width:1080px;height:1920px;overflow:hidden;position:relative;-webkit-font-smoothing:antialiased;}${css}</style></head><body>${body}</body></html>`;
}

const CTA_BAR_HTML = `
  <div class="cta-bar">
    <div class="cta-pill">Guarda este reel</div>
    <div class="cta-pill">Compártelo</div>
    <div class="cta-pill accent">Sigue @richgirlclub_xime</div>
  </div>
`;
const CTA_BAR_CSS = `
  .cta-bar {
    display: flex; flex-wrap: wrap; gap: 12px; align-items: center;
  }
  .cta-pill {
    font-family: 'Inter', sans-serif; font-size: 21px; font-weight: 600;
    padding: 13px 22px; border-radius: 999px;
    background: rgba(250, 248, 245, 0.94); color: #443025;
    box-shadow: 0 8px 22px rgba(0,0,0,0.22);
  }
  .cta-pill.accent {
    background: #EC9C9D; color: #2C1E18; font-weight: 700;
  }
`;

/* =========================================================================
 * FORMATO 1: MICRO-PODCAST NARRADO (EdgeTTS + Subtítulos Serif + 3 Escenas)
 * ========================================================================= */
function htmlPodcastScene({ bgUri, stepLabel, quoteHtml, subText, showCta = false }) {
  const css = `
    body { background: #362833; color: #FAF8F5; font-family: 'Playfair Display', serif; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: center; }
    .veil {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(44,30,24,0.58) 0%, rgba(44,30,24,0.34) 48%, rgba(44,30,24,0.72) 100%);
    }
    .safe {
      position: absolute; left: 86px; top: 280px; width: 820px; height: 1065px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .micro {
      font-family: 'Inter', sans-serif; font-size: 16px; letter-spacing: 2.8px;
      text-transform: uppercase; color: rgba(250,248,245,0.86);
      display: flex; justify-content: space-between;
      border-bottom: 1px solid rgba(250,248,245,0.24); padding-bottom: 16px;
    }
    .center-box {
      margin: auto 0; max-width: 780px;
    }
    .wave {
      display: inline-flex; align-items: center; gap: 6px; margin-bottom: 26px;
      background: rgba(244,213,215,0.18); border: 1px solid rgba(244,213,215,0.4);
      padding: 10px 18px; border-radius: 999px;
      font-family: 'Inter', sans-serif; font-size: 17px; letter-spacing: 1.4px; color: #F5DCDE;
    }
    .quote {
      font-size: 66px; line-height: 1.14; font-weight: 400;
      text-shadow: 0 8px 30px rgba(20,10,14,0.5);
    }
    .quote em { font-style: italic; color: #F4D5D7; }
    .sub {
      margin-top: 28px; font-family: 'Inter', sans-serif; font-size: 28px; line-height: 1.45;
      color: rgba(250,248,245,0.92); text-shadow: 0 3px 14px rgba(0,0,0,0.45);
    }
    ${CTA_BAR_CSS}
  `;
  const body = `
    <img class="bg" src="${bgUri}" />
    <div class="veil"></div>
    <div class="safe">
      <div class="micro">
        <span>RICH GIRL CLUB · AUDIO DIARY</span>
        <span>${stepLabel}</span>
        <span>@RICHGIRLCLUB_XIME</span>
      </div>
      <div class="center-box">
        <div class="wave">● NOTA DE VOZ · FINANZAS EN CALMA</div>
        <div class="quote">${quoteHtml}</div>
        ${subText ? `<div class="sub">${subText}</div>` : ''}
      </div>
      <div>${showCta ? CTA_BAR_HTML : `<div style="font-family:'Caveat',cursive;font-size:38px;color:#F5DCDE;">escucha hasta el final ♡</div>`}</div>
    </div>
  `;
  return doc(css, body);
}

/* =========================================================================
 * FORMATO 2: CASCADA DE MENSAJES iOS (Progresivo 1..4 + CTA)
 * ========================================================================= */
function htmlCascadeFrame({ bgUri, visibleCount, showCta }) {
  const msgs = [
    { num: '01', text: 'No esperes a <strong>“ganar más”</strong> para empezar a ordenar lo que ya entra hoy.' },
    { num: '02', text: 'El ahorro no es lo que sobra al final: <strong>es lo primero que separas</strong> apenas cobras.' },
    { num: '03', text: 'Si compras por ansiedad o cansancio, <strong>no es un gusto: es un escape</strong>.' },
    { num: '04', text: 'Tu paz mental vale mucho más que aparentar un estilo de vida.' }
  ];
  const css = `
    body { background: #2C1E18; font-family: 'Inter', sans-serif; color: #FAF8F5; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; filter: brightness(0.78); }
    .safe {
      position: absolute; left: 84px; top: 278px; width: 824px; height: 1075px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .head {
      display: flex; flex-direction: column; gap: 6px;
    }
    .kicker {
      font-size: 16px; letter-spacing: 2.6px; text-transform: uppercase;
      color: rgba(250,248,245,0.86);
    }
    .title {
      font-family: 'Playfair Display', serif; font-size: 52px; line-height: 1.08;
      font-weight: 400; text-shadow: 0 6px 22px rgba(0,0,0,0.55);
    }
    .title em { font-style: italic; color: #F4D5D7; }
    .stack {
      display: flex; flex-direction: column; gap: 18px; margin: 14px 0;
    }
    .card {
      background: rgba(255, 255, 255, 0.96);
      color: #443025;
      border-radius: 22px;
      padding: 22px 26px;
      box-shadow: 0 18px 40px rgba(20,12,8,0.42);
    }
    .card-top {
      display: flex; justify-content: space-between; align-items: center;
      margin-bottom: 8px;
    }
    .sender {
      font-size: 17px; font-weight: 700; color: #7F5836; letter-spacing: 0.4px;
      display: flex; align-items: center; gap: 8px;
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #EC9C9D; }
    .time { font-size: 16px; color: #AA7F66; }
    .msg { font-size: 26px; line-height: 1.34; color: #2C1E18; }
    .msg strong { color: #5C212C; }
    ${CTA_BAR_CSS}
  `;
  const cardsHtml = msgs.slice(0, visibleCount).map(m => `
    <div class="card">
      <div class="card-top">
        <span class="sender"><span class="dot"></span>New Message · Regla ${m.num}</span>
        <span class="time">ahora</span>
      </div>
      <div class="msg">${m.text}</div>
    </div>
  `).join('');

  const body = `
    <img class="bg" src="${bgUri}" />
    <div class="safe">
      <div class="head">
        <div class="kicker">RICH GIRL CLUB · RECORDATORIOS</div>
        <div class="title">4 mensajes antes de tu <em>próxima quincena</em></div>
      </div>
      <div class="stack">${cardsHtml}</div>
      <div>${showCta ? CTA_BAR_HTML : `<div style="font-family:'Caveat',cursive;font-size:38px;color:#FAF8F5;text-shadow:0 3px 10px rgba(0,0,0,0.6);">léelo antes de abrir tu app del banco ↓</div>`}</div>
    </div>
  `;
  return doc(css, body);
}

/* =========================================================================
 * FORMATO 3: CUT-TO-THE-BEAT 4 TOMAS 35mm (Founder Diaries)
 * ========================================================================= */
function htmlBeatShot({ bgUri, objPos = 'center', shotNum, kicker, headlineHtml, pillText, showCta = false }) {
  const css = `
    body { background: #2C1E18; font-family: 'Plus Jakarta Sans', sans-serif; color: #FAF8F5; }
    .bg { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; object-position: ${objPos}; }
    .shade {
      position: absolute; inset: 0;
      background: linear-gradient(180deg, rgba(28,20,16,0.55) 0%, rgba(28,20,16,0.18) 45%, rgba(28,20,16,0.72) 100%);
    }
    .safe {
      position: absolute; left: 84px; top: 280px; width: 824px; height: 1065px;
      display: flex; flex-direction: column; justify-content: space-between;
    }
    .top {
      display: flex; justify-content: space-between; align-items: center;
      font-family: 'Inter', sans-serif; font-size: 17px; font-weight: 600;
      letter-spacing: 2.2px; text-transform: uppercase; color: rgba(250,248,245,0.9);
    }
    .hero { margin-top: 24px; max-width: 780px; }
    .big {
      font-size: 68px; font-weight: 800; line-height: 1.02; letter-spacing: -2px;
      color: #F7F1A9; text-shadow: 0 8px 28px rgba(0,0,0,0.55);
    }
    .big .pink { color: #F4B8D4; }
    .big .white { color: #FAF8F5; }
    .hand {
      font-family: 'Caveat', cursive; font-size: 46px; color: #FAF8F5;
      margin-top: 12px; text-shadow: 0 3px 12px rgba(0,0,0,0.6);
    }
    .bottom {
      display: flex; flex-direction: column; gap: 18px;
    }
    .step-pill {
      display: inline-block; align-self: flex-start;
      background: rgba(255,255,255,0.95); color: #443025;
      font-family: 'Inter', sans-serif; font-size: 28px; font-weight: 700;
      padding: 20px 30px; border-radius: 22px;
      box-shadow: 0 14px 35px rgba(0,0,0,0.32);
      max-width: 780px; line-height: 1.3;
    }
    .step-pill span { color: #C25967; margin-right: 10px; }
    ${CTA_BAR_CSS}
  `;
  const body = `
    <img class="bg" src="${bgUri}" />
    <div class="shade"></div>
    <div class="safe">
      <div>
        <div class="top">
          <span>${kicker}</span>
          <span>${shotNum}/04</span>
        </div>
        <div class="hero">
          <div class="big">${headlineHtml}</div>
          <div class="hand">@richgirlclub_xime · founder habits</div>
        </div>
      </div>
      <div class="bottom">
        <div class="step-pill">${pillText}</div>
        ${showCta ? CTA_BAR_HTML : ''}
      </div>
    </div>
  `;
  return doc(css, body);
}

async function main() {
  const manifest = JSON.parse(fs.readFileSync(path.join(OUT_DIR, 'photos_manifest.json'), 'utf8').replace(/^\uFEFF/, ''));
  const uClouds = toDataUri(manifest.c2Clouds);
  const uMorning = toDataUri(manifest.c2Morning);
  const uDesk = toDataUri(manifest.c1Desk);
  const uMsg = toDataUri(manifest.c1Msg);
  const uFounder = toDataUri(manifest.reel2);
  const uAirplane = toDataUri(manifest.airplane);
  const uBike = toDataUri(manifest.bike);

  /* -----------------------------------------------------------------------
   * 1. REEL 3: MICRO-PODCAST NARRADO (EdgeTTS + 4 escenas)
   * ----------------------------------------------------------------------- */
  console.log('\n🎙️ Generando Reel 3: Micro-Podcast Narrado...');
  const tts = new EdgeTTS({
    voice: 'es-MX-DaliaNeural',
    lang: 'es-MX',
    outputFormat: 'audio-24khz-96kbitrate-mono-mp3',
    rate: '+2%'
  });

  const segs = [
    {
      id: 's1',
      voiceText: 'Muchas veces creemos que nos falta disciplina con el dinero.',
      bgUri: uClouds,
      stepLabel: '01/03',
      quoteHtml: 'Muchas veces creemos que nos falta <em>disciplina</em> con el dinero.',
      subText: 'Pero casi nunca es falta de fuerza de voluntad.',
      showCta: false
    },
    {
      id: 's2',
      voiceText: 'Pero casi nunca es falta de voluntad. Es falta de un sistema que no se sienta como castigo.',
      bgUri: uAirplane,
      stepLabel: '02/03',
      quoteHtml: 'Es falta de un <em>sistema</em> que no se sienta como castigo.',
      subText: 'Cuando tu presupuesto incluye calma y gustos planeados, dejas de abandonarlo.',
      showCta: false
    },
    {
      id: 's3',
      voiceText: 'Guarda este audio, compártelo con tu amiga y sigue a Rich Girl Club para construir orden sin estrés.',
      bgUri: uMorning,
      stepLabel: '03/03',
      quoteHtml: 'El orden financiero se vuelve tu <em>estilo de vida</em>.',
      subText: 'Empieza hoy con una cuenta separada para tu ahorro y otra para tus gustos.',
      showCta: true
    }
  ];

  const podClips = [];
  const segAudios = [];
  for (const s of segs) {
    const mp3 = path.join(TMP_DIR, `pod_${s.id}.mp3`);
    await tts.ttsPromise(s.voiceText, mp3);
    const dur = getAudioDuration(mp3) + 0.45;
    segAudios.push(mp3);
    const png = renderHtmlToPng(htmlPodcastScene(s), path.join(OUT_DIR, `reel_03_frame_${s.id}.png`));
    const mp4 = makeClipFromPng(png, dur, path.join(TMP_DIR, `pod_${s.id}.mp4`), true);
    podClips.push(mp4);
  }

  // Unir las 3 locuciones en un solo mp3 de voz con pausas naturales
  const voiceList = path.join(TMP_DIR, 'voice_concat.txt');
  fs.writeFileSync(voiceList, segAudios.map(a => `file '${a.replace(/\\/g, '/')}'`).join('\n'), 'utf8');
  const fullVoice = path.join(TMP_DIR, 'pod_full_voice.mp3');
  spawnSync(FFMPEG_BIN, ['-y', '-f', 'concat', '-safe', '0', '-i', voiceList, '-c', 'copy', fullVoice], { encoding: 'utf8' });

  concatClipsWithAudio({
    clips: podClips,
    musicMp3: path.join(ROOT, 'audio-library', 'track_10_thoughts.mp3'),
    musicStart: 10,
    musicVol: 0.16,
    voiceMp3: fullVoice,
    outputMp4: path.join(OUT_DIR, 'reel_03_micropodcast_sistema.mp4')
  });

  /* -----------------------------------------------------------------------
   * 2. REEL 4: CASCADA DE MENSAJES iOS
   * ----------------------------------------------------------------------- */
  console.log('\n💬 Generando Reel 4: Cascada de Mensajes iOS...');
  const cascadeStates = [
    { count: 1, dur: 2.0, showCta: false },
    { count: 2, dur: 2.0, showCta: false },
    { count: 3, dur: 2.0, showCta: false },
    { count: 4, dur: 2.2, showCta: false },
    { count: 4, dur: 3.0, showCta: true }
  ];
  const casClips = [];
  for (let i = 0; i < cascadeStates.length; i++) {
    const st = cascadeStates[i];
    const png = renderHtmlToPng(
      htmlCascadeFrame({ bgUri: uMsg, visibleCount: st.count, showCta: st.showCta }),
      path.join(OUT_DIR, `reel_04_frame_step${i + 1}.png`)
    );
    casClips.push(makeClipFromPng(png, st.dur, path.join(TMP_DIR, `cas_${i + 1}.mp4`), false));
  }
  concatClipsWithAudio({
    clips: casClips,
    musicMp3: path.join(ROOT, 'audio-library', 'track_06_tell_me.mp3'),
    musicStart: 5,
    musicVol: 0.92,
    outputMp4: path.join(OUT_DIR, 'reel_04_cascada_mensajes_ios.mp4')
  });

  /* -----------------------------------------------------------------------
   * 3. REEL 5: CUT-TO-THE-BEAT 4 TOMAS 35mm
   * ----------------------------------------------------------------------- */
  console.log('\n🎞️ Generando Reel 5: Cut-to-the-Beat 4 Tomas...');
  const shots = [
    {
      bgUri: uMorning, objPos: 'center', shotNum: '01', kicker: 'HÁBITOS SILENCIOSOS',
      headlineHtml: '4 hábitos de mujeres <span class="pink">tranquilas</span> con su dinero',
      pillText: '<span>01</span> Revisar tus cuentas cada domingo en 10 min',
      dur: 2.5, showCta: false
    },
    {
      bgUri: uDesk, objPos: 'center', shotNum: '02', kicker: 'SISTEMA AUTOMÁTICO',
      headlineHtml: 'primero ahorras, <span class="white">luego gastas</span>',
      pillText: '<span>02</span> Transferencia automática apenas cae tu quincena',
      dur: 2.3, showCta: false
    },
    {
      bgUri: uBike, objPos: 'center', shotNum: '03', kicker: 'COMPRAS CONSCIENTES',
      headlineHtml: 'cero compras por <span class="pink">ansiedad</span>',
      pillText: '<span>03</span> Regla de 72 horas antes de cualquier capricho',
      dur: 2.3, showCta: false
    },
    {
      bgUri: uFounder, objPos: 'center 22%', shotNum: '04', kicker: 'LIBERTAD REAL',
      headlineHtml: 'tu paz mental es <span class="white">lujo</span>',
      pillText: '<span>04</span> Construir ingresos que no dependan de 1 sola fuente',
      dur: 3.4, showCta: true
    }
  ];
  const beatClips = [];
  for (let i = 0; i < shots.length; i++) {
    const sh = shots[i];
    const png = renderHtmlToPng(htmlBeatShot(sh), path.join(OUT_DIR, `reel_05_frame_shot${i + 1}.png`));
    beatClips.push(makeClipFromPng(png, sh.dur, path.join(TMP_DIR, `beat_${i + 1}.mp4`), true));
  }
  concatClipsWithAudio({
    clips: beatClips,
    musicMp3: path.join(ROOT, 'audio-library', 'track_14_pink_champagne.mp3'),
    musicStart: 15,
    musicVol: 0.92,
    outputMp4: path.join(OUT_DIR, 'reel_05_cut_to_the_beat_habitos.mp4')
  });

  console.log('\n🎉 ¡Los 3 nuevos formatos dinámicos de Reels fueron compilados con éxito!');
}

main().catch(e => {
  console.error('❌ Error:', e);
  process.exit(1);
});
