const { EdgeTTS } = require('node-edge-tts');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { execSync } = require('child_process');
const fs = require('fs');
const path = require('path');

// Cargar configuración de marca
const config = JSON.parse(fs.readFileSync(path.join(__dirname, 'brand-config.json'), 'utf8'));

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

function getFontPath() {
  const candidates = [
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
    '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
    'C:/Windows/Fonts/arialbd.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c.replace(/:/g, '\\:');
  }
  return 'Arial';
}

const fontPath = getFontPath();

function escapeFFmpeg(str) {
  if (!str) return '';
  return str.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/,/g, '\\,');
}

async function uploadToPublicCDN(filePath) {
  console.log(`Subiendo video ${path.basename(filePath)} a CDN de alta velocidad para Buffer...`);
  const fileData = fs.readFileSync(filePath);
  const ext = path.extname(filePath);
  const baseName = path.basename(filePath, ext);

  // Método 0 (PRINCIPAL): Google Cloud Firebase Storage Permanente
  // 100% confiable, nunca caduca, perfecto para programar a días vista y operar con PC apagada
  try {
    const fileName = `${baseName}_${Date.now()}${ext}`;
    const bucket = 'inmueblex-3e5e3.firebasestorage.app';
    const objectPath = `organizations/inmueblex/${fileName}`;
    const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'video/mp4' },
      body: fileData
    });

    if (res.ok) {
      const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
      console.log('✅ URL Permanente en Firebase Storage:', publicUrl);
      return publicUrl;
    }
    console.warn(`Firebase Storage respondió ${res.status}, probando Uguu...`);
  } catch (err) {
    console.warn('Fallo en Firebase Storage, probando respaldo...', err.message);
  }

  const blob = new Blob([fileData], { type: 'video/mp4' });

  // Método 1: Uguu.se (Respaldo)
  try {
    const form = new FormData();
    form.append('files[]', blob, path.basename(filePath));
    const res = await fetch('https://uguu.se/upload', { method: 'POST', body: form });
    const json = await res.json();
    if (json.files && json.files[0] && json.files[0].url) {
      const publicUrl = json.files[0].url;
      console.log('URL de respaldo obtenida en Uguu:', publicUrl);
      return publicUrl;
    }
  } catch (err) {
    console.warn('Fallo en Uguu:', err.message);
  }

  // Método 2 (respaldo): Catbox / Litterbox (72 horas garantizadas, HTTP 200 directo, sin tokens OAuth)
  try {
    const formData = new FormData();
    formData.append('reqtype', 'fileupload');
    formData.append('time', '72h');
    formData.append('fileToUpload', blob, path.basename(filePath));

    const res = await fetch('https://litterbox.catbox.moe/resources/internals/api.php', {
      method: 'POST',
      body: formData
    });

    const url = (await res.text()).trim();
    if (url.startsWith('http')) {
      console.log('URL de video lista en Catbox (72h):', url);
      return url;
    }
  } catch (err) {
    console.warn('Fallo en Catbox, intentando Uguu...', err.message);
  }

  throw new Error('No se pudo subir el video a ningún CDN.');
}

module.exports = {
  config,
  escapeFFmpeg,
  uploadToPublicCDN
};
