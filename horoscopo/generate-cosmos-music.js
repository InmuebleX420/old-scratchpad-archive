/**
 * Generador de Música Ambiental Mística y Cósmica (432Hz) para "Mi Zodiaco Hoy"
 * Crea una atmósfera cósmica, profunda, serena y relajante para los Reels de astrología.
 */

const fs = require('fs');
const path = require('path');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { execSync } = require('child_process');

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

const COSMIC_FREQUENCIES = [
  // Acordes etéreos y envolventes (Cosmic Ambient / 432Hz base)
  [108.00, 216.00, 324.00, 432.00, 540.00], // Armónicos de 432Hz
  [96.00, 192.00, 288.00, 384.00, 480.00],
  [114.00, 228.00, 342.00, 456.00, 570.00],
  [108.00, 162.00, 270.00, 324.00, 432.00]
];

function generateCosmicMusic(outputPath, durationSec = 60) {
  const assetsDir = path.dirname(outputPath);
  if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

  const wavPath = outputPath.replace(/\.mp3$/i, '_temp.wav');
  const sampleRate = 44100;
  const numSamples = Math.floor(sampleRate * durationSec);
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  // Cabecera WAV RIFF
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  const chordDuration = 12; // Cada acorde dura 12 segundos
  let offset = 44;

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / chordDuration) % COSMIC_FREQUENCIES.length;
    const nextChordIdx = (chordIdx + 1) % COSMIC_FREQUENCIES.length;
    const chordProgress = (t % chordDuration) / chordDuration;

    // Crossfade suave entre acordes
    const blendNext = Math.sin(chordProgress * Math.PI * 0.5);
    const blendCurr = Math.cos(chordProgress * Math.PI * 0.5);

    const currChord = COSMIC_FREQUENCIES[chordIdx];
    const nextChord = COSMIC_FREQUENCIES[nextChordIdx];

    let left = 0;
    let right = 0;

    // Sintetizador de pad cósmico con modulación LFO
    const lfo = 1.0 + 0.15 * Math.sin(2 * Math.PI * 0.1 * t);

    for (let f = 0; f < currChord.length; f++) {
      const amp = 0.14 / (f + 1);
      const phaseOffset = f * 0.5;
      const s1 = Math.sin(2 * Math.PI * currChord[f] * t + phaseOffset);
      const s2 = Math.sin(2 * Math.PI * nextChord[f] * t + phaseOffset);
      const mixed = (s1 * blendCurr + s2 * blendNext) * amp * lfo;

      // Paneo estéreo espacial
      left += mixed * (0.8 + 0.2 * Math.sin(t * 0.3 + f));
      right += mixed * (0.8 + 0.2 * Math.cos(t * 0.3 + f));
    }

    // Campana cósmica / brillo estelar sutil cada 6 segundos
    const chimePeriod = 6.0;
    const chimeTime = t % chimePeriod;
    if (chimeTime < 3.0) {
      const chimeDecay = Math.exp(-chimeTime * 1.8);
      const chimeFreq = 864.0 + (chordIdx * 54.0);
      const chimeWave = Math.sin(2 * Math.PI * chimeFreq * chimeTime) * chimeDecay * 0.08;
      left += chimeWave;
      right += chimeWave * 0.9;
    }

    // Fade in (2s) y Fade out (3s)
    let masterEnvelope = 1.0;
    if (t < 2.0) masterEnvelope = t / 2.0;
    if (t > durationSec - 3.0) masterEnvelope = Math.max(0, (durationSec - t) / 3.0);

    const leftSample = Math.max(-1, Math.min(1, left * masterEnvelope * 0.85));
    const rightSample = Math.max(-1, Math.min(1, right * masterEnvelope * 0.85));

    buffer.writeInt16LE(Math.floor(leftSample * 32767), offset);
    buffer.writeInt16LE(Math.floor(rightSample * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(wavPath, buffer);

  // Convertir a MP3 optimizado y con reverb ambiental mediante FFmpeg
  const cmd = `"${getFfmpegBin()}" -y -i "${wavPath}" -af "aecho=0.8:0.88:800|1400:0.4|0.25,lowpass=f=2800" -c:a libmp3lame -b:a 192k "${outputPath}"`;
  execSync(cmd, { stdio: 'ignore' });

  if (fs.existsSync(wavPath)) fs.unlinkSync(wavPath);
  console.log(`🌌 Música cósmica generada: ${outputPath} (${durationSec}s)`);
  return outputPath;
}

if (require.main === module) {
  const target = path.join(__dirname, 'assets', 'ambient_mystic_cosmos.mp3');
  generateCosmicMusic(target, 75);
}

module.exports = { generateCosmicMusic };
