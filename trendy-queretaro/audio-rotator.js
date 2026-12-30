const fs = require('fs');
const path = require('path');

const AUDIO_DIR = path.resolve(__dirname, 'audio-library');
const HISTORY_FILE = path.resolve(__dirname, 'audio-history.json');
const WINDOW_SIZE = 8;

function getAvailableTracks() {
  if (!fs.existsSync(AUDIO_DIR)) return [];
  return fs.readdirSync(AUDIO_DIR)
    .filter(f => f.toLowerCase().endsWith('.mp3'))
    .sort();
}

function loadHistory() {
  if (!fs.existsSync(HISTORY_FILE)) return [];
  try {
    const raw = fs.readFileSync(HISTORY_FILE, 'utf8');
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : (data.recent || []);
  } catch (e) {
    return [];
  }
}

function saveHistory(history) {
  fs.writeFileSync(HISTORY_FILE, JSON.stringify({
    lastUpdated: new Date().toISOString(),
    windowSize: WINDOW_SIZE,
    recent: history
  }, null, 2), 'utf8');
}

function getNextLofiTrack() {
  const tracks = getAvailableTracks();
  if (tracks.length === 0) return null;
  const history = loadHistory();
  const available = tracks.filter(t => !history.includes(t));
  const pool = available.length > 0 ? available : tracks;
  const chosen = pool[Math.floor(Math.random() * pool.length)];

  const updatedHistory = [...history, chosen].slice(-WINDOW_SIZE);
  saveHistory(updatedHistory);

  return {
    filename: chosen,
    path: path.join(AUDIO_DIR, chosen)
  };
}

module.exports = {
  getNextLofiTrack,
  getAvailableTracks
};
