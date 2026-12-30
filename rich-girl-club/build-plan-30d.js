/**
 * Genera el Plan Editorial de 30 Días (90 piezas) para Rich Girl Club V2
 * Fechas: 2026-12-20 a 2027-01-18
 * - 08:30 CST: Carrusel 4:5 (4 slides)
 * - 13:30 CST: Reel Aspiracional 9:16
 * - 20:30 CST: Reel de Consejos Rich Girl 9:16
 */

const fs = require('fs');
const path = require('path');

const START_DATE = '2026-12-20';
const DAYS = 30;

function addDays(dateStr, offset) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + offset));
  return dt.toISOString().slice(0, 10);
}

// 30 Temas de Carrusel Matutino (08:30 AM CST) — Educativos / Guardables
const CAROUSEL_TOPICS = [
  { pillar: 'Contabilidad & Impuestos', hook: 'no puedes crecer si mezclas tus cuentas', sub: 'Pagar el súper desde tu cuenta de negocio oculta cuánto ganas realmente.', s1: 'Separa ingresos de negocio y gastos personales hoy mismo', s2: 'Págate un sueldo fijo los días 1 y 15', s3: 'Aparta 15–20% de impuestos al instante en subcuenta', closing: 'El orden financiero no te quita libertad: te permite escalar en paz.' },
  { pillar: 'Inversión & Retiro', hook: 'empieza a invertir hoy con $100', sub: '3 rutas reguladas para que tu dinero deje de dormir en el banco.', s1: 'CETES Directo: punto de partida seguro desde $100 MXN', s2: 'SOFIPOs reguladas: liquidez diaria cuidando el límite exento', s3: 'ETFs / S&P 500: interés compuesto a largo plazo', closing: 'No necesitas mucho dinero para empezar; necesitas empezar para tener mucho.' },
  { pillar: 'Contabilidad & Impuestos', hook: 'recupera dinero del SAT en tu declaración', sub: 'Gastos médicos, dentales y psicológicos que sí son deducibles.', s1: 'Pide siempre factura con tu RFC y uso de CFDI correcto', s2: 'Paga con tarjeta o transferencia (nunca en efectivo)', s3: 'Guarda tus XML en una carpeta mensual en Drive', closing: 'Organizar tus facturas toma 10 minutos al mes y te ahorra miles.' },
  { pillar: 'Presupuestos & Abundancia', hook: 'la regla 50/30/20 adaptada a tu vida real', sub: 'Cómo distribuir tu ingreso sin sentir que vives a dieta financiera.', s1: '50% fijos esenciales (renta, súper, transporte, servicios)', s2: '30% estilo de vida consciente + cuenta de Play Money', s3: '20% ahorro automático e inversión antes de gastar', closing: 'Un presupuesto que sí disfrutas es el único que vas a sostener.' },
  { pillar: 'Presupuestos & Abundancia', hook: 'deuda buena vs. deuda mala', sub: 'Cuándo usar crédito a tu favor y cuándo te está robando el futuro.', s1: 'Deuda mala: pagar meses sin intereses por ansiedad o estatus', s2: 'Deuda buena: financiar herramientas o educación que generan retorno', s3: 'Regla de oro: paga el total para no generar intereses cada mes', closing: 'El crédito es una herramienta, no una extensión de tu sueldo.' },
  { pillar: 'Ahorro Inteligente', hook: 'tu fondo de paz mental en 30 días', sub: 'Por qué ganar bien sin ahorros te mantiene a una emergencia del estrés.', s1: 'Calcula tus gastos básicos de 1 mes (tu primera meta)', s2: 'Abre una cuenta separada sin tarjeta física a la mano', s3: 'Programa transferencia automática el mismo día que cobras', closing: 'Tener respaldo financiero cambia hasta la forma en que negocias.' },
  { pillar: 'Negocios Digitales', hook: 'cobra en dólares desde casa', sub: 'Cómo recibir pagos internacionales sin perder en comisiones bancarias.', s1: 'Usa cuentas receptoras globales en USD con baja comisión', s2: 'Cotiza siempre en moneda dura para clientes extranjeros', s3: 'Convierte a pesos solo lo que necesites para tu semana', closing: 'Tu talento vale igual en cualquier parte del mundo.' },
  { pillar: 'Finanzas en Pareja', hook: 'la regla de las 3 cuentas en pareja', sub: 'El método para construir patrimonio juntos sin peleas por dinero.', s1: 'Cuenta Nuestro: gastos fijos proporcionales al ingreso de cada uno', s2: 'Cuenta Tuyo: tu dinero sagrado para consentirte sin pedir permiso', s3: 'Cuenta Mío: su dinero personal con total autonomía', closing: 'La claridad financiera protege el amor y la tranquilidad.' },
  { pillar: 'Ventas de Alto Valor', hook: 'deja de cobrar por hora', sub: 'Cómo empaquetar tu servicio para vender transformación y cobrar mejor.', s1: 'Define el resultado concreto que resuelves para tu cliente', s2: 'Crea 3 paquetes claros en lugar de cotizar horas sueltas', s3: 'Presenta una propuesta visual impecable que respalde tu valor', closing: 'No cobras por los minutos que tardas, cobras por lo que resuelves.' },
  { pillar: 'Inversión & Retiro', hook: 'qué es el S&P 500 explicado fácil', sub: 'Cómo ser dueña de una fracción de las 500 empresas más grandes de EE.UU.', s1: 'Diversificación automática en un solo instrumento (ETF)', s2: 'Históricamente protege tu dinero contra la inflación a largo plazo', s3: 'Aportaciones constantes cada mes sin intentar adivinar el mercado', closing: 'El tiempo en el mercado vence a intentar adivinar el momento perfecto.' },
  { pillar: 'Mentalidad & Identidad', hook: 'sana tu culpa por tener dinero', sub: 'El dinero no te cambia: amplifica la mujer generosa y libre que ya eres.', s1: 'Desarma la idea de que descansar o disfrutar es flojera', s2: 'Celebra cada avance financiero sin minimizar tus logros', s3: 'Rodéate de conversaciones sanas sobre metas y patrimonio', closing: 'Mereces prosperidad con calma, no con agotamiento.' },
  { pillar: 'Contabilidad & Impuestos', hook: 'sistema de 10 minutos para tus facturas', sub: 'Cero pánico a fin de mes: deja tu contabilidad limpia cada viernes.', s1: 'Una sola carpeta en la nube dividida por mes (Ingresos / Gastos)', s2: 'Revisa que todas tus facturas emitidas estén cobradas y conciliadas', s3: 'Anota tus 3 números clave: venta total, gasto fijo y utilidad libre', closing: 'Lo que se mide con calma se puede mejorar sin estrés.' },
  { pillar: 'Viajes & Libertad', hook: 'viaja mejor sin vaciar tus ahorros', sub: 'Cómo usar puntos, seguros incluidos y presupuesto de viaje inteligente.', s1: 'Activa el seguro de demora y equipaje incluido en tu tarjeta', s2: 'Separa un fondo mensual pequeño exclusivo para viajes', s3: 'Aprovecha programas de lealtad para upgrades y salas VIP', closing: 'Viajar en calma empieza meses antes en tu presupuesto.' },
  { pillar: 'Negocios Digitales', hook: 'activos digitales que venden 24/7', sub: 'Cómo convertir lo que ya sabes en una guía, plantilla o mini-curso.', s1: 'Elige 1 problema específico que te preguntan seguido', s2: 'Diseña una plantilla práctica en Notion, Excel o PDF limpio', s3: 'Conecta un link de pago automático y compártelo con contenido útil', closing: 'Crea una vez con excelencia y deja que trabaje contigo.' },
  { pillar: 'Inversión & Retiro', hook: 'calcula tu número de libertad financiera', sub: 'La fórmula sencilla para saber cuánto capital necesitas para retirarte.', s1: 'Multiplica tus gastos mensuales ideales por 12 (gasto anual)', s2: 'Multiplica ese monto anual por 25 (regla clásica del 4%)', s3: 'Divide la meta en aportaciones mensuales con interés compuesto', closing: 'Cuando tu meta tiene número, deja de ser un sueño lejano.' }
];

// 30 Temas de Reel Aspiracional Vespertino (13:30 PM CST) — Quiet Luxury / Founder Diaries
const REEL_ASPIRATIONAL_TOPICS = [
  { pillar: 'Presupuestos & Abundancia', title: 'Darte gustos sin <em>culpa</em> también se planea.', sub: 'No necesitas privarte de todo para ahorrar. Necesitas una cuenta de Play Money.', ctaNote: 'Regla del 10%: aparta cada mes un monto sagrado solo para disfrutarte en paz.' },
  { pillar: 'Founder Diaries', title: 'Tu rutina financiera no necesita ser <em>pesada</em>.', sub: 'Un café, 10 minutos el domingo y claridad total sobre tus números.', ctaNote: 'La constancia serena construye más riqueza que los arranques de enero.' },
  { pillar: 'Mentalidad & Identidad', title: 'Descansar también es parte de tu <em>estrategia</em>.', sub: 'Una mente agotada toma decisiones por impulso; una mente en calma construye patrimonio.', ctaNote: 'Cuida tu energía como cuidas tu cuenta bancaria.' },
  { pillar: 'Libertad Financiera', title: 'El verdadero lujo es comprar tu <em>tiempo</em>.', sub: 'Trabajar por elección y no por miedo a que no alcance la quincena.', ctaNote: 'Cada peso que inviertes hoy compra horas libres de tu futuro.' },
  { pillar: 'Founder Diaries', title: '4 hábitos de mujeres <em>tranquilas</em> con su dinero', sub: 'Domingo de 10 minutos · ahorro automático · regla 72h · ingresos diversificados.', ctaNote: 'Empieza con un hábito esta semana y sostenlo.' },
  { pillar: 'Negocios Digitales', title: 'Tu laptop puede ser tu <em>pasaporte</em>.', sub: 'Aprender una habilidad digital hoy cambia dónde y cómo vives en 12 meses.', ctaNote: 'El mejor momento para empezar tu portafolio fue hace un año; el segundo mejor es hoy.' },
  { pillar: 'Ahorro Inteligente', title: 'La paz de saber que estás <em>cubierta</em>.', sub: 'Un fondo de emergencia transforma tu postura, tus límites y tu tranquilidad.', ctaNote: 'Tu paz mental no es un lujo, es tu base.' },
  { pillar: 'Mentalidad & Identidad', title: 'No te compares con quien gasta por <em>aparentar</em>.', sub: 'La riqueza real es silenciosa, ordenada y se nota en la calma con la que vives.', ctaNote: 'Elige patrimonio sobre validación.' },
  { pillar: 'Inversión & Retiro', title: 'Tu yo de 45 años te va a <em>agradecer</em> hoy.', sub: 'Cada pequeña inversión a tus 20s o 30s se multiplica por el tiempo.', ctaNote: 'El interés compuesto premia a quien empieza antes, no a quien tiene más.' },
  { pillar: 'Founder Diaries', title: 'Pequeñas decisiones también <em>transforman</em>.', sub: 'Decir no a una compra impulsiva es decir sí a tu próximo viaje o inversión.', ctaNote: 'La coherencia diaria construye la vida que quieres.' }
];

// 30 Temas de Reel Nocturno de Consejos Rich Girl (20:30 PM CST) — Micro-Podcast / Cascada iOS / iOS Highlight
const REEL_ADVICE_TOPICS = [
  { pillar: 'Mentalidad & Sistema', voiceHook: 'Muchas veces creemos que nos falta disciplina con el dinero, pero es falta de un sistema que no se sienta como castigo.', card1: 'Separa tu ahorro automático el día de pago.', card2: 'Deja un monto fijo para gustos sin remordimiento.', card3: 'Revisa tus cuentas 10 minutos cada domingo.' },
  { pillar: 'Presupuestos Freelance', voiceHook: 'Si tus ingresos cambian cada mes, vivir al ritmo de tus ventas te roba paz. Así creas tu sueldo fijo.', card1: 'Saca tu promedio base de los últimos 6 meses.', card2: 'En meses altos guarda el excedente en tu colchón.', card3: 'Págate la misma quincena fija los días 1 y 15.' },
  { pillar: 'Ahorro Inteligente', voiceHook: 'Antes de comprar algo por impulso hoy, aplica la regla de las 72 horas y observa cuánto dinero conservas.', card1: 'Guarda el producto en tu lista de deseos.', card2: 'Espera 72 horas antes de sacar la tarjeta.', card3: 'Si después de 3 días aún lo valoras, evalúa tu presupuesto.' },
  { pillar: 'Finanzas en Pareja', voiceHook: 'Hablar de dinero a tiempo en pareja evita tensiones futuras. Haz estas tres preguntas desde la calma.', card1: '¿Cómo manejas tus ahorros o deudas actuales?', card2: '¿Qué meta financiera grande quieres lograr este año?', card3: '¿Cómo prefieres dividir gastos fijos cuando hay ingresos distintos?' },
  { pillar: 'Ventas de Alto Valor', voiceHook: 'Cuando un cliente te pide descuento, no bajes tu precio de inmediato. Protege tu valor con elegancia.', card1: 'Mantén tu tarifa y ofrece ajustar el alcance del proyecto.', card2: 'Explica el retorno y ahorro de tiempo que incluye tu trabajo.', card3: 'Recuerda: quien valora tu calidad respeta tu tarifa.' },
  { pillar: 'Contabilidad & Impuestos', voiceHook: 'No mezcles tu dinero personal con el de tu negocio. En diez minutos puedes ordenar tus cuentas.', card1: 'Usa una cuenta exclusiva para ingresos de clientes.', card2: 'Aparta tu porcentaje de impuestos apenas recibas un pago.', card3: 'Respalda tus facturas deducibles cada viernes.' },
  { pillar: 'Inversión & Retiro', voiceHook: 'Tu dinero pierde poder adquisitivo si se queda quieto en una cuenta tradicional. Ponlo a trabajar hoy.', card1: 'Abre tu cuenta en un instrumento regulado desde $100.', card2: 'Automatiza una aportación cada quincena.', card3: 'Deja que el interés compuesto trabaje mientras duermes.' },
  { pillar: 'Negocios Digitales', voiceHook: 'No necesitas miles de seguidores para monetizar una habilidad digital. Solo necesitas resolver un problema real.', card1: 'Elige una habilidad: diseño, copy, edición o asistencia.', card2: 'Arma un portafolio de 3 muestras reales esta semana.', card3: 'Contacta 5 negocios o vacantes remotas cada día.' }
];

const PHOTOS = ['c2Morning.jpg', 'c1Desk.jpg', 'c1Msg.jpg', 'c2Clouds.jpg', 'reel1.jpg', 'reel2.jpg', 'airplane.jpg', 'bike.jpg'];
const TRACKS = [
  'track_01_floating_vibes.mp3', 'track_02_with_you.mp3', 'track_03_waves.mp3',
  'track_04_endless_sunset.mp3', 'track_05_secret_meetings.mp3', 'track_06_tell_me.mp3',
  'track_07_wine_and_roses.mp3', 'track_08_fade.mp3', 'track_09_orbit.mp3',
  'track_10_thoughts.mp3', 'track_11_apple_juice.mp3', 'track_12_moods.mp3',
  'track_13_golden_glow.mp3', 'track_14_pink_champagne.mp3', 'track_15_velvet_rooftop.mp3'
];
const PALETTES = ['A_darkChocolateSakura', 'B_twilightClouds', 'C_espressoCream', 'D_modernFounder'];

const items = [];

for (let day = 0; day < DAYS; day++) {
  const date = addDays(START_DATE, day);
  const cTopic = CAROUSEL_TOPICS[day % CAROUSEL_TOPICS.length];
  const aTopic = REEL_ASPIRATIONAL_TOPICS[day % REEL_ASPIRATIONAL_TOPICS.length];
  const nTopic = REEL_ADVICE_TOPICS[day % REEL_ADVICE_TOPICS.length];
  const palette = PALETTES[day % PALETTES.length];
  const photoMain = PHOTOS[day % PHOTOS.length];
  const photoAlt = PHOTOS[(day + 3) % PHOTOS.length];

  // 1. MAÑANA 08:30 CST — Carrusel 4:5
  items.push({
    id: `d${String(day + 1).padStart(2, '0')}_morning_carousel`,
    dayIndex: day + 1,
    date,
    slot: 'morning',
    timeCST: '08:30:00',
    dueAt: `${date}T08:30:00-06:00`,
    format: 'carousel_4x5',
    category: 'Carrusel Educativo',
    template: ['T4_T2_T6', 'T5_Polaroid_MiniFeed', 'T1_T4_Checklist'][day % 3],
    palette,
    pillar: cTopic.pillar,
    photos: [photoMain, photoAlt, PHOTOS[(day + 5) % PHOTOS.length]],
    audioTrack: TRACKS[(day * 3) % TRACKS.length],
    content: {
      hook: cTopic.hook,
      sub: cTopic.sub,
      steps: [cTopic.s1, cTopic.s2, cTopic.s3],
      closing: cTopic.closing
    },
    caption: `${cTopic.hook.charAt(0).toUpperCase() + cTopic.hook.slice(1)}.\n\n${cTopic.sub}\n\n• 01: ${cTopic.s1}\n• 02: ${cTopic.s2}\n• 03: ${cTopic.s3}\n\n${cTopic.closing}\n\nGuarda este carrusel para aplicarlo esta semana, compártelo con una amiga del club y sigue a @richgirlclub_xime para más guías de finanzas con calma.\n\n#RichGirlClub #FinanzasParaMujeres #OrdenPatrimonial #QuietLuxury #EducacionFinanciera`,
    channels: ['instagram', 'facebook', 'tiktok'],
    status: 'pending',
    bufferPostIds: {}
  });

  // 2. TARDE 13:30 CST — Reel Aspiracional 9:16
  const aspStyle = day % 2 === 0 ? 'editorial_serif' : 'cut_to_the_beat';
  items.push({
    id: `d${String(day + 1).padStart(2, '0')}_afternoon_aspirational`,
    dayIndex: day + 1,
    date,
    slot: 'afternoon',
    timeCST: '13:30:00',
    dueAt: `${date}T13:30:00-06:00`,
    format: 'reel_9x16',
    category: 'Reel Aspiracional',
    template: aspStyle,
    palette,
    pillar: aTopic.pillar,
    photos: [
      PHOTOS[(day + 1) % PHOTOS.length],
      PHOTOS[(day + 2) % PHOTOS.length],
      PHOTOS[(day + 4) % PHOTOS.length],
      PHOTOS[(day + 6) % PHOTOS.length]
    ],
    audioTrack: TRACKS[(day * 2) % TRACKS.length],
    content: {
      titleHtml: aTopic.title,
      sub: aTopic.sub,
      note: aTopic.ctaNote
    },
    caption: `${aTopic.title.replace(/<[^>]+>/g, '')}\n\n${aTopic.sub}\n\n${aTopic.ctaNote}\n\nGuarda este reel como recordatorio, compártelo con quien necesite leerlo hoy y sigue a @richgirlclub_xime.\n\n#RichGirlClub #FounderDiaries #QuietLuxury #MentalidadFinanciera #VidaEnCalma`,
    channels: ['instagram', 'tiktok', 'facebook'],
    status: 'pending',
    bufferPostIds: {}
  });

  // 3. NOCHE 20:30 CST — Reel Consejos Rich Girl 9:16
  const advModes = ['micropodcast_tts', 'ios_cascade', 'ios_highlight_pills'];
  const advStyle = advModes[day % advModes.length];
  items.push({
    id: `d${String(day + 1).padStart(2, '0')}_night_advice`,
    dayIndex: day + 1,
    date,
    slot: 'night',
    timeCST: '20:30:00',
    dueAt: `${date}T20:30:00-06:00`,
    format: 'reel_9x16',
    category: 'Reel Consejos Rich Girl',
    template: advStyle,
    palette,
    pillar: nTopic.pillar,
    photos: [
      PHOTOS[(day + 2) % PHOTOS.length],
      PHOTOS[(day + 6) % PHOTOS.length],
      PHOTOS[(day + 7) % PHOTOS.length]
    ],
    audioTrack: TRACKS[(day * 2 + 1) % TRACKS.length],
    content: {
      voiceText: nTopic.voiceHook,
      cards: [nTopic.card1, nTopic.card2, nTopic.card3]
    },
    caption: `${nTopic.voiceHook}\n\n3 pasos accionables:\n01. ${nTopic.card1}\n02. ${nTopic.card2}\n03. ${nTopic.card3}\n\nGuarda este consejo para tu próxima quincena, compártelo con tu amiga y sigue a @richgirlclub_xime para no perderte la guía de mañana.\n\n#ConsejosRichGirl #FinanzasPersonales #MujeresInteligentes #AhorroConEstilo #RichGirlClub`,
    channels: ['instagram', 'tiktok', 'facebook'],
    status: 'pending',
    bufferPostIds: {}
  });
}

const out = {
  brand: 'Rich Girl Club',
  handle: '@richgirlclub_xime',
  timezone: 'America/Mexico_City',
  startDate: START_DATE,
  endDate: addDays(START_DATE, DAYS - 1),
  totalDays: DAYS,
  postsPerDay: 3,
  totalPosts: items.length,
  schedule: {
    morning: '08:30 CST (Carrusel 4:5 — IG + FB)',
    afternoon: '13:30 CST (Reel Aspiracional 9:16 — IG + TikTok + FB)',
    night: '20:30 CST (Reel Consejos Rich Girl 9:16 — IG + TikTok + FB)'
  },
  items
};

const outPath = path.join(__dirname, 'plan_30_dias_v2.json');
fs.writeFileSync(outPath, JSON.stringify(out, null, 2), 'utf8');
console.log(`✅ Plan de 30 días generado: ${items.length} publicaciones (${START_DATE} a ${out.endDate})`);
