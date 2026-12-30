const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

function getFfmpegPath() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  const p1 = 'z:\\usb1_1\\Descargas\\New folder\\asistente de redes sociales\\node_modules\\@ffmpeg-installer\\win32-x64\\ffmpeg.exe';
  if (fs.existsSync(p1)) return p1;
  if (fs.existsSync('/usr/bin/ffmpeg')) return '/usr/bin/ffmpeg';
  try { return require('@ffmpeg-installer/ffmpeg').path; } catch(e) { return 'ffmpeg'; }
}
const ffmpeg = { path: getFfmpegPath() };

// Progresiones electrónicas corporativas / cyber-tech limpias y modernas (libres de derechos)
const TECH_MODES = [
  { name: 'Cyber Pulse en La Menor (Tech B2B)', freqs: [110.00, 164.81, 220.00, 261.63, 329.63, 440.00] },
  { name: 'Executive Momentum en Do Mayor', freqs: [130.81, 196.00, 261.63, 329.63, 392.00, 523.25] },
  { name: 'SaaS Horizon en Re Menor', freqs: [146.83, 220.00, 293.66, 349.23, 440.00, 587.33] },
  { name: 'Digital Scale en Mi Menor', freqs: [164.81, 246.94, 329.63, 392.00, 493.88, 659.25] },
  { name: 'AI Neural Flow en Fa Mayor', freqs: [174.61, 261.63, 349.23, 440.00, 523.25, 698.46] },
  { name: 'Quantum Closer en Sol Mayor', freqs: [196.00, 293.66, 392.00, 493.88, 587.33, 783.99] }
];

function generateUniqueTechTrack(slotIndex, outPath, durationSec = 15) {
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 5000) {
    return outPath;
  }

  const dir = path.dirname(outPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const mode = TECH_MODES[(slotIndex - 1) % TECH_MODES.length];
  const f = mode.freqs;
  const fadeOut = Math.max(1, durationSec - 2.0).toFixed(1);

  // Sintetizador cálido con pulso rítmico sutil para no competir con la voz de Alex
  const aeval = [
    `0.12*sin(2*PI*${f[0]}*t)*(0.65+0.35*sin(2*PI*2.0*t))`,
    `0.09*sin(2*PI*${f[1]}*t)`,
    `0.08*sin(2*PI*${f[2]}*t)*(0.5+0.5*cos(2*PI*1.0*t))`,
    `0.06*sin(2*PI*${f[3]}*t)*(0.5+0.5*sin(2*PI*0.5*t))`,
    `0.04*sin(2*PI*${f[4]}*t)*(0.5+0.5*sin(2*PI*4.0*t))`
  ].join('+');

  const filter = [
    `aevalsrc='${aeval}:s=44100:d=${durationSec}'`,
    `lowpass=f=1800`,
    `aecho=0.8:0.85:180|360:0.25|0.18`,
    `afade=t=in:st=0:d=0.8`,
    `afade=t=out:st=${fadeOut}:d=1.8`,
    `volume=0.85`
  ].join(',');

  const cmd = `"${ffmpeg.path}" -y -f lavfi -i "${filter}" -c:a libmp3lame -b:a 192k "${outPath}"`;
  execSync(cmd, { stdio: 'ignore' });
  return outPath;
}

module.exports = { TECH_MODES, generateUniqueTechTrack };
