/**
 * Generador de Copies, Captions y Hashtags para Cami Ferrari (@soycamiferrari)
 * Regla de Conversión: TODOS los CTAs invitan a enviar un MENSAJE DIRECTO (DM) para conversar.
 * Adaptado a 5 franjas horarias diarias:
 * - early_morning (08:00 AM): Despertando en cama / pijama / café matutino
 * - late_morning (11:30 AM): Fitness, yoga pants, gym workout, energía
 * - midday (02:30 PM): Outfit del día (OOTD), mini falda / shorts, paseo
 * - afternoon (06:00 PM): Golden hour, terraza, café o bikini poolside
 * - night (09:30 PM): Noche de fiesta, vestido ceñido, cena o relax nocturno
 */

const HASHTAGS_BASE = [
  '#CamiFerrari', '#Lifestyle', '#Aesthetic', '#OOTD', '#SelfieOfTheDay',
  '#ReelsInstagram', '#ExplorePage', '#GoldenHour', '#FitnessGirl'
];

const CAPTION_TEMPLATES = {
  early_morning: [
    {
      hook: "Buenos días ☀️ Despertando con ganas de un café y de platicar un ratito ☕🤍",
      body: "Empezando el día despacio. ¿Tú ya te levantaste o sigues en la camita? Mándame un DM para desearte bonito día, hoy estoy respondiendo a todos 💌✨",
      hashtags: ['#MorningRoutine', '#WakingUp', '#LoungeSet', '#CozyVibes', '#GoodMorning']
    },
    {
      hook: "El primer cafecito del día siempre sabe mejor acompañada 🍓🥐",
      body: "¿Cuáles son tus planes para hoy? Cuéntame por DM, me encanta leerlos y conversar con ustedes antes de empezar mis pendientes 📩👇",
      hashtags: ['#MorningVibes', '#CoffeeLover', '#SelfCare', '#DailyMood']
    }
  ],
  late_morning: [
    {
      hook: "Entrenamiento listo y la energía al 100 💪✨",
      body: "La disciplina se nota y se siente increíble. ¿Tú ya entrenaste hoy o necesitas que te motive? Mándame un DM y te paso mi rutina favorita 💌💬",
      hashtags: ['#FitnessMotivation', '#YogaPants', '#GymGirl', '#FitCheck', '#HealthyLifestyle']
    },
    {
      hook: "Post-workout glow 🤍✨",
      body: "Nada como la sensación después de darlo todo en el gym. Si quieres platicar de metas de la semana o solo pasar a saludar, mis DMs están abiertos para ti 📩👀",
      hashtags: ['#GymSelfie', '#FitLife', '#Athleisure', '#GlowUp', '#SportyGirl']
    }
  ],
  midday: [
    {
      hook: "¿Qué tal este outfit para hoy? A mí me encantó 🤍✨",
      body: "Día soleado y planes bonitos. ¿Del 1 al 10 cuánto le das a mi look? O mejor mándame DM y dime cuál es tu favorito de mi feed 😉💌",
      hashtags: ['#OOTDMexico', '#CasualStyle', '#MiniShorts', '#StreetStyle', '#FashionLook']
    },
    {
      hook: "Pausa obligatoria para el almuerzo y despejar la mente 🥐🍹",
      body: "Amo estos momentos del día. ¿Desde qué ciudad me estás viendo hoy? Mándame un mensajito directo por DM para saludarte 💬🇲🇽",
      hashtags: ['#CityWalk', '#SummerOutfit', '#TrendyGirl', '#DailyLook']
    }
  ],
  afternoon: [
    {
      hook: "La hora dorada siempre hace su magia en la piel 🌇✨",
      body: "El atardecer se ve hermoso desde aquí, pero se disfrutaría más con buena compañía. Mándame un DM y platiquemos de lo que hiciste hoy 🍷💌",
      hashtags: ['#GoldenHour', '#SunsetLovers', '#AestheticVibes', '#ChicStyle', '#SunKissed']
    },
    {
      hook: "Tarde de relax y solecito ☀️🌴",
      body: "Desconectando un rato del ruido. ¿Tú eres más de tarde tranquila o de salir? Cuéntame por mensaje directo (DM), te leo 👇🤍",
      hashtags: ['#BikiniVibes', '#Poolside', '#SunnyAfternoon', '#TanLife']
    }
  ],
  night: [
    {
      hook: "Lista para salir... ¿te gusta este vestido? 🌙🖤",
      body: "Viernes de noche y la ciudad se ve increíble iluminada. Si estás desvelado o quieres platicar antes de dormir, mándame un DM 💌✨",
      hashtags: ['#NightOut', '#LittleBlackDress', '#PartyLook', '#NightVibes', '#CityLights']
    },
    {
      hook: "Cerrando el día en pijama y con el corazón contento ✨🤍",
      body: "Momento de desconectar, skincare y descansar. Si todavía no tienes sueño, mándame un mensaje directo y charlamos un ratito 📩🌙",
      hashtags: ['#Sleepwear', '#CozyNight', '#SweetDreams', '#SkincareTime', '#GoodNight']
    }
  ]
};

const GROWTH_FOOTERS = [
  '💬 Déjame un emoji o tu opinión en comentarios 👇 • 🔁 Compártelo o guárdalo si te gustó y sígueme en @soycamiferrari para ver más de mi día ✨',
  '💬 Cuéntame abajo qué te pareció este look 👇 • 🔁 Guárdalo, compártelo y sígueme en @soycamiferrari para no perderte mis próximas fotos 🤍',
  '💬 Dime en comentarios desde qué ciudad me ves 👇 • 🔁 Compártelo con alguien que disfrute este estilo y sígueme en @soycamiferrari ✨',
  '💬 ¿Del 1 al 10 cuánto le das? Te leo en comentarios 👇 • 🔁 Guárdalo o compártelo y sígueme en @soycamiferrari 💌',
  '💬 Respondo comentarios y DMs hoy 👇 • 🔁 Compártelo si te sacó una sonrisa y sígueme en @soycamiferrari 🌙✨'
];

/**
 * Obtiene o genera un caption completo con invitación a DM y crecimiento (comentar/compartir/seguir)
 * @param {'early_morning'|'late_morning'|'midday'|'afternoon'|'night'} slot
 * @param {number} [index=0]
 */
function getCaption(slot, index = 0) {
  const normalizedSlot = slot === 'morning' ? 'late_morning' : slot;
  const templates = CAPTION_TEMPLATES[normalizedSlot] || CAPTION_TEMPLATES.midday;
  const selected = templates[index % templates.length];
  const growthFooter = GROWTH_FOOTERS[Math.abs(Number(index) || 0) % GROWTH_FOOTERS.length];
  const allHashtags = Array.from(new Set([...HASHTAGS_BASE, ...selected.hashtags])).join(' ');

  const fullCaption = `${selected.hook}\n\n${selected.body}\n\n${growthFooter}\n\n.\n.\n.\n${allHashtags}`;
  return {
    slot: normalizedSlot,
    hook: selected.hook,
    body: selected.body,
    growthFooter,
    hashtags: allHashtags,
    fullCaption
  };
}

module.exports = { getCaption, CAPTION_TEMPLATES, HASHTAGS_BASE, GROWTH_FOOTERS };

if (require.main === module) {
  console.log('--- TEST CAPTION CON CTA A DM (EARLY MORNING) ---');
  console.log(getCaption('early_morning').fullCaption);
  console.log('\n--- TEST CAPTION CON CTA A DM (AFTERNOON) ---');
  console.log(getCaption('afternoon').fullCaption);
}
