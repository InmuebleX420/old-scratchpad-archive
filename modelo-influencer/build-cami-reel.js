/**
 * Ensamblador de Reels Verticales 9:16 para Cami Ferrari (@soycamiferrari)
 * Convierte imágenes 9:16 en Reels de video con movimiento Ken Burns sutil:
 * - Movimiento suave (zoom-in / zoom-out / paneo) para retención en Reels y TikTok
 * - Fallback automático a renderizado estático con fade-in si Ken Burns falla
 * - Audio: Pop Lo-Fi Sexy en tendencia con Fade In (0.5s) y Fade Out (1.0s)
 * - Salida oficial 1080x1920 (9:16), 30 fps, H.264, AAC, +faststart
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

let ffmpeg = null;
try {
  ffmpeg = require('@ffmpeg-installer/ffmpeg');
} catch (e) {}

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

function buildMotionFilter(variant, totalFrames, fps) {
  const mode = Math.abs(Number(variant) || 0) % 4;
  let zoomExpr;
  if (mode === 0) {
    zoomExpr = `zoompan=z='min(zoom+0.0007,1.12)':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
  } else if (mode === 1) {
    zoomExpr = `zoompan=z='if(lte(on,1),1.12,max(1.001,zoom-0.0007))':x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
  } else if (mode === 2) {
    zoomExpr = `zoompan=z='1.08':x='(iw-iw/zoom)*(on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
  } else {
    zoomExpr = `zoompan=z='1.08':x='(iw-iw/zoom)*(1-on/${totalFrames})':y='ih/2-(ih/zoom/2)':d=${totalFrames}:s=1080x1920:fps=${fps}`;
  }
  return `[0:v]scale=1296:2304:force_original_aspect_ratio=increase,crop=1296:2304,setsar=1,${zoomExpr},fade=t=in:st=0:d=0.35,format=yuv420p[v]`;
}

/**
 * Genera un Reel vertical 9:16 con movimiento Ken Burns a partir de una imagen y un track de audio
 * @param {Object} options
 * @param {string} options.imagePath - Ruta de la imagen 9:16
 * @param {string} options.audioPath - Ruta del audio de fondo
 * @param {string} options.outputPath - Ruta del video mp4 resultante
 * @param {number} [options.duration=9] - Duración del Reel en segundos
 * @param {number} [options.audioStartTime=0] - Segundo de corte inicial de la pista
 * @param {number} [options.variant=0] - Variante de movimiento Ken Burns (0..3)
 */
function createStaticReelVideo({
  imagePath,
  audioPath,
  outputPath,
  duration = 9,
  audioStartTime = 0,
  variant = 0
}) {
  const ffmpegBin = getFfmpegBin();
  const fps = 30;
  const totalFrames = Math.ceil(duration * fps);
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) {
    fs.mkdirSync(outDir, { recursive: true });
  }

  // Copiar archivos de entrada a disco local (SSD / temp) para evitar latencia de red SMB en drive Z:
  const tmpId = `${Date.now()}_${Math.random().toString(36).substring(7)}`;
  const localImg = path.join(os.tmpdir(), `in_img_${tmpId}${path.extname(imagePath) || '.jpg'}`);
  const localAudio = path.join(os.tmpdir(), `in_aud_${tmpId}${path.extname(audioPath) || '.mp3'}`);
  const localOut = path.join(os.tmpdir(), `out_vid_${tmpId}.mp4`);

  fs.copyFileSync(imagePath, localImg);
  fs.copyFileSync(audioPath, localAudio);

  const fadeOutStart = Math.max(0, duration - 1.0);
  const audioFilter = `afade=t=in:st=0:d=0.5,afade=t=out:st=${fadeOutStart}:d=1.0`;
  const motionVideoFilter = buildMotionFilter(variant, totalFrames, fps);

  const motionArgs = [
    '-y',
    '-nostdin',
    '-i', localImg,
    '-ss', `${audioStartTime}`,
    '-t', `${duration}`,
    '-i', localAudio,
    '-filter_complex', `${motionVideoFilter};[1:a]${audioFilter}[a]`,
    '-map', '[v]',
    '-map', '[a]',
    '-c:v', 'libx264',
    '-preset', 'fast',
    '-crf', '20',
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '192k',
    '-movflags', '+faststart',
    '-shortest',
    '-t', `${duration}`,
    localOut
  ];

  console.log(`🎬 Renderizando Reel Ken Burns v${Math.abs(Number(variant) || 0) % 4} (Pop Lo-Fi): ${path.basename(outputPath)} (${duration}s, offset: ${audioStartTime}s)...`);
  let result = spawnSync(ffmpegBin, motionArgs, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });

  if (result.status !== 0) {
    console.warn(`⚠️ Render Ken Burns falló (${(result.stderr || '').slice(0, 180)}). Reintentando con render rápido de respaldo...`);
    const fallbackArgs = [
      '-y',
      '-nostdin',
      '-loop', '1',
      '-framerate', `${fps}`,
      '-t', `${duration}`,
      '-i', localImg,
      '-ss', `${audioStartTime}`,
      '-t', `${duration}`,
      '-i', localAudio,
      '-filter_complex', `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fade=t=in:st=0:d=0.35,format=yuv420p[v];[1:a]${audioFilter}[a]`,
      '-map', '[v]',
      '-map', '[a]',
      '-c:v', 'libx264',
      '-preset', 'ultrafast',
      '-crf', '20',
      '-pix_fmt', 'yuv420p',
      '-c:a', 'aac',
      '-b:a', '192k',
      '-movflags', '+faststart',
      '-shortest',
      '-t', `${duration}`,
      localOut
    ];
    result = spawnSync(ffmpegBin, fallbackArgs, { stdio: ['ignore', 'pipe', 'pipe'], encoding: 'utf8' });
  }

  // Limpiar temporales de entrada
  try { fs.unlinkSync(localImg); } catch (_) {}
  try { fs.unlinkSync(localAudio); } catch (_) {}

  if (result.status !== 0) {
    console.error('Error FFmpeg:', result.stderr);
    if (fs.existsSync(localOut)) fs.unlinkSync(localOut);
    throw new Error(`FFmpeg falló al generar ${outputPath}: ${result.stderr}`);
  }

  // Copiar del SSD local al destino final
  fs.copyFileSync(localOut, outputPath);
  try { fs.unlinkSync(localOut); } catch (_) {}

  console.log(`✅ Reel completado con éxito: ${outputPath}`);
  return outputPath;
}

module.exports = { createStaticReelVideo, createReelVideo: createStaticReelVideo };
