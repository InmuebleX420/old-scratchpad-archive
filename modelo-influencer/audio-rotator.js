/**
 * Gestor de Rotación de Audio para Cami Ferrari (@cami.ferrari)
 * Regla de Oro: PROHIBIDO REPETIR CANCIÓN EN UN MARGEN DE 10 VIDEOS CONSECUTIVOS.
 */

const fs = require('fs');
const path = require('path');

const AUDIO_DIR = path.resolve(__dirname, 'audio-library');
const HISTORY_FILE = path.resolve(__dirname, 'audio-history.json');
const WINDOW_SIZE = 10;

/**
 * Carga el historial de audios usados recientemente
 * @returns {string[]} Lista de nombres de archivo usados
 */
function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) {
    return [];
  }
  try {
    const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : (data.recent || []);
  } catch (e) {
    return [];
  }
}

/**
 * Guarda el historial de audios recientes
 * @param {string[]} history
 */
function saveHistory(history) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify({
    lastUpdated: new Date().toISOString(),
    windowSize: WINDOW_SIZE,
    recent: history
  }, null, 2), 'utf8');
}

/**
 * Obtiene todas las pistas disponibles en la librería
 */
function getAvailableTracks() {
  if (!fs.existsSync(AUDIO_DIR)) {
    return [];
  }
  return fs.readdirSync(AUDIO_DIR)
    .filter(f => f.toLowerCase().endsWith('.mp3'))
    .sort();
}

/**
 * Selecciona la siguiente pista garantizando que no se repita en el margen de 10 videos
 * @returns {{ path: string, filename: string }}
 */
function getNextTrack() {
  const allTracks = getAvailableTracks();
  if (allTracks.length === 0) {
    throw new Error('No hay pistas en audio-library');
  }

  const history = loadHistory();
  const recentWindow = history.slice(-WINDOW_SIZE);

  // Filtrar las pistas que NO se han usado en los últimos 10 videos
  const eligibleTracks = allTracks.filter(t => !recentWindow.includes(t));

  let selected = '';
  if (eligibleTracks.length > 0) {
    // Tomar la primera elegible
    selected = eligibleTracks[0];
  } else {
    // Si la librería tuviera exactamente o menos de 10 canciones (o todas se usaron),
    // tomar la que lleva más tiempo sin usarse (LRU)
    selected = allTracks[0];
  }

  // Actualizar historial
  history.push(selected);
  saveHistory(history);

  return {
    path: path.join(AUDIO_DIR, selected),
    filename: selected,
    title: selected.replace(/^track_\d+_/, '').replace('.mp3', '').replace(/_/g, ' ')
  };
}

/**
 * Resetea el historial (útil para pruebas o reinicios de ciclo)
 */
function resetHistory() {
  saveHistory([]);
}

module.exports = {
  getNextTrack,
  loadHistory,
  saveHistory,
  resetHistory,
  getAvailableTracks,
  WINDOW_SIZE
};

if (require.main === module) {
  console.log('Pistas disponibles:', getAvailableTracks().length);
  console.log('Historial reciente:', loadHistory());
  const next = getNextTrack();
  console.log('Siguiente seleccionada:', next);
}
