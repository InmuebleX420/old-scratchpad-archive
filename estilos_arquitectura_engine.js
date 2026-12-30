const fs = require('fs');
const path = require('path');

const CATALOG_PATH = path.join(__dirname, 'estilos_post_de_arquitectura.json');

function loadStylesCatalog() {
  return JSON.parse(fs.readFileSync(CATALOG_PATH, 'utf8'));
}

function listArchitectureStyles() {
  const catalog = loadStylesCatalog();
  return catalog.styles.map(s => ({
    id: s.id,
    name: s.name,
    bestFor: s.bestFor,
    aspectRatios: s.aspectRatios
  }));
}

function pickArchitectureStyle(pilarOrChannel = 'construccion_personalizada', index = 0) {
  const catalog = loadStylesCatalog();
  const matches = catalog.styles.filter(s => s.bestFor.includes(pilarOrChannel));
  const pool = matches.length > 0 ? matches : catalog.styles;
  return pool[Math.abs(Number(index) || 0) % pool.length];
}

function validateCopyNoForbiddenTerms(text) {
  const catalog = loadStylesCatalog();
  const forbidden = catalog.editorialGuard?.forbiddenTerms || ['PROFECO', 'NOM-247', 'SIROC'];
  const rx = new RegExp(`\\b(${forbidden.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})\\b`, 'i');
  const m = String(text || '').match(rx);
  if (m) {
    throw new Error(`Término prohibido detectado en estilos post de arquitectura: "${m[0]}"`);
  }
  return text;
}

function buildArchitecturePrompt(styleId, vars = {}) {
  const catalog = loadStylesCatalog();
  const style = catalog.styles.find(s => s.id === styleId) || catalog.styles[0];
  const aspectRatio = vars.aspectRatio || '4:5';
  const espacio = vars.espacio || 'living room and kitchen';
  const textZone = vars.textZone || 'upper-left';

  const prompt = style.promptTemplate
    .replace(/\{aspectRatio\}/g, aspectRatio)
    .replace(/\{espacio\}/g, espacio)
    .replace(/\{textZone\}/g, textZone);

  return { style, prompt };
}

function getGeminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPaths = [
    path.join(__dirname, '.env'),
    'Z:\\usb1_1\\Descargas\\New folder\\asistente de redes sociales\\.env'
  ];
  for (const p of envPaths) {
    if (fs.existsSync(p)) {
      const m = fs.readFileSync(p, 'utf8').match(/GEMINI_API_KEY=(.+)/);
      if (m) return m[1].trim();
    }
  }
  return '';
}

async function generateArchitecturePostImage(styleId, destPath, vars = {}) {
  const apiKey = getGeminiKey();
  if (!apiKey) throw new Error('Falta GEMINI_API_KEY para generar imagen en estilos post de arquitectura.');

  const { style, prompt } = buildArchitecturePrompt(styleId, vars);
  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-3.1-flash-image:generateContent?key=${apiKey}`;

  for (let attempt = 1; attempt <= 3; attempt++) {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] })
    });
    if (res.ok) {
      const data = await res.json();
      const part = data.candidates?.[0]?.content?.parts?.find(p => p.inlineData && p.inlineData.data);
      if (part) {
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(destPath, Buffer.from(part.inlineData.data, 'base64'));
        return { destPath, styleId: style.id, styleName: style.name, prompt };
      }
    }
    await new Promise(r => setTimeout(r, 1500 * attempt));
  }
  throw new Error(`No se pudo generar imagen para el estilo ${styleId}`);
}

module.exports = {
  loadStylesCatalog,
  listArchitectureStyles,
  pickArchitectureStyle,
  validateCopyNoForbiddenTerms,
  buildArchitecturePrompt,
  generateArchitecturePostImage
};
