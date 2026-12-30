/**
 * XIMENA CLOTHES — Radar Gratuito de Tendencias (Moda, Maquillaje & Skincare)
 * Lee feeds RSS públicos de Google News (sin API key, 100% gratuito),
 * detecta temas virales alineados a Ximena Clothes y actualiza trends_latest.json.
 */
const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const TRENDS_OUT = path.join(ROOT, 'trends_latest.json');

const FEEDS = [
  { cat: 'moda', url: 'https://news.google.com/rss/search?q=tendencias+moda+outfits+casual+chic&hl=es-419&gl=MX&ceid=MX:es-419' },
  { cat: 'maquillaje', url: 'https://news.google.com/rss/search?q=tendencias+maquillaje+rubor+labiales&hl=es-419&gl=MX&ceid=MX:es-419' },
  { cat: 'skincare', url: 'https://news.google.com/rss/search?q=skincare+rutina+viral+piel+luminosa&hl=es-419&gl=MX&ceid=MX:es-419' }
];

const KEYWORDS = [
  'blazer', 'denim', 'botas', 'mocasines', 'neutros', 'minimalista', 'shein', 'casual chic',
  'rubor', 'lip oil', 'gloss', 'skincare', 'protector solar', 'hidratante', 'glow',
  'rare beauty', 'dior', 'fenty', 'mac', 'nyx', 'avene', 'chanel', 'yuya'
];

async function fetchRssTitles(url) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const xml = await res.text();
  const titles = [];
  const rx = /<item>[\s\S]*?<title>(?:<!\[CDATA\[)?([\s\S]*?)(?:\]\]>)?<\/title>/g;
  let m;
  while ((m = rx.exec(xml)) !== null && titles.length < 8) {
    const clean = m[1].replace(/\s+-\s+[^-]+$/, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').trim();
    if (clean.length > 12) titles.push(clean);
  }
  return titles;
}

async function main() {
  const results = {};
  const matchedKeywords = new Set();

  for (const f of FEEDS) {
    try {
      const titles = await fetchRssTitles(f.url);
      results[f.cat] = titles;
      const joined = titles.join(' ').toLowerCase();
      for (const kw of KEYWORDS) {
        if (joined.includes(kw)) matchedKeywords.add(kw);
      }
      console.log(`📡 [${f.cat}] ${titles.length} titulares leídos.`);
    } catch (e) {
      console.warn(`⚠️ [${f.cat}] error leyendo RSS: ${e.message}`);
      results[f.cat] = [];
    }
  }

  const payload = {
    updatedAt: new Date().toISOString(),
    detectedKeywords: Array.from(matchedKeywords),
    headlines: results
  };
  fs.writeFileSync(TRENDS_OUT, JSON.stringify(payload, null, 2));
  console.log('✅ Tendencias actualizadas en:', TRENDS_OUT);
}

main().catch(e => { console.error('❌', e.message); process.exit(1); });
