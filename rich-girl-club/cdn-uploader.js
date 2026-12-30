const fs = require('fs');
const path = require('path');

function getMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.jpg' || ext === '.jpeg') return 'image/jpeg';
  if (ext === '.mp3') return 'audio/mpeg';
  return 'video/mp4';
}

async function uploadToPublicCDN(filePath) {
  const fileData = fs.readFileSync(filePath);
  const ext = path.extname(filePath);
  const baseName = path.basename(filePath, ext);
  const contentType = getMimeType(filePath);

  // 1. Firebase Storage permanente
  try {
    const fileName = `${baseName}_${Date.now()}${ext}`;
    const bucket = 'inmueblex-3e5e3.firebasestorage.app';
    const objectPath = `rich-girl-club/${fileName}`;
    const uploadUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o?uploadType=media&name=${encodeURIComponent(objectPath)}`;

    const res = await fetch(uploadUrl, {
      method: 'POST',
      headers: { 'Content-Type': contentType },
      body: fileData
    });

    if (res.ok) {
      const publicUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket}/o/${encodeURIComponent(objectPath)}?alt=media`;
      console.log(`✅ Subido a Firebase Storage (${contentType}): ${publicUrl}`);
      return publicUrl;
    }
  } catch (err) {
    console.warn('Fallo Firebase, probando Uguu...', err.message);
  }

  // 2. Uguu / Respaldo
  try {
    const blob = new Blob([fileData], { type: contentType });
    const form = new FormData();
    form.append('files[]', blob, path.basename(filePath));
    const res = await fetch('https://uguu.se/upload', { method: 'POST', body: form });
    const json = await res.json();
    if (json.files && json.files[0]?.url) {
      return json.files[0].url;
    }
  } catch (e) {}

  throw new Error('No se pudo subir el archivo a ningún CDN.');
}

module.exports = {
  uploadToPublicCDN
};
