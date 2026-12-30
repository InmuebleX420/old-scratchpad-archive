/**
 * Generador de Miniaturas / Portadas Diarias para "Mi Zodiaco Hoy" (@mizodiacohoy)
 * Formato Oficial: 1080x1920 (9:16) con contenido principal en cuadrícula central 1:1
 * para lucir perfecto tanto en pantalla completa como en la cuadrícula de Instagram y TikTok.
 */

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

let ffmpegExecutable = process.env.FFMPEG_PATH;
if (!ffmpegExecutable) {
  const localTools = path.join(__dirname, '..', 'tools', 'ffmpeg-9.0.2-essentials_build', 'bin', 'ffmpeg.exe');
  if (fs.existsSync(localTools)) {
    ffmpegExecutable = localTools;
  } else {
    try {
      const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg');
      ffmpegExecutable = ffmpegInstaller.path;
    } catch (e) {
      ffmpegExecutable = 'ffmpeg';
    }
  }
}

const LOCAL_FONT_PATH = path.join(__dirname, 'assets', 'font_bold.ttf').replace(/\\/g, '/').replace(/:/g, '\\:');
const FONT_PATH = fs.existsSync(path.join(__dirname, 'assets', 'font_bold.ttf'))
  ? LOCAL_FONT_PATH
  : (process.platform === 'win32' ? 'C:/Windows/Fonts/segoeuib.ttf'.replace(/:/g, '\\:') : 'DejaVuSans-Bold');

function escapeFfmpegText(str) {
  if (!str) return '';
  return str
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '\u2019')
    .replace(/%/g, '\\%')
    .replace(/:/g, '\\:');
}

function generateDailyThumbnail(dateTitle, outputPath) {
  const bgImage = path.join(__dirname, 'assets', 'cosmic_bg_vertical.jpg');
  if (!fs.existsSync(bgImage)) throw new Error(`No se encontró el fondo: ${bgImage}`);

  // Asegurar que el directorio de salida existe
  const outDir = path.dirname(outputPath);
  if (!fs.existsSync(outDir)) fs.mkdirSync(outDir, { recursive: true });

  // Cuadrícula central 1:1 (Y: 420 a 1500)
  const filterParts = [
    `scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920`,

    // Tarjeta central mística
    `drawbox=x=70:y=480:w=940:h=960:color=black@0.85:t=fill`,
    `drawbox=x=70:y=480:w=940:h=960:color=#E5C07B@0.8:t=3`,
    `drawbox=x=70:y=480:w=12:h=960:color=#F5D061:t=fill`,

    // Header de Marca
    `drawtext=fontfile='${FONT_PATH}':text='✨ MI ZODIACO HOY ✨':fontsize=42:fontcolor=#E5C07B:x=(w-text_w)/2:y=560:shadowcolor=black@0.9:shadowx=2:shadowy=2`,
    
    // Título Principal
    `drawtext=fontfile='${FONT_PATH}':text='HORÓSCOPO DIARIO':fontsize=62:fontcolor=#F5D061:x=(w-text_w)/2:y=650:shadowcolor=black@0.9:shadowx=3:shadowy=3`,
    
    // Fecha del Día
    `drawtext=fontfile='${FONT_PATH}':text='${escapeFfmpegText(dateTitle.toUpperCase())}':fontsize=48:fontcolor=white:x=(w-text_w)/2:y=760:shadowcolor=black@0.9:shadowx=2:shadowy=2`,

    // Separador sutil
    `drawbox=x=160:y=850:w=760:h=3:color=#E5C07B@0.6:t=fill`,

    // Badges de contenido
    `drawtext=fontfile='${FONT_PATH}':text='PREDICCIONES PARA LOS 12 SIGNOS':fontsize=32:fontcolor=#00E5FF:x=(w-text_w)/2:y=910:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='AMOR • DINERO • SALUD • NÚMEROS':fontsize=28:fontcolor=#E0E0E0:x=(w-text_w)/2:y=975:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='💫 INCLUYE TU DECRETO CÓSMICO 💫':fontsize=30:fontcolor=#F5D061:x=(w-text_w)/2:y=1070:shadowcolor=black@0.8:shadowx=2:shadowy=2`,

    // Footer de la Tarjeta
    `drawtext=fontfile='${FONT_PATH}':text='DESCUBRE EL MENSAJE DE TU DESTINO':fontsize=30:fontcolor=white:x=(w-text_w)/2:y=1220:shadowcolor=black@0.8:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${FONT_PATH}':text='@mizodiacohoy • 06\\:00 AM CST':fontsize=26:fontcolor=#E5C07B:x=(w-text_w)/2:y=1320:shadowcolor=black@0.8:shadowx=2:shadowy=2`
  ];

  const args = [
    '-y',
    '-i', bgImage,
    '-filter_complex', `[0:v]${filterParts.join(',')}[v]`,
    '-map', '[v]',
    '-frames:v', '1',
    '-q:v', '2',
    outputPath
  ];

  console.log(`[Thumbnail] Generando miniatura oficial: ${outputPath}...`);
  const proc = spawnSync(ffmpegExecutable, args, { encoding: 'utf8' });
  if (proc.status !== 0) throw new Error(`Error en thumbnail: ${proc.stderr}`);

  console.log(`✅ Miniatura generada con éxito: ${outputPath}`);
  return outputPath;
}

if (require.main === module) {
  const pkgPath = path.join(__dirname, 'daily_sample_package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  const dest = path.join(__dirname, 'assets', 'miniatura_portada_diaria.jpg');
  generateDailyThumbnail(pkg.astralContent.dateTitle, dest);
}

module.exports = { generateDailyThumbnail };
