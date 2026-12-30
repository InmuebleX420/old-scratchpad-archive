const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
let ffmpeg = { path: 'ffmpeg' };
try {
  ffmpeg = require('@ffmpeg-installer/ffmpeg');
} catch (e) {}
const { uploadToPublicCDN } = require('./pipeline-utils');
const {
  loadStylesCatalog,
  generateArchitecturePostImage,
  validateCopyNoForbiddenTerms
} = require('./estilos_arquitectura_engine');

function getFfmpegBin() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  return ffmpeg.path || 'ffmpeg';
}

function getFonts() {
  const pick = (candidates) => {
    for (const c of candidates) {
      if (fs.existsSync(c)) return c.replace(/\\/g, '/').replace(/:/g, '\\:');
    }
    return 'Arial';
  };
  return {
    bold: pick([
      '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',
      'C:/Windows/Fonts/segoeuib.ttf',
      'C:/Windows/Fonts/arialbd.ttf'
    ]),
    reg: pick([
      '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf',
      'C:/Windows/Fonts/segoeui.ttf',
      'C:/Windows/Fonts/arial.ttf'
    ]),
    serifIt: pick([
      '/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf',
      '/usr/share/fonts/truetype/liberation/LiberationSerif-Italic.ttf',
      'C:/Windows/Fonts/georgiai.ttf',
      'C:/Windows/Fonts/segoeuib.ttf'
    ])
  };
}

function renderSlide(inputPath, outputPath, filters) {
  const vf = [
    'scale=1080:1350:force_original_aspect_ratio=increase:flags=lanczos',
    'crop=1080:1350',
    ...filters
  ].join(',');
  const r = spawnSync(getFfmpegBin(), ['-y', '-i', inputPath, '-vf', vf, '-q:v', '2', outputPath], { encoding: 'utf8' });
  if (r.status !== 0) {
    throw new Error(`FFmpeg carousel render error (${path.basename(outputPath)}): ${r.stderr}`);
  }
  return outputPath;
}

function getFallbackImagesForStyle(styleId) {
  const stylesDir = path.join(__dirname, 'assets', 'estilos_arquitectura');
  const pilaresDir = path.join(__dirname, 'assets', 'pilares');
  const primary = path.join(stylesDir, `${styleId}.jpg`);
  const pool = [
    primary,
    path.join(pilaresDir, 'cp_01_app_clientes_1.jpg'),
    path.join(pilaresDir, 'cp_02_cotizador_segundos_3.jpg'),
    path.join(pilaresDir, 'cp_04_tecnologia_vr_ia_3.jpg'),
    path.join(pilaresDir, 'am_02_honestidad_tecnica_2.jpg'),
    path.join(__dirname, 'assets', 'slide1_fachada.jpg'),
    path.join(__dirname, 'assets', 'slide2_interior.jpg')
  ].filter(p => fs.existsSync(p));
  return pool;
}

function buildSlideFilters(styleId, slideIdx, fonts) {
  const ctaFooter = [
    `drawbox=x=60:y=1040:w=960:h=245:color=#141416@0.92:t=fill`,
    `drawbox=x=60:y=1040:w=960:h=245:color=#F5A623@0.92:t=3`,
    `drawtext=fontfile='${fonts.bold}':text='Cotiza tu proyecto de construcción en un minuto':expansion=none:fontsize=35:fontcolor=#F5A623:x=(w-text_w)/2:y=1078`,
    `drawtext=fontfile='${fonts.bold}':text='inmueblex.com.mx/construccion':expansion=none:fontsize=40:fontcolor=white:x=(w-text_w)/2:y=1142`,
    `drawtext=fontfile='${fonts.reg}':text='WhatsApp\\: 442 376 4776  |  @inmueblex4':expansion=none:fontsize=28:fontcolor=#D6D3CD:x=(w-text_w)/2:y=1215`
  ];

  const brandMark = `drawtext=fontfile='${fonts.reg}':text='• INMUEBLEX':expansion=none:fontsize=24:fontcolor=white@0.9:x=w-text_w-48:y=42:shadowcolor=black@0.6:shadowx=2:shadowy=2`;

  if (styleId === 'tablet_portal_obra') {
    if (slideIdx === 0) {
      return [
        brandMark,
        `drawtext=fontfile='${fonts.reg}':text='Lo que':expansion=none:fontsize=54:fontcolor=white:x=185:y=190:shadowcolor=black@0.55:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${fonts.bold}':text='sintieron al ver':expansion=none:fontsize=60:fontcolor=white:x=185:y=252:shadowcolor=black@0.55:shadowx=2:shadowy=2`,
        `drawtext=fontfile='${fonts.serifIt}':text='resultado':expansion=none:fontsize=124:fontcolor=white:x=(w-text_w)/2:y=312:shadowcolor=black@0.6:shadowx=3:shadowy=3`,
        `drawbox=x=580:y=920:w=430:h=190:color=#241D17@0.95:t=fill`,
        `drawbox=x=580:y=920:w=430:h=190:color=#D4AF37@0.5:t=2`,
        `drawtext=fontfile='${fonts.bold}':text='Construcción':expansion=none:fontsize=36:fontcolor=white:x=612:y=952`,
        `drawtext=fontfile='${fonts.reg}':text='residencial completa':expansion=none:fontsize=32:fontcolor=#F5F2EB:x=612:y=998`,
        `drawtext=fontfile='${fonts.reg}':text='en Querétaro':expansion=none:fontsize=32:fontcolor=#D4AF37:x=612:y=1042`
      ];
    }
    if (slideIdx === 1) {
      return [
        brandMark,
        `drawbox=x=70:y=920:w=940:h=240:color=#241D17@0.92:t=fill`,
        `drawtext=fontfile='${fonts.bold}':text='Bitácora digital en tiempo real':expansion=none:fontsize=44:fontcolor=white:x=110:y=965`,
        `drawtext=fontfile='${fonts.reg}':text='Supervisión semanal en obra desde tu celular':expansion=none:fontsize=32:fontcolor=#E8E2D6:x=110:y=1030`,
        `drawtext=fontfile='${fonts.reg}':text='Certeza técnica en Querétaro, Zibatá y Juriquilla':expansion=none:fontsize=28:fontcolor=#D4AF37:x=110:y=1088`
      ];
    }
    if (slideIdx === 2) {
      return [
        brandMark,
        `drawbox=x=70:y=920:w=940:h=240:color=#241D17@0.92:t=fill`,
        `drawtext=fontfile='${fonts.bold}':text='Precios claros por m² con IVA':expansion=none:fontsize=44:fontcolor=white:x=110:y=965`,
        `drawtext=fontfile='${fonts.reg}':text='Contrato a precio alzado sin sobrecostos ocultos':expansion=none:fontsize=32:fontcolor=#E8E2D6:x=110:y=1030`,
        `drawtext=fontfile='${fonts.reg}':text='Obra Gris, Básico, Residencial y Luxury':expansion=none:fontsize=28:fontcolor=#D4AF37:x=110:y=1088`
      ];
    }
    return [brandMark, ...ctaFooter];
  }

  if (styleId === 'chat_social_proof') {
    if (slideIdx === 0) {
      return [
        brandMark,
        `drawbox=x=260:y=940:w=740:h=112:color=white@0.96:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='Mi familia amó la sala, no quieren':expansion=none:fontsize=31:fontcolor=#111111:x=292:y=962`,
        `drawtext=fontfile='${fonts.reg}':text='moverse de ahí':expansion=none:fontsize=31:fontcolor=#111111:x=292:y=1002`,
        `drawbox=x=380:y=1080:w=620:h=112:color=#2B2B2E@0.95:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='Ese es el objetivo de cada proyecto':expansion=none:fontsize=30:fontcolor=white:x=412:y=1102`,
        `drawtext=fontfile='${fonts.reg}':text='que construimos en InmuebleX':expansion=none:fontsize=30:fontcolor=white:x=412:y=1142`
      ];
    }
    if (slideIdx === 1) {
      return [
        brandMark,
        `drawbox=x=220:y=940:w=780:h=112:color=white@0.96:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='¿El precio por m² incluye planos y DRO?':expansion=none:fontsize=31:fontcolor=#111111:x=252:y=978`,
        `drawbox=x=290:y=1080:w=710:h=112:color=#2B2B2E@0.95:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='Sí, todo por escrito a precio alzado y':expansion=none:fontsize=30:fontcolor=white:x=322:y=1102`,
        `drawtext=fontfile='${fonts.reg}':text='supervisión técnica desde el día uno':expansion=none:fontsize=30:fontcolor=white:x=322:y=1142`
      ];
    }
    if (slideIdx === 2) {
      return [
        brandMark,
        `drawbox=x=240:y=940:w=760:h=112:color=white@0.96:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='Vivimos fuera de Querétaro, ¿cómo vemos':expansion=none:fontsize=30:fontcolor=#111111:x=272:y=962`,
        `drawtext=fontfile='${fonts.reg}':text='el avance de nuestra casa?':expansion=none:fontsize=30:fontcolor=#111111:x=272:y=1002`,
        `drawbox=x=300:y=1080:w=700:h=112:color=#2B2B2E@0.95:t=fill`,
        `drawtext=fontfile='${fonts.reg}':text='Con nuestra App de clientes y recorridos':expansion=none:fontsize=30:fontcolor=white:x=332:y=1102`,
        `drawtext=fontfile='${fonts.reg}':text='en Realidad Virtual antes de construir':expansion=none:fontsize=30:fontcolor=white:x=332:y=1142`
      ];
    }
    return [brandMark, ...ctaFooter];
  }

  if (styleId === 'split_loading_progreso') {
    const pct = slideIdx === 0 ? '50%' : slideIdx === 1 ? '75%' : slideIdx === 2 ? '90%' : '100%';
    const sub = slideIdx === 0
      ? 'Obra negra hacia acabados con control técnico'
      : slideIdx === 1
      ? 'Instalaciones, carpintería y control de calidad'
      : slideIdx === 2
      ? 'Acabados residenciales e iluminación arquitectónica'
      : 'Proyecto terminado a precio alzado en Querétaro';
    const base = [
      brandMark,
      `drawbox=x=0:y=460:w=1080:h=260:color=black@0.32:t=fill`,
      `drawtext=fontfile='${fonts.bold}':text='LOADING...':expansion=none:fontsize=94:fontcolor=white:x=(w-text_w)/2:y=495:shadowcolor=black@0.7:shadowx=4:shadowy=4`,
      `drawtext=fontfile='${fonts.bold}':text='${pct}':expansion=none:fontsize=104:fontcolor=white:x=(w-text_w)/2:y=598:shadowcolor=black@0.7:shadowx=4:shadowy=4`
    ];
    if (slideIdx < 3) {
      base.push(`drawtext=fontfile='${fonts.reg}':text='${sub}':expansion=none:fontsize=31:fontcolor=white@0.95:x=(w-text_w)/2:y=1240:shadowcolor=black@0.8:shadowx=2:shadowy=2`);
      return base;
    }
    return [...base, ...ctaFooter];
  }

  if (styleId === 'split_horizontal_antes_despues') {
    const mids = [
      ['Cada hogar comienza', 'con una idea.'],
      ['Del plano ejecutivo', 'a tu patrimonio real.'],
      ['Construcción transparente', 'sin cobros sorpresa.'],
      ['Tu casa en Querétaro', 'lista para disfrutarse.']
    ];
    const [l1, l2] = mids[slideIdx] || mids[0];
    const base = [
      `drawbox=x=0:y=560:w=1080:h=210:color=black@0.38:t=fill`,
      `drawtext=fontfile='${fonts.reg}':text='${l1}':expansion=none:fontsize=52:fontcolor=white:x=(w-text_w)/2:y=590:shadowcolor=black@0.7:shadowx=3:shadowy=3`,
      `drawtext=fontfile='${fonts.serifIt}':text='${l2}':expansion=none:fontsize=60:fontcolor=white:x=(w-text_w)/2:y=660:shadowcolor=black@0.7:shadowx=3:shadowy=3`
    ];
    if (slideIdx < 3) {
      base.push(
        `drawtext=fontfile='${fonts.reg}':text='@INMUEBLEX4':expansion=none:fontsize=24:fontcolor=white@0.85:x=48:y=1285`,
        `drawtext=fontfile='${fonts.reg}':text='2026':expansion=none:fontsize=24:fontcolor=white@0.85:x=w-text_w-48:y=1285`
      );
      return base;
    }
    return [...base, ...ctaFooter];
  }

  // lineart_blueprint_overlay
  const headers = [
    ['PRECISIÓN EN', 'CADA ETAPA', 'De obra gris a acabados finales,', 'presupuesto claro por m²', 'y supervisión técnica integral.'],
    ['VISIÓN EN', 'REALIDAD VIRTUAL', 'Recorre tu proyecto en 3D', 'antes de colocar el primer muro', 'y valida cada espacio.'],
    ['CONTROL TOTAL', 'DE TU OBRA', 'Facturación transparente con IVA,', 'reportes semanales fotográficos', 'y cero sobrecostos ocultos.'],
    ['DISEÑO QUE', 'TOMA FORMA', 'Da el primer paso para construir', 'en Querétaro con certeza', 'financiera y arquitectónica.']
  ];
  const [h1, h2, d1, d2, d3] = headers[slideIdx] || headers[0];
  const base = [
    brandMark,
    `drawbox=x=0:y=0:w=770:h=460:color=black@0.38:t=fill`,
    `drawtext=fontfile='${fonts.bold}':text='${h1}':expansion=none:fontsize=60:fontcolor=#F5A623:x=64:y=145:shadowcolor=black@0.65:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${fonts.bold}':text='${h2}':expansion=none:fontsize=60:fontcolor=#F5A623:x=64:y=215:shadowcolor=black@0.65:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${fonts.reg}':text='${d1}':expansion=none:fontsize=33:fontcolor=white:x=64:y=302:shadowcolor=black@0.75:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${fonts.reg}':text='${d2}':expansion=none:fontsize=33:fontcolor=white:x=64:y=346:shadowcolor=black@0.75:shadowx=2:shadowy=2`,
    `drawtext=fontfile='${fonts.reg}':text='${d3}':expansion=none:fontsize=33:fontcolor=white:x=64:y=390:shadowcolor=black@0.75:shadowx=2:shadowy=2`
  ];
  return slideIdx === 3 ? [...base, ...ctaFooter] : base;
}

async function generateArchitectureCarousel(styleCursor = 0) {
  const catalog = loadStylesCatalog();
  const styles = catalog.styles;
  const style = styles[Math.abs(Number(styleCursor) || 0) % styles.length];
  const fonts = getFonts();

  console.log(`\n======================================================`);
  console.log(`🖼️ GENERANDO CARRUSEL DE ARQUITECTURA (9:00 AM)`);
  console.log(`🎨 Estilo seleccionado [${(styleCursor % styles.length) + 1}/${styles.length}]: ${style.id} (${style.name})`);
  console.log(`======================================================`);

  const outDir = path.join(__dirname, 'temp', `carousel_arch_${style.id}_${Date.now()}`);
  fs.mkdirSync(outDir, { recursive: true });

  const fallbackPool = getFallbackImagesForStyle(style.id);
  const spaces = [
    'modern living room and dining room',
    'luxury contemporary kitchen with wood millwork',
    'modern master bedroom with natural daylight',
    'finished contemporary residence interior'
  ];

  const slidePaths = [];
  for (let i = 0; i < 4; i++) {
    let rawPath = fallbackPool[i % fallbackPool.length];
    const aiDest = path.join(outDir, `raw_${i + 1}.jpg`);
    // Slide 1 usa la referencia exacta del estilo; slides 2-4 intentan generar con IA y si hay cuota 429 usan el banco dedicado
    if (i > 0) {
      try {
        await generateArchitecturePostImage(style.id, aiDest, { aspectRatio: '4:5', espacio: spaces[i] });
        rawPath = aiDest;
      } catch (e) {
        console.log(`ℹ️ Slide ${i + 1}: usando banco dedicado (${path.basename(rawPath)})`);
      }
    }
    const outSlide = path.join(outDir, `slide_${i + 1}.jpg`);
    renderSlide(rawPath, outSlide, buildSlideFilters(style.id, i, fonts));
    slidePaths.push(outSlide);
  }

  const slideUrls = [];
  for (const sp of slidePaths) {
    slideUrls.push(await uploadToPublicCDN(sp));
  }

  const targetUrl = 'https://www.inmueblex.com.mx/construccion';
  const titleByStyle = {
    tablet_portal_obra: 'Construcción Residencial en Querétaro: De Obra Gris al Resultado Final',
    chat_social_proof: 'Por qué Familias Construyen su Casa en Querétaro con InmuebleX',
    split_loading_progreso: 'Cómo Avanza la Construcción de tu Casa en Querétaro Etapa por Etapa',
    split_horizontal_antes_despues: 'Construye tu Casa en Querétaro: De la Idea al Diseño Terminado',
    lineart_blueprint_overlay: 'Precisión Técnica en Construcción Residencial en Querétaro 2026'
  };
  const title = titleByStyle[style.id] || 'Construcción Personalizada en Querétaro | InmuebleX';

  const makeCopy = (utmSource, mode) => {
    const link = `${targetUrl}?utm_source=${utmSource}&utm_medium=social&utm_campaign=construccion`;
    if (mode === 'linkedin') {
      return validateCopyNoForbiddenTerms(
        `${title}\n\nAnálisis de construcción patrimonial en Querétaro: presupuesto claro por metro cuadrado, supervisión técnica semanal y control financiero desde la cimentación hasta la entrega.\n\n👉 Cotiza tu proyecto de construcción en un minuto:\n${link}\n\n📲 WhatsApp directo: 442 376 4776\n\n#InmuebleX #ConstruccionQueretaro #Arquitectura #InversionInmobiliaria #Patrimonio #Queretaro`
      );
    }
    if (mode === 'google') {
      return validateCopyNoForbiddenTerms(
        `${title}\n\nInmuebleX — Bienes Raíces y Construcción en Querétaro, Zibatá, Juriquilla, El Campanario, Corregidora y El Marqués.\n\nCotiza tu proyecto de construcción en un minuto:\n${link}`
      );
    }
    if (mode === 'tiktok') {
      return validateCopyNoForbiddenTerms(
        `Cuánto cuesta construir tu casa en Querétaro en 2026 (de obra gris a acabados finales) 🏗️✨\n\nDesliza para ver el proceso real etapa por etapa con presupuesto claro por m².\n\n👉 Cotiza tu proyecto de construcción en un minuto:\n${link}\n\n💬 Comenta «PRECIO» o «CALC» y te orientamos.\n📲 WhatsApp: 442 376 4776\n\n#ConstruccionQueretaro #CuantoCuestaConstruir #ArquitecturaMexico #CasasQueretaro #DisenoDeInteriores #InmuebleX`
      );
    }
    if (mode === 'instagram') {
      return validateCopyNoForbiddenTerms(
        `${title} 🏗️✨\n\nDesliza este carrusel y guarda la referencia para tu próximo proyecto en Querétaro.\n\n👉 Cotiza tu proyecto de construcción en un minuto:\n${link}\n\n💬 Comenta «CALC» o «PRECIO» para enviarte los paquetes por m² por DM.\n📲 WhatsApp: 442 376 4776\n\n#InmuebleX #ConstruccionQueretaro #ArquitecturaQueretaro #DisenoInterior #Zibata #Juriquilla`
      );
    }
    return validateCopyNoForbiddenTerms(
      `${title} 🏡✨\n\nDesliza cada imagen para conocer cómo llevamos tu proyecto desde la planeación hasta la entrega en Querétaro.\n\n👉 Cotiza tu proyecto de construcción en un minuto:\n${link}\n\n📲 WhatsApp directo: 442 376 4776\n\n#InmuebleX #ConstruccionQueretaro #CasasPersonalizadas #Queretaro #Arquitectura`
    );
  };

  return {
    style,
    title,
    targetUrl,
    slideUrls,
    coverUrl: slideUrls[0],
    copies: {
      tiktok: makeCopy('tiktok', 'tiktok'),
      instagram: makeCopy('instagram', 'instagram'),
      facebook: makeCopy('facebook', 'facebook'),
      linkedin: makeCopy('linkedin', 'linkedin'),
      google: makeCopy('google_business', 'google')
    }
  };
}

module.exports = { generateArchitectureCarousel };
