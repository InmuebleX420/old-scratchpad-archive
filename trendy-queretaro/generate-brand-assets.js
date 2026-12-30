const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

function getSystemFont() {
  const candidates = [
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arialbd.ttf',
    'C:/Windows/Fonts/calibrib.ttf',
    '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) {
      return c.replace(/\\/g, '/').replace(/:/g, '\\:');
    }
  }
  return 'arial';
}

const fontPath = getSystemFont();
const brandDir = path.join(__dirname, 'assets', 'brand');
if (!fs.existsSync(brandDir)) fs.mkdirSync(brandDir, { recursive: true });

const escapePath = p => p.replace(/\\/g, '/').replace(/:/g, '\\:');

/**
 * 1. Genera la Portada de Facebook (1640x924)
 * Zona segura central: 1200x620 para perfecta visualización en móvil y PC
 */
function renderFacebookCover() {
  console.log('[Brand] Generando Portada de Facebook (1640x924)...');
  const bgRaw = path.join(brandDir, 'cover_bg_raw.jpg');
  const outputPath = path.join(brandDir, 'facebook_cover.jpg');

  // Archivos de texto temporales
  const txtBadge = path.join(brandDir, 'c_badge.txt');
  const txtTitle1 = path.join(brandDir, 'c_title1.txt');
  const txtTitle2 = path.join(brandDir, 'c_title2.txt');
  const txtTagline = path.join(brandDir, 'c_tagline.txt');
  const txtPillar1 = path.join(brandDir, 'c_p1.txt');
  const txtPillar2 = path.join(brandDir, 'c_p2.txt');
  const txtPillar3 = path.join(brandDir, 'c_p3.txt');
  const txtFooter = path.join(brandDir, 'c_footer.txt');

  fs.writeFileSync(txtBadge, '🔴 MEDIO DIGITAL HIPERLOCAL • QUERÉTARO', 'utf8');
  fs.writeFileSync(txtTitle1, 'TRENDY', 'utf8');
  fs.writeFileSync(txtTitle2, 'QUERÉTARO', 'utf8');
  fs.writeFileSync(txtTagline, 'Lo que es tendencia en el estado en tiempo real', 'utf8');
  fs.writeFileSync(txtPillar1, '🚗 08:30 AM  Vialidades & Clima', 'utf8');
  fs.writeFileSync(txtPillar2, '🔥 01:30 PM  Tendencia Estatal & Negocios', 'utf8');
  fs.writeFileSync(txtPillar3, '🍷 07:00 PM  Querétaro de Noche & Agenda', 'utf8');
  fs.writeFileSync(txtFooter, '📍 Síguenos @trendyqueretaro  |  Tu pulso local 24/7', 'utf8');

  // Filtros FFmpeg:
  // 1. Escalar imagen de fondo a 1640x924
  // 2. Degradado lateral izquierdo profundo (de oscuro a transparente a la derecha) para destacar tipografía
  // 3. Bloques de branding, badges, pilares de publicación y pie de redes
  const vf = [
    `scale=1640:924:force_original_aspect_ratio=increase,crop=1640:924`,
    // Viñeta y panel lateral oscuro izquierdo
    `drawbox=x=0:y=0:w=1080:h=924:color=black@0.78:t=fill`,
    `drawbox=x=1080:y=0:w=560:h=924:color=black@0.35:t=fill`,
    // Línea de acento vino vertical
    `drawbox=x=100:y=200:w=6:h=520:color=#800020@1.0:t=fill`,
    // Badge superior
    `drawbox=x=130:y=200:w=580:h=46:color=#800020@0.95:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtBadge)}':fontcolor=white:fontsize=22:x=150:y=212`,
    // Título Principal
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTitle1)}':fontcolor=white:fontsize=82:x=130:y=270`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTitle2)}':fontcolor=#F5C518:fontsize=82:x=130:y=360`,
    // Tagline
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTagline)}':fontcolor=#E5E5E5:fontsize=28:x=130:y=470`,
    // Separador
    `drawbox=x=130:y=520:w=750:h=2:color=white@0.25:t=fill`,
    // Pilares informativos diarios
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtPillar1)}':fontcolor=white@0.95:fontsize=24:x=130:y=545`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtPillar2)}':fontcolor=white@0.95:fontsize=24:x=130:y=590`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtPillar3)}':fontcolor=white@0.95:fontsize=24:x=130:y=635`,
    // Footer con redes
    `drawbox=x=130:y=685:w=640:h=42:color=white@0.12:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtFooter)}':fontcolor=#F5C518:fontsize=22:x=145:y=696`
  ].join(',');

  const cmd = `"${getFfmpegBin()}" -y -i "${bgRaw}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  console.log(`✅ [Brand] Portada de Facebook creada -> ${outputPath}`);
  return outputPath;
}

/**
 * 2. Genera la Foto de Perfil (1080x1080)
 * Diseñada específicamente para máscara circular en Facebook e Instagram
 */
function renderFacebookProfile() {
  console.log('[Brand] Generando Foto de Perfil (1080x1080)...');
  const bgRaw = path.join(brandDir, 'profile_bg_raw.jpg');
  const outputPath = path.join(brandDir, 'facebook_profile.jpg');

  const txtBadge = path.join(brandDir, 'p_badge.txt');
  const txtTitle1 = path.join(brandDir, 'p_title1.txt');
  const txtTitle2 = path.join(brandDir, 'p_title2.txt');
  const txtSub = path.join(brandDir, 'p_sub.txt');
  const txtTag = path.join(brandDir, 'p_tag.txt');

  fs.writeFileSync(txtBadge, '🔴 EN VIVO', 'utf8');
  fs.writeFileSync(txtTitle1, 'TRENDY', 'utf8');
  fs.writeFileSync(txtTitle2, 'QUERÉTARO', 'utf8');
  fs.writeFileSync(txtSub, 'MEDIO DIGITAL', 'utf8');
  fs.writeFileSync(txtTag, '📍 QRO • 24/7', 'utf8');

  // Filtros FFmpeg para Foto de Perfil:
  // - Escalar a 1080x1080
  // - Círculo concéntrico de acento vino/dorado
  // - Tipografía centrada de máximo impacto
  const vf = [
    `scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080`,
    // Capa de viñeta oscura para contraste
    `drawbox=x=0:y=0:w=1080:h=1080:color=black@0.65:t=fill`,
    // Marco exterior que encaja en la máscara circular de Facebook
    `drawbox=x=120:y=120:w=840:h=840:color=#800020@0.90:t=8`,
    // Badge superior "EN VIVO"
    `drawbox=x=420:y=240:w=240:h=50:color=#800020@1.0:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtBadge)}':fontcolor=white:fontsize=24:x=(w-tw)/2:y=253`,
    // Marca principal
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTitle1)}':fontcolor=white:fontsize=100:x=(w-tw)/2:y=350`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTitle2)}':fontcolor=#F5C518:fontsize=76:x=(w-tw)/2:y=475`,
    // Barra de acento
    `drawbox=x=340:y=590:w=400:h=4:color=#800020@1.0:t=fill`,
    // Subtítulo
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtSub)}':fontcolor=#E0E0E0:fontsize=32:x=(w-tw)/2:y=620`,
    // Ubicación y horario
    `drawbox=x=380:y=710:w=320:h=48:color=white@0.12:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtTag)}':fontcolor=#F5C518:fontsize=24:x=(w-tw)/2:y=722`
  ].join(',');

  const cmd = `"${getFfmpegBin()}" -y -i "${bgRaw}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  console.log(`✅ [Brand] Foto de Perfil creada -> ${outputPath}`);
  return outputPath;
}

/**
 * 3. Variante Monograma TQ para Perfil (1080x1080)
 */
function renderFacebookProfileMonogram() {
  console.log('[Brand] Generando Variante Monograma TQ (1080x1080)...');
  const bgRaw = path.join(brandDir, 'profile_bg_raw.jpg');
  const outputPath = path.join(brandDir, 'facebook_profile_monogram.jpg');

  const txtMonogram = path.join(brandDir, 'pm_mono.txt');
  const txtBrand = path.join(brandDir, 'pm_brand.txt');
  const txtDot = path.join(brandDir, 'pm_dot.txt');

  fs.writeFileSync(txtMonogram, 'TQ', 'utf8');
  fs.writeFileSync(txtBrand, 'TRENDY QUERÉTARO', 'utf8');
  fs.writeFileSync(txtDot, '🔴 NOTICIAS AL MOMENTO', 'utf8');

  const vf = [
    `scale=1080:1080:force_original_aspect_ratio=increase,crop=1080:1080`,
    `drawbox=x=0:y=0:w=1080:h=1080:color=black@0.72:t=fill`,
    // Marco estilizado de acento vino
    `drawbox=x=110:y=110:w=860:h=860:color=#800020@0.95:t=10`,
    // Monograma gigante TQ
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtMonogram)}':fontcolor=#F5C518:fontsize=260:x=(w-tw)/2:y=270`,
    // Separador
    `drawbox=x=280:y=590:w=520:h=4:color=white@0.4:t=fill`,
    // Nombre completo
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtBrand)}':fontcolor=white:fontsize=48:x=(w-tw)/2:y=625`,
    // Badge inferior
    `drawbox=x=320:y=720:w=440:h=50:color=#800020@1.0:t=fill`,
    `drawtext=fontfile='${fontPath}':textfile='${escapePath(txtDot)}':fontcolor=white:fontsize=22:x=(w-tw)/2:y=733`
  ].join(',');

  const cmd = `"${getFfmpegBin()}" -y -i "${bgRaw}" -vf "${vf}" -frames:v 1 -q:v 2 "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  console.log(`✅ [Brand] Variante Monograma creada -> ${outputPath}`);
  return outputPath;
}

function main() {
  console.log('========================================================');
  console.log('🎨 TRENDY QUERÉTARO - GENERADOR DE ASSETS DE MARCA');
  console.log('========================================================\n');

  renderFacebookCover();
  renderFacebookProfile();
  renderFacebookProfileMonogram();

  console.log('\n🎉 ¡TODOS LOS ASSETS DE IDENTIDAD GRÁFICA GENERADOS!');
}

main();
