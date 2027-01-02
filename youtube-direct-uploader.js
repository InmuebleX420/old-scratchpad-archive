const fs = require('fs');
const path = require('path');

function readLocalEnvFallback() {
  const map = {};
  const candidates = [
    path.join(process.cwd(), '.env'),
    path.join(__dirname, '.env')
  ];
  for (const envPath of candidates) {
    if (!fs.existsSync(envPath)) continue;
    const raw = fs.readFileSync(envPath, 'utf8').replace(/^\uFEFF/, '');
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      const val = line.slice(eq + 1).trim();
      if (key && !(key in map)) {
        map[key] = val;
      }
    }
    break;
  }
  return map;
}

function getEnvValue(keys, localEnv) {
  for (const key of keys) {
    const val = process.env[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  for (const key of keys) {
    const val = localEnv[key];
    if (typeof val === 'string' && val.trim()) return val.trim();
  }
  return '';
}

function getYouTubeCredentials(brandKey) {
  const brand = String(brandKey || '').trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const localEnv = readLocalEnvFallback();
  return {
    brand,
    clientId: getEnvValue([`YOUTUBE_CLIENT_ID_${brand}`, 'YOUTUBE_CLIENT_ID'], localEnv),
    clientSecret: getEnvValue([`YOUTUBE_CLIENT_SECRET_${brand}`, 'YOUTUBE_CLIENT_SECRET'], localEnv),
    refreshToken: getEnvValue([`YOUTUBE_REFRESH_TOKEN_${brand}`], localEnv)
  };
}

function isYouTubeDirectConfigured(brandKey) {
  const creds = getYouTubeCredentials(brandKey);
  return Boolean(creds.clientId && creds.clientSecret && creds.refreshToken);
}

function sanitizeYouTubeTitle(rawTitle, suffix = '') {
  const cleanSuffix = String(suffix || '')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  const cleanBase = String(rawTitle || 'Video')
    .replace(/[<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleanSuffix) {
    return (cleanBase || 'Video').slice(0, 100).trim();
  }

  const combined = cleanBase.toLowerCase().includes(cleanSuffix.toLowerCase())
    ? cleanBase
    : `${cleanBase} ${cleanSuffix}`;

  if (combined.length <= 100) return combined;

  const maxBaseLen = 100 - cleanSuffix.length - 1;
  if (maxBaseLen <= 1) {
    return cleanSuffix.slice(0, 100).trim();
  }
  const truncated = cleanBase.slice(0, maxBaseLen).trim().replace(/[|,;\-:]+$/, '').trim();
  return `${truncated} ${cleanSuffix}`.slice(0, 100).trim();
}

function buildYouTubeMetadata({
  title,
  description = '',
  tags = [],
  categoryId = '22',
  publishAt,
  madeForKids = false,
  suffix = ''
}) {
  const safeTitle = sanitizeYouTubeTitle(title, suffix);
  const safeDescription = String(description || '')
    .replace(/[<>]/g, '')
    .slice(0, 5000);
  const safeTags = Array.isArray(tags)
    ? tags.map(t => String(t || '').replace(/[<>]/g, '').trim()).filter(Boolean).slice(0, 15)
    : [];

  let scheduledIso = null;
  if (publishAt) {
    const ms = Date.parse(publishAt);
    if (!Number.isNaN(ms) && ms >= Date.now() + 2 * 60 * 1000) {
      scheduledIso = new Date(ms).toISOString();
    }
  }

  const status = {
    privacyStatus: scheduledIso ? 'private' : 'public',
    selfDeclaredMadeForKids: Boolean(madeForKids),
    hasPaidProductPlacement: false,
    embeddable: true
  };
  if (scheduledIso) {
    status.publishAt = scheduledIso;
  }

  return {
    snippet: {
      title: safeTitle,
      description: safeDescription,
      tags: safeTags,
      categoryId: String(categoryId || '22'),
      defaultLanguage: 'es',
      defaultAudioLanguage: 'es'
    },
    status
  };
}

async function getAccessToken({ clientId, clientSecret, refreshToken }) {
  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token'
  });

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString()
  });

  const text = await res.text();
  let data = {};
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new Error(`OAuth2 respuesta no JSON (HTTP ${res.status}): ${text.slice(0, 200)}`);
  }

  if (!res.ok || !data.access_token) {
    if (data.error === 'invalid_grant') {
      throw new Error(
        'Token de YouTube expirado o revocado (invalid_grant). Regenera YOUTUBE_REFRESH_TOKEN con: node scripts/youtube-auth-helper.js <marca> y verifica que la pantalla de consentimiento OAuth esté en modo "In Production".'
      );
    }
    throw new Error(`Error OAuth2 al obtener access_token (HTTP ${res.status}): ${data.error_description || data.error || text.slice(0, 200)}`);
  }

  return data.access_token;
}

async function loadVideoBuffer({ videoPath, videoUrl }) {
  if (videoPath && fs.existsSync(videoPath)) {
    return fs.readFileSync(videoPath);
  }
  if (!videoUrl) {
    throw new Error('Se requiere videoPath existente o videoUrl para subir a YouTube Data API v3.');
  }
  const res = await fetch(videoUrl);
  if (!res.ok) {
    throw new Error(`No se pudo descargar el video desde URL (HTTP ${res.status}): ${videoUrl}`);
  }
  const arr = await res.arrayBuffer();
  return Buffer.from(arr);
}

async function uploadYouTubeShort({
  brandKey,
  videoPath,
  videoUrl,
  title,
  description = '',
  tags = [],
  categoryId = '22',
  publishAt,
  madeForKids = false
}) {
  const creds = getYouTubeCredentials(brandKey);
  if (!creds.clientId || !creds.clientSecret || !creds.refreshToken) {
    throw new Error(
      `Faltan credenciales de YouTube Direct API para ${creds.brand} (YOUTUBE_CLIENT_ID / YOUTUBE_CLIENT_SECRET / YOUTUBE_REFRESH_TOKEN_${creds.brand}).`
    );
  }

  const videoBuffer = await loadVideoBuffer({ videoPath, videoUrl });
  if (!videoBuffer || videoBuffer.length === 0) {
    throw new Error('El archivo MP4 está vacío; abortando subida a YouTube.');
  }

  const accessToken = await getAccessToken(creds);
  const metadata = buildYouTubeMetadata({
    title,
    description,
    tags,
    categoryId,
    publishAt,
    madeForKids
  });

  const initUrl = 'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status';
  const initRes = await fetch(initUrl, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Type': 'application/json; charset=UTF-8',
      'X-Upload-Content-Length': String(videoBuffer.length),
      'X-Upload-Content-Type': 'video/mp4'
    },
    body: JSON.stringify(metadata)
  });

  const initText = await initRes.text();
  if (!initRes.ok) {
    throw new Error(`Error al iniciar subida resumable en YouTube (HTTP ${initRes.status}): ${initText.slice(0, 400)}`);
  }

  const uploadLocation = initRes.headers.get('location');
  if (!uploadLocation) {
    throw new Error('YouTube API no devolvió cabecera Location para la subida resumable.');
  }

  const uploadRes = await fetch(uploadLocation, {
    method: 'PUT',
    headers: {
      'Authorization': `Bearer ${accessToken}`,
      'Content-Length': String(videoBuffer.length),
      'Content-Type': 'video/mp4'
    },
    body: videoBuffer
  });

  const uploadText = await uploadRes.text();
  let uploadData = {};
  try {
    uploadData = JSON.parse(uploadText);
  } catch (e) {
    throw new Error(`Respuesta no JSON tras subir video a YouTube (HTTP ${uploadRes.status}): ${uploadText.slice(0, 300)}`);
  }

  if (!uploadRes.ok || !uploadData.id) {
    throw new Error(`Error al subir MP4 a YouTube (HTTP ${uploadRes.status}): ${uploadText.slice(0, 400)}`);
  }

  return {
    id: uploadData.id,
    url: `https://youtube.com/shorts/${uploadData.id}`,
    privacyStatus: metadata.status.privacyStatus,
    publishAt: metadata.status.publishAt || null
  };
}

module.exports = {
  getYouTubeCredentials,
  isYouTubeDirectConfigured,
  sanitizeYouTubeTitle,
  buildYouTubeMetadata,
  getAccessToken,
  uploadYouTubeShort
};
