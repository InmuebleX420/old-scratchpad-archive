let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

function getElegantFontPath() {
  const candidates = [
    '/usr/share/fonts/truetype/liberation/LiberationSerif-Bold.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf',
    '/usr/share/fonts/truetype/freefont/FreeSerifBold.ttf',
    'C:/Windows/Fonts/georgiaz.ttf',
    'C:/Windows/Fonts/georgiab.ttf',
    'C:/Windows/Fonts/timesbi.ttf',
    'C:/Windows/Fonts/arialbd.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c.replace(/:/g, '\\:');
    }
  }
  return path.join(__dirname, '..', 'assets', 'font.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
}

async function getOrGenerateRawImage(item, destRawPath) {
  if (fs.existsSync(destRawPath) && fs.statSync(destRawPath).size > 50000) {
    console.log(`Usando imagen base pre-generada: ${destRawPath}`);
    return destRawPath;
  }

  const oficioNombre = item.oficioTrilingue ? item.oficioTrilingue.es : (item.oficio || 'Trabajador');
  console.log(`Generando arte sacro tradicional para oficio #${item.index} (${oficioNombre})...`);

  const prompt = `A masterpiece classical Catholic sacred art oil painting of Jesus Christ standing respectfully beside a ${oficioNombre} in their workspace, offering a gentle divine blessing with solemn reverence. Jesus Christ is portrayed with deep Catholic dignity: a mature, masculine 33-year-old adult man, noble jawline, full natural brown beard and mustache, compassionate and majestic eyes, wearing a traditional reverent cream linen tunic and mantle. Classical museum oil painting on canvas in the style of Carl Bloch, Heinrich Hofmann, Diego Velázquez, and Murillo. Rich sacred chiaroscuro, warm heavenly golden light, deeply reverent and solemn atmosphere. Strictly masculine, mature adult features, deeply respectful Christian iconography, no modern clothes on Jesus, no makeup, no feminine or androgynous traits, no cartoon, no watermark, no text.`;

  const apiKey = process.env.GEMINI_API_KEY || '';
  const ai = new GoogleGenAI({ apiKey });

  try {
    const res = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: prompt
    });

    if (res.candidates && res.candidates[0]?.content?.parts) {
      for (const part of res.candidates[0].content.parts) {
        if (part.inlineData && part.inlineData.data) {
          const buf = Buffer.from(part.inlineData.data, 'base64');
          if (buf.length > 50000) {
            fs.writeFileSync(destRawPath, buf);
            console.log(`✅ ÉXITO: Arte sacro guardado (${(buf.length / 1024).toFixed(1)} KB) -> ${destRawPath}`);
            return destRawPath;
          }
        }
      }
    }
  } catch (err) {
    console.error(`Error en Gemini Image: ${err.message}`);
  }

  throw new Error(`No se pudo generar arte sacro digno para el slot #${item.index}`);
}

function applySubtleWatermark(inputPath, outputPath) {
  const fontPath = getElegantFontPath();
  const watermark = config.watermarkText || 'Daily Jesus';

  const vf = [
    `scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350`,
    `drawtext=fontfile='${fontPath}':text='${watermark}':fontcolor=white@0.78:fontsize=30:shadowcolor=black@0.65:shadowx=2:shadowy=2:x=w-tw-42:y=h-th-36`
  ].join(',');

  const cmd = `"${getFfmpegBin()}" -y -i "${inputPath}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputPath;
}

function applyCoverWatermark(inputPath, outputPath) {
  const fontPath = getElegantFontPath();
  const watermark = config.watermarkText || 'Daily Jesus';
  const vf = `drawtext=fontfile='${fontPath}':text='${watermark}':fontcolor=white@0.82:fontsize=32:shadowcolor=black@0.65:shadowx=2:shadowy=2:x=w-tw-42:y=h-th-32`;
  const cmd = `"${getFfmpegBin()}" -y -i "${inputPath}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputPath;
}

const { generateUniqueTempleTrack } = require('./generate-temple-music');

function renderStaticMeditationReel(inputImagePath, outputVideoPath, durationSec = 12, slotIndex = 1) {
  const fontPath = getElegantFontPath();
  const watermark = config.watermarkText || 'Daily Jesus';
  const musicPath = path.join(__dirname, 'assets', `temple_meditation_slot_${slotIndex}.mp3`);

  generateUniqueTempleTrack(slotIndex, musicPath, durationSec);

  // Composición vertical 9:16 (1080x1920) con fondo ambiental desenfocado de la misma obra
  // para que Jesús y el trabajador se vean completos en el centro y el texto del Reel no tape la escena
  const fadeOutStart = (durationSec - 2.0).toFixed(1);
  const filterComplex = [
    `[0:v]split=2[bg][fg]`,
    `[bg]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,boxblur=20:2,eq=brightness=-0.22:saturation=0.85[bgblur]`,
    `[fg]scale=1080:1350:force_original_aspect_ratio=increase,crop=1080:1350,drawtext=fontfile='${fontPath}':text='${watermark}':fontcolor=white@0.80:fontsize=30:shadowcolor=black@0.65:shadowx=2:shadowy=2:x=w-tw-42:y=h-th-36[fgmain]`,
    `[bgblur][fgmain]overlay=(W-w)/2:220[vout]`,
    `[1:a]afade=t=in:st=0:d=1.2,afade=t=out:st=${fadeOutStart}:d=2.0,volume=0.90[aout]`
  ].join(';');

  const cmd = `"${getFfmpegBin()}" -y -loop 1 -t ${durationSec} -i "${inputImagePath}" -i "${musicPath}" -filter_complex "${filterComplex}" -map "[vout]" -map "[aout]" -r 30 -c:v libx264 -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart "${outputVideoPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outputVideoPath;
}

async function uploadToPublicCDN(filePath) {
  const fileName = path.basename(filePath);
  console.log(`Subiendo video ${fileName} a CDN de alta velocidad para Buffer...`);
  const fileData = fs.readFileSync(filePath);
  const blob = new Blob([fileData], { type: 'video/mp4' });

  // Método 0 (PRINCIPAL): Firebase Storage. URL permanente: Buffer puede publicar días después con la PC apagada.
  try {
    const ext = path.extname(filePath);
    const objectPath = `organizations/dailyjesus/${path.basename(filePath, ext)}_${Date.now()}${ext}`;
    const bucket = 'inmueblex-3e5e3.firebasestorage.app';
    const up = await fetch(`https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`, {
      method: 'POST', headers: { 'Content-Type': 'video/mp4' }, body: fileData
    });
    if (up.ok) {
      const url = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
      console.log('✅ URL permanente en Firebase Storage:', url);
      return url;
    }
    console.warn(`Firebase Storage respondió ${up.status}, usando respaldo temporal...`);
  } catch (err) {
    console.warn('Fallo en Firebase Storage, usando respaldo temporal...', err.message);
  }

  // Método 1: Uguu.se (Instantáneo, cabeceras Content-Length y Accept-Ranges completas para Buffer)
  try {
    const form = new FormData();
    form.append('files[]', blob, fileName);
    const res = await fetch('https://uguu.se/upload.php', { method: 'POST', body: form });
    const json = await res.json();
    if (json.success && json.files && json.files[0] && json.files[0].url) {
      const publicUrl = json.files[0].url;
      console.log('✅ URL pública obtenida en Uguu:', publicUrl);
      return publicUrl;
    }
  } catch (err) {
    console.warn('Fallo en Uguu, intentando respaldo...', err.message);
  }

  // Método 2: Tmpfiles.org
  try {
    const form = new FormData();
    form.append('file', blob, fileName);
    const res = await fetch('https://tmpfiles.org/api/v1/upload', { method: 'POST', body: form });
    const json = await res.json();
    if (json.status === 'success' && json.data && json.data.url) {
      const directUrl = json.data.url.replace('tmpfiles.org/', 'tmpfiles.org/dl/');
      console.log('✅ URL pública obtenida en Tmpfiles:', directUrl);
      return directUrl;
    }
  } catch (err) {
    console.warn('Fallo en Tmpfiles:', err.message);
  }


  throw new Error('No se pudo subir el archivo a ningún CDN público.');
}

module.exports = {
  config,
  getOrGenerateRawImage,
  applySubtleWatermark,
  applyCoverWatermark,
  renderStaticMeditationReel,
  uploadToPublicCDN
};
