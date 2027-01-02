const fs = require('fs');
const http = require('http');
const path = require('path');
const { exec } = require('child_process');

const PORT = 42813;
const REDIRECT_URI = `http://127.0.0.1:${PORT}/oauth2callback`;
const ENV_PATH = path.join(__dirname, '..', '.env');

function loadEnvMap(filePath) {
  const entries = new Map();
  if (!fs.existsSync(filePath)) return entries;
  const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    const val = line.slice(eq + 1).trim();
    if (key) entries.set(key, val);
  }
  return entries;
}

function saveEnvVar(filePath, key, value) {
  const entries = loadEnvMap(filePath);
  entries.set(key, value);
  const content = Array.from(entries.entries())
    .map(([k, v]) => `${k}=${v}`)
    .join('\n') + '\n';
  fs.writeFileSync(filePath, content, { encoding: 'utf8' });
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function openBrowserBestEffort(url) {
  if (process.platform === 'win32') {
    exec(`start "" "${url}"`, () => {});
  } else if (process.platform === 'darwin') {
    exec(`open "${url}"`, () => {});
  } else {
    exec(`xdg-open "${url}"`, () => {});
  }
}

async function main() {
  const rawBrand = process.argv[2];
  if (!rawBrand) {
    console.error('Uso: node scripts/youtube-auth-helper.js <inmueblex|leadcracks>');
    process.exit(1);
  }

  const brand = rawBrand.trim().toUpperCase().replace(/[^A-Z0-9_]/g, '_');
  const envMap = loadEnvMap(ENV_PATH);
  const clientId = (process.env[`YOUTUBE_CLIENT_ID_${brand}`] || process.env.YOUTUBE_CLIENT_ID || envMap.get(`YOUTUBE_CLIENT_ID_${brand}`) || envMap.get('YOUTUBE_CLIENT_ID') || '').trim();
  const clientSecret = (process.env[`YOUTUBE_CLIENT_SECRET_${brand}`] || process.env.YOUTUBE_CLIENT_SECRET || envMap.get(`YOUTUBE_CLIENT_SECRET_${brand}`) || envMap.get('YOUTUBE_CLIENT_SECRET') || '').trim();

  if (!clientId || !clientSecret) {
    console.error('\n❌ Faltan YOUTUBE_CLIENT_ID y/o YOUTUBE_CLIENT_SECRET en tu archivo .env local.');
    console.error('Agrega estas dos líneas en .env (sin comillas) y vuelve a ejecutar este comando:');
    console.error('  YOUTUBE_CLIENT_ID=tu_client_id.apps.googleusercontent.com');
    console.error('  YOUTUBE_CLIENT_SECRET=tu_client_secret\n');
    console.error('Tip: en Google Cloud Console crea un cliente OAuth tipo "Desktop app" y pon la pantalla de consentimiento en "In Production" para que el refresh token no expire cada 7 días.');
    process.exit(1);
  }

  const scope = [
    'https://www.googleapis.com/auth/youtube.upload',
    'https://www.googleapis.com/auth/youtube.readonly'
  ].join(' ');

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
  authUrl.searchParams.set('client_id', clientId);
  authUrl.searchParams.set('redirect_uri', REDIRECT_URI);
  authUrl.searchParams.set('response_type', 'code');
  authUrl.searchParams.set('scope', scope);
  authUrl.searchParams.set('access_type', 'offline');
  authUrl.searchParams.set('prompt', 'consent');

  const finalAuthUrl = authUrl.toString();

  const server = http.createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);
      if (reqUrl.pathname !== '/oauth2callback') {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Ruta no válida. Esperando callback en /oauth2callback.');
        return;
      }

      const oauthError = reqUrl.searchParams.get('error');
      if (oauthError) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h2>Autorización cancelada</h2><p>${escapeHtml(oauthError)}</p>`);
        console.error(`\n❌ Autorización OAuth cancelada o rechazada: ${oauthError}`);
        server.close();
        process.exit(1);
      }

      const code = reqUrl.searchParams.get('code');
      if (!code) {
        res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end('<h2>Error</h2><p>No se recibió el código de autorización.</p>');
        return;
      }

      const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: REDIRECT_URI,
          grant_type: 'authorization_code'
        }).toString()
      });

      const tokenData = await tokenRes.json();
      if (!tokenRes.ok || !tokenData.refresh_token) {
        const errMsg = tokenData.error_description || tokenData.error || 'No se recibió refresh_token (asegúrate de aprobar con prompt=consent).';
        res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(`<h2>Error al intercambiar token</h2><p>${escapeHtml(errMsg)}</p>`);
        console.error(`\n❌ Error al obtener refresh_token: ${errMsg}`);
        server.close();
        process.exit(1);
      }

      let channelLabel = 'canal no identificado';
      let channelHandle = '';
      if (tokenData.access_token) {
        try {
          const chRes = await fetch('https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true', {
            headers: { 'Authorization': `Bearer ${tokenData.access_token}` }
          });
          if (chRes.ok) {
            const chData = await chRes.json();
            const item = (chData.items || [])[0];
            if (item && item.snippet) {
              channelLabel = item.snippet.title || channelLabel;
              channelHandle = item.snippet.customUrl || '';
            }
          }
        } catch (e) {
          // Non-fatal: refresh token is already obtained
        }
      }

      const targetEnvVar = `YOUTUBE_REFRESH_TOKEN_${brand}`;
      saveEnvVar(ENV_PATH, targetEnvVar, tokenData.refresh_token);

      const displayChannel = channelHandle ? `${channelLabel} (${channelHandle})` : channelLabel;
      console.log(`\n✅ Conexión completada para ${brand}`);
      console.log(`   Canal conectado: ${displayChannel}`);
      console.log(`   Guardado en .env: ${targetEnvVar} (longitud=${tokenData.refresh_token.length})`);
      console.log('   Nota de seguridad: el token NO se imprime en consola.\n');

      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(
        `<!doctype html><html lang="es"><body style="font-family:system-ui,sans-serif;max-width:560px;margin:60px auto;padding:24px;border:1px solid #ddd;border-radius:12px;">` +
        `<h2>✅ YouTube conectado para ${escapeHtml(brand)}</h2>` +
        `<p><strong>Canal:</strong> ${escapeHtml(displayChannel)}</p>` +
        `<p>Se guardó <code>${escapeHtml(targetEnvVar)}</code> en tu archivo <code>.env</code> local.</p>` +
        `<p>Ya puedes cerrar esta pestaña y volver a la terminal.</p>` +
        `</body></html>`
      );

      setTimeout(() => {
        server.close(() => process.exit(0));
      }, 400);
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h2>Error interno</h2><p>${escapeHtml(err.message)}</p>`);
      console.error(`\n❌ Error en callback OAuth: ${err.message}`);
      server.close(() => process.exit(1));
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n🔐 Autorización OAuth de YouTube para: ${brand}`);
    console.log(`Escuchando callback en: ${REDIRECT_URI}`);
    console.log('\nAbre este enlace en tu navegador y selecciona la cuenta/canal de YouTube correcto:');
    console.log(`\n${finalAuthUrl}\n`);
    openBrowserBestEffort(finalAuthUrl);
  });
}

main().catch(err => {
  console.error('❌ Fatal:', err.message);
  process.exit(1);
});
