const fs = require('fs');
const path = require('path');

/**
 * Busca y descarga fotografías reales de prensa de la celebridad
 */
async function getRealCelebrityPhotos(celebrityName, eventTopic = '', maxCount = 4) {
  console.log(`📸 Buscador de Prensa: Buscando fotografías REALES de "${celebrityName}" (${eventTopic})...`);
  const downloadedPaths = [];
  const tempDir = path.join(__dirname, '..', 'temp', 'real_press_photos');
  if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true });

  const candidateUrls = [];

  // 1. DuckDuckGo Image Search (Fotos de prensa y alfombra roja reales)
  const queries = [
    `${celebrityName} ${eventTopic} red carpet photo`,
    `${celebrityName} paparazzi photo`,
    `${celebrityName} 2024 gala photo`
  ];

  for (const q of queries) {
    if (candidateUrls.length >= maxCount * 2) break;
    try {
      const res = await fetch(`https://duckduckgo.com/?q=${encodeURIComponent(q)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        },
        signal: AbortSignal.timeout(8000)
      });
      const text = await res.text();
      const match = text.match(/vqd=([0-9-]+)/) || text.match(/vqd="([0-9-]+)"/);
      if (match) {
        const vqd = match[1];
        const apiUrl = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(q)}&vqd=${vqd}&f=,,,`;
        const apiRes = await fetch(apiUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
          },
          signal: AbortSignal.timeout(8000)
        });
        const data = await apiRes.json();
        for (const item of (data.results || [])) {
          if (item.image && (item.image.includes('.jpg') || item.image.includes('.jpeg') || item.image.includes('.png') || item.image.includes('.webp'))) {
            if (!candidateUrls.includes(item.image)) candidateUrls.push(item.image);
          }
        }
      }
    } catch (e) {
      console.warn(`Aviso en búsqueda DDG para "${q}":`, e.message);
    }
  }

  // 2. Wikipedia / Wikimedia (Fotos oficiales en alta resolución)
  try {
    const mainPerson = celebrityName.split(/ y | and | with |,| & /i)[0].trim().replace(/\s+/g, '_');
    const wikiRes = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(mainPerson)}`, {
      headers: { 'User-Agent': 'RadarChismecito/1.0' },
      signal: AbortSignal.timeout(8000)
    });
    if (wikiRes.ok) {
      const data = await wikiRes.json();
      const direct = data.originalimage?.source || data.thumbnail?.source;
      if (direct && !candidateUrls.includes(direct)) {
        candidateUrls.unshift(direct.split('?')[0]); // Poner al inicio retrato oficial
      }
    }
  } catch (e) {}

  // Descargar y validar
  console.log(`🌐 Se encontraron ${candidateUrls.length} enlaces candidatos de prensa.`);
  for (let i = 0; i < candidateUrls.length; i++) {
    if (downloadedPaths.length >= maxCount) break;
    const url = candidateUrls[i];
    const dest = path.join(tempDir, `real_${celebrityName.replace(/[^a-zA-Z0-9]/g, '_')}_${downloadedPaths.length + 1}.jpg`);
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
        signal: AbortSignal.timeout(5000)
      });
      if (res.ok) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length > 25000) { // Al menos 25KB para buena resolución
          fs.writeFileSync(dest, buf);
          downloadedPaths.push(dest);
          console.log(`✅ [Foto Real ${downloadedPaths.length}/${maxCount}] Descargada (${(buf.length / 1024).toFixed(1)} KB) -> ${path.basename(dest)}`);
        }
      }
    } catch (err) {
      // Intentar con siguiente
    }
  }

  return downloadedPaths;
}

module.exports = {
  getRealCelebrityPhotos
};
