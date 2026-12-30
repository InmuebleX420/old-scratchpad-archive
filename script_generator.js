// Generador dinámico de guiones y copys objetivos para InmuebleX
// Cumplimiento estricto de la NOM-247-SE-2021 y Ley Federal de Protección al Consumidor (PROFECO)
// Prohíbe adjetivos ambiguos, superlativos subjetivos ("extraordinario", "maravilloso", "excelente", "de lujo", "inmejorable")
// y afirmaciones financieras no garantizadas ("plusvalía garantizada").

function getGrammar(tipo) {
  const t = (tipo || 'Propiedad').toLowerCase();
  if (t.includes('casa') || t.includes('residencia') || t.includes('oficina')) {
    return {
      articuloIndef: 'una',
      articuloDef: 'la',
      demostrativo: 'esta',
      sustantivo: t.includes('oficina') ? 'oficina' : 'casa'
    };
  }
  if (t.includes('departamento') || t.includes('depto') || t.includes('penthouse') || t.includes('townhouse')) {
    return {
      articuloIndef: 'un',
      articuloDef: 'el',
      demostrativo: 'este',
      sustantivo: t.includes('penthouse') ? 'penthouse' : (t.includes('townhouse') ? 'townhouse' : 'departamento')
    };
  }
  if (t.includes('terreno') || t.includes('lote')) {
    return {
      articuloIndef: 'un',
      articuloDef: 'el',
      demostrativo: 'este',
      sustantivo: 'terreno'
    };
  }
  return {
    articuloIndef: 'una',
    articuloDef: 'la',
    demostrativo: 'esta',
    sustantivo: 'propiedad'
  };
}

const OBJECTIVE_HOOKS = [
  (p, g) => `Ficha informativa: ${g.sustantivo} en venta en ${p.zona}, Querétaro, con precio publicado de ${p.precio}.`,
  (p, g) => `Presentamos las características y distribución de ${g.demostrativo} ${g.sustantivo} en ${p.zona}, Querétaro, por ${p.precio}.`,
  (p, g) => `Propiedad disponible en el catálogo de InmuebleX: ${g.sustantivo} en ${p.zona}, Querétaro, con valor de ${p.precio}.`,
  (p, g) => `Detalles técnicos y distribución de ${g.demostrativo} ${g.sustantivo} en ${p.zona}. Precio de lista: ${p.precio}.`,
  (p, g) => `Recorrido visual por ${g.demostrativo} ${g.sustantivo} en ${p.zona}, Querétaro. Precio anunciado: ${p.precio}.`,
  (p, g) => `Inventario inmobiliario en Querétaro: ${g.sustantivo} en ${p.zona} por ${p.precio}. Conoce sus datos.`,
  (p, g) => `Mostramos los espacios de ${g.demostrativo} ${g.sustantivo} ubicada en ${p.zona}, Querétaro, por ${p.precio}.`,
  (p, g) => `Para búsqueda de inmuebles en ${p.zona}, Querétaro: revisa las especificaciones de esta opción por ${p.precio}.`,
  (p, g) => `Información de inmueble en venta: ${g.sustantivo} en ${p.zona}, Querétaro, ofertada en ${p.precio}.`,
  (p, g) => `Conoce la distribución arquitectónica de ${g.demostrativo} ${g.sustantivo} en ${p.zona} por ${p.precio}.`
];

const BODY_HOUSE = [
  (p) => `Distribuida con sala, comedor, cocina integral equipada, área de lavado y recámaras con clóset.`,
  (p) => `Diseño con iluminación natural en áreas habitables, baños completos y cochera privada dentro de privada.`,
  (p) => `Cuenta con área social integrada, recámara principal con vestidor, patio posterior y acceso controlado.`,
  (p) => `Inmueble con áreas verdes comunitarias, filtro de seguridad en acceso y estacionamiento para residentes.`
];

const BODY_APARTMENT = [
  (p) => `Cuenta con estancia de sala-comedor, cocina integral, recámaras funcionales, balcón y cajón de estacionamiento.`,
  (p) => `Unidad departamental con elevador en edificio, área de servicio interior y amenidades comunitarias de condominio.`
];

const BODY_TERRAIN = [
  (p) => `Lote delimitado con servicios a pie de terreno, uso de suelo autorizado y viabilidad para proyecto constructivo.`,
  (p) => `Terreno con topografía regular, delimitación perimetral y documentación en regla para escrituración.`
];

const BODY_COMMERCIAL = [
  (p) => `Predio con frente vial de alto tránsito vehicular, uso de suelo comercial y viabilidad para desarrollo de proyecto.`
];

const OBJECTIVE_CTAS = [
  (p) => `Comenta la palabra ficha para recibir especificaciones y planos, comparte este video con quien busca propiedad en ${p.zona} y síguenos en Inmuéblecs. Atención por WhatsApp al 442 376 4776 o en inmuéblecs punto com punto m x.`,
  (p) => `Comenta ${p.zona} si quieres la ficha técnica, comparte este recorrido con quien esté buscando patrimonio en Querétaro y síguenos en Inmuéblecs. WhatsApp al 442 376 4776 o en inmuéblecs punto com punto m x.`,
  (p) => `Déjanos la palabra ficha en comentarios, comparte esta opción en ${p.zona} con quien le pueda servir y síguenos en Inmuéblecs. Consultas vía WhatsApp al 442 376 4776 o en inmuéblecs punto com punto m x.`
];

function generateDynamicScript(prop) {
  const index = prop.index || 0;
  const g = getGrammar(prop.tipo);

  const pData = {
    tipo: prop.tipo || 'Propiedad',
    zona: prop.zona || 'Querétaro',
    precio: prop.precio || 'Precio a consultar',
    title: prop.cleanTitle || prop.title || ''
  };

  const hookFn = OBJECTIVE_HOOKS[index % OBJECTIVE_HOOKS.length];
  
  const tipoLower = (prop.tipo || '').toLowerCase();
  let bodyPool = BODY_HOUSE;
  if (tipoLower.includes('terreno') || tipoLower.includes('lote')) {
    bodyPool = BODY_TERRAIN;
  } else if (tipoLower.includes('departamento') || tipoLower.includes('townhouse') || tipoLower.includes('penthouse')) {
    bodyPool = BODY_APARTMENT;
  } else if (tipoLower.includes('comercial')) {
    bodyPool = BODY_COMMERCIAL;
  }
  const bodyFn = bodyPool[index % bodyPool.length];
  const ctaFn = OBJECTIVE_CTAS[index % OBJECTIVE_CTAS.length];

  return {
    sec1: hookFn(pData, g),
    sec2: bodyFn(pData),
    sec3: ctaFn(pData)
  };
}

const OBJECTIVE_CAPTION_HEADERS = [
  (p) => `📋 FICHA TÉCNICA | ${p.tipo.toUpperCase()} EN VENTA EN ${p.zona.toUpperCase()}, QUERÉTARO`,
  (p) => `📍 DISPONIBILIDAD INMOBILIARIA | ${p.zona.toUpperCase()}, QUERÉTARO`,
  (p) => `📐 CARACTERÍSTICAS Y DISTRIBUCIÓN | ${p.tipo.toUpperCase()} EN ${p.zona.toUpperCase()}`,
  (p) => `🏠 INVENTARIO EN QUERÉTARO | ${p.tipo.toUpperCase()} EN ${p.zona.toUpperCase()}`
];

function generatePostCaption(prop) {
  const index = prop.index || 0;
  const cleanZona = prop.zona || 'Querétaro';
  const cleanZonaTag = cleanZona.replace(/\s+/g, '');
  const priceText = prop.precio || 'Precio a consultar';
  const tipoText = prop.tipo || 'Propiedad';

  const header = OBJECTIVE_CAPTION_HEADERS[index % OBJECTIVE_CAPTION_HEADERS.length]({ tipo: tipoText, zona: cleanZona });

  const specs = [];
  if (prop.recamaras) specs.push(`• Recámaras: ${prop.recamaras}`);
  if (prop.banos) specs.push(`• Baños: ${prop.banos}`);
  specs.push(`• Tipo: ${tipoText}`);
  specs.push(`• Operación: ${prop.operacion || 'Venta'}`);

  return `${header}

${prop.cleanTitle || prop.title}

DATOS GENERALES DE LA PROPIEDAD:
🏷️ Precio publicado: ${priceText}
📍 Ubicación: ${cleanZona}, Querétaro
${specs.join('\n')}

INFORMACIÓN Y VISITAS TÉCNICAS:
📲 WhatsApp (Solo mensajes): 442 376 4776
🌐 Ficha técnica completa en: ${prop.url}

⚠️ AVISO INFORMATIVO:
Precios, disponibilidad y especificaciones sujetos a cambio sin previo aviso. Las imágenes son de carácter ilustrativo. Para conocer términos de escrituración, planos y condiciones generales de contratación, solicite la ficha técnica informativa oficial.

#InmuebleX #BienesRaicesQueretaro #${cleanZonaTag} #Queretaro #CasasEnQueretaro #PropiedadesQueretaro #Shorts`;
}

module.exports = {
  generateDynamicScript,
  generatePostCaption,
  getGrammar
};
