const fs = require('fs');
const path = require('path');

/**
 * Busca fotos reales en Wikimedia Commons (Alta resolución, Creative Commons)
 */
async function searchWikimediaPhotos(query, maxCount = 6) {
  const urls = [];
  try {
    const cleanQuery = query.replace(/[^\w\s\u00C0-\u017F]/gi, ' ').trim();
    const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=${maxCount * 2}&prop=imageinfo&iiprop=url|size&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': 'TrendyQueretaro/1.0 (info@trendyqueretaro.mx)' } });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data.query?.pages || {});
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        if (info && info.url && info.size > 40000) {
          const u = info.url.toLowerCase();
          if (u.endsWith('.jpg') || u.endsWith('.jpeg') || u.endsWith('.png') || u.includes('.jpg?') || u.includes('.jpeg?') || u.includes('.png?')) {
            urls.push(info.url);
            if (urls.length >= maxCount) break;
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[RealPhotos] Aviso en búsqueda Wikimedia ("${query}"):`, err.message);
  }
  return urls;
}

/**
 * Busca imágenes oficiales de artículos de Wikipedia
 */
async function searchWikipediaPhotos(query, maxCount = 4) {
  const urls = [];
  try {
    const cleanQuery = query.replace(/[^\w\s\u00C0-\u017F]/gi, ' ').trim();
    const url = `https://es.wikipedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(cleanQuery)}&gsrlimit=6&prop=pageimages&piprop=original&format=json`;
    const res = await fetch(url, { headers: { 'User-Agent': 'TrendyQueretaro/1.0 (info@trendyqueretaro.mx)' } });
    if (res.ok) {
      const data = await res.json();
      const pages = Object.values(data.query?.pages || {});
      for (const p of pages) {
        if (p.original?.source) {
          const u = p.original.source;
          const uLower = u.toLowerCase();
          if (uLower.endsWith('.jpg') || uLower.endsWith('.jpeg') || uLower.endsWith('.png') || uLower.includes('.jpg?') || uLower.includes('.jpeg?')) {
            urls.push(u);
            if (urls.length >= maxCount) break;
          }
        }
      }
    }
  } catch (err) {
    console.warn(`[RealPhotos] Aviso en búsqueda Wikipedia ("${query}"):`, err.message);
  }
  return urls;
}

/**
 * Busca fotos auténticas de usuarios en Flickr
 */
async function searchFlickrPhotos(tag, maxCount = 6) {
  const urls = [];
  try {
    const cleanTag = tag.replace(/\s+/g, ',').toLowerCase();
    const url = `https://www.flickr.com/services/feeds/photos_public.gne?tags=${encodeURIComponent(cleanTag)}&format=json&nojsoncallback=1`;
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
    if (res.ok) {
      const data = await res.json();
      for (const item of (data.items || [])) {
        if (item.media?.m) {
          const largeUrl = item.media.m.replace('_m.jpg', '_b.jpg');
          urls.push(largeUrl);
          if (urls.length >= maxCount) break;
        }
      }
    }
  } catch (err) {
    console.warn(`[RealPhotos] Aviso en búsqueda Flickr ("${tag}"):`, err.message);
  }
  return urls;
}

/**
 * Descarga una imagen comprobando que no esté rota y tenga un tamaño adecuado (> 35KB)
 */
async function downloadImageToFile(url, destPath) {
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      },
      signal: AbortSignal.timeout(9000)
    });
    if (!res.ok) return false;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.length >= 35000) {
      fs.writeFileSync(destPath, buf);
      return true;
    }
  } catch (e) {
    // Error al descargar
  }
  return false;
}

/**
 * Busca y descarga la mejor fotografía REAL de internet disponible para una consulta
 */
async function getRealPhotoForQuery(query, destPath) {
  console.log(`[RealPhotos] Buscando fotografía real en internet para: "${query}"...`);
  
  // 1. Probar en Wikimedia Commons
  const wikiUrls = await searchWikimediaPhotos(query, 5);
  for (const u of wikiUrls) {
    const ok = await downloadImageToFile(u, destPath);
    if (ok) {
      const sizeKb = (fs.statSync(destPath).size / 1024).toFixed(1);
      console.log(`✅ [RealPhotos] Foto real descargada de Wikimedia (${sizeKb} KB) -> ${path.basename(destPath)}`);
      return destPath;
    }
  }

  // 2. Probar en Wikipedia Artículos Oficiales
  const wpUrls = await searchWikipediaPhotos(query, 4);
  for (const u of wpUrls) {
    const ok = await downloadImageToFile(u, destPath);
    if (ok) {
      const sizeKb = (fs.statSync(destPath).size / 1024).toFixed(1);
      console.log(`✅ [RealPhotos] Foto real descargada de Wikipedia (${sizeKb} KB) -> ${path.basename(destPath)}`);
      return destPath;
    }
  }

  // 3. Probar en Flickr
  const tagQuery = query.includes('queretaro') ? query : `${query} queretaro`;
  const flickrUrls = await searchFlickrPhotos(tagQuery, 5);
  for (const u of flickrUrls) {
    const ok = await downloadImageToFile(u, destPath);
    if (ok) {
      const sizeKb = (fs.statSync(destPath).size / 1024).toFixed(1);
      console.log(`✅ [RealPhotos] Foto real descargada de Flickr (${sizeKb} KB) -> ${path.basename(destPath)}`);
      return destPath;
    }
  }

  return null;
}

module.exports = {
  getRealPhotoForQuery,
  searchWikimediaPhotos,
  searchWikipediaPhotos,
  searchFlickrPhotos
};
