const fs = require('fs');
const path = require('path');
let ffmpeg = null;
try { ffmpeg = require('@ffmpeg-installer/ffmpeg'); } catch (e) {}
const { execSync } = require('child_process');

function getFfmpegBin() {
  return process.env.FFMPEG_PATH || (fs.existsSync('/usr/bin/ffmpeg') ? '/usr/bin/ffmpeg' : (ffmpeg && ffmpeg.path) || 'ffmpeg');
}

// 12 modos y atmósferas sagradas de templo para que cada Reel tenga su propia identidad musical
const SACRED_MODES = [
  {
    name: 'Catedral Dorada (Re Mayor Lidio - Cálido y Luminoso)',
    chords: [
      [146.83, 220.00, 293.66, 369.99, 440.00], // D
      [164.81, 246.94, 329.63, 415.30, 493.88], // E
      [146.83, 220.00, 277.18, 369.99, 440.00], // Dmaj7
      [110.00, 220.00, 277.18, 329.63, 440.00]  // A
    ],
    melodyNotes: [587.33, 659.25, 739.99, 880.00, 739.99, 659.25, 587.33, 440.00],
    timbre: 'organ_harp',
    lowpass: 2400
  },
  {
    name: 'Monasterio Antiguo (La Eólico Gregoriano - Profundo y Contemplativo)',
    chords: [
      [110.00, 164.81, 220.00, 261.63, 329.63], // Am
      [130.81, 196.00, 261.63, 329.63, 392.00], // C
      [146.83, 220.00, 293.66, 349.23, 440.00], // Dm
      [110.00, 164.81, 220.00, 329.63, 440.00]  // A5
    ],
    melodyNotes: [440.00, 523.25, 493.88, 392.00, 440.00, 329.63, 392.00, 440.00],
    timbre: 'choir_bowls',
    lowpass: 1850
  },
  {
    name: 'Santuario de Paz (Fa Mayor Pastoral - Flauta de Templo y Cuencos)',
    chords: [
      [174.61, 261.63, 349.23, 440.00, 523.25], // F
      [146.83, 220.00, 293.66, 349.23, 440.00], // Dm7
      [116.54, 233.08, 293.66, 349.23, 440.00], // Bbmaj7
      [130.81, 196.00, 261.63, 349.23, 392.00]  // Csus4
    ],
    melodyNotes: [523.25, 587.33, 698.46, 659.25, 523.25, 440.00, 392.00, 523.25],
    timbre: 'flute_pad',
    lowpass: 2600
  },
  {
    name: 'Capilla del Alba (Do Mayor Celestial - Cuerdas Suaves y Campanas)',
    chords: [
      [130.81, 196.00, 261.63, 329.63, 493.88], // Cmaj7
      [110.00, 164.81, 220.00, 261.63, 392.00], // Am7
      [174.61, 261.63, 329.63, 440.00, 523.25], // Fmaj7
      [196.00, 246.94, 293.66, 392.00, 493.88]  // G
    ],
    melodyNotes: [659.25, 587.33, 523.25, 392.00, 440.00, 523.25, 587.33, 523.25],
    timbre: 'strings_chimes',
    lowpass: 2300
  },
  {
    name: 'Abadía Silenciosa (Re Dórico Sacro - Armonio y Salterio)',
    chords: [
      [146.83, 220.00, 293.66, 349.23, 440.00], // Dm
      [130.81, 196.00, 261.63, 329.63, 392.00], // C
      [196.00, 293.66, 392.00, 493.88, 587.33], // G
      [146.83, 220.00, 293.66, 440.00, 587.33]  // D5
    ],
    melodyNotes: [587.33, 523.25, 440.00, 493.88, 392.00, 440.00, 349.23, 293.66],
    timbre: 'organ_harp',
    lowpass: 2000
  },
  {
    name: 'Luz del Sagrario (Mi Bemol Mayor - Cálido y Solemne)',
    chords: [
      [155.56, 233.08, 311.13, 392.00, 466.16], // Eb
      [130.81, 196.00, 261.63, 311.13, 392.00], // Cm7
      [103.83, 207.65, 261.63, 311.13, 392.00], // Abmaj7
      [116.54, 174.61, 233.08, 293.66, 349.23]  // Bb
    ],
    melodyNotes: [466.16, 523.25, 622.25, 587.33, 466.16, 392.00, 349.23, 466.16],
    timbre: 'choir_bowls',
    lowpass: 2100
  }
];

function generateUniqueTempleTrack(slotIndex = 1, outputMp3Path, durationSec = 12) {
  const assetsDir = path.join(__dirname, 'assets');
  if (!fs.existsSync(assetsDir)) fs.mkdirSync(assetsDir, { recursive: true });

  const mp3Path = outputMp3Path || path.join(assetsDir, `temple_meditation_slot_${slotIndex}.mp3`);
  const wavPath = mp3Path.replace(/\.mp3$/i, '_raw.wav');

  const modeIdx = (slotIndex - 1) % SACRED_MODES.length;
  const mode = SACRED_MODES[modeIdx];

  // Pequeña variación de afinación entre 432Hz y 440Hz según el slot para dar aún más singularidad
  const pitchFactor = 0.98 + ((slotIndex * 7) % 5) * 0.01;

  const sampleRate = 44100;
  const numSamples = sampleRate * durationSec;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numSamples * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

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

  const chordDuration = durationSec / 4; // 4 acordes suaves a lo largo del Reel

  // Notas melódicas espaciadas (arpa de templo / cuenco / campana suave)
  const melodyEvents = [];
  const numNotes = 6;
  const spacing = (durationSec - 2.0) / numNotes;
  for (let n = 0; n < numNotes; n++) {
    const noteIdx = (n + slotIndex) % mode.melodyNotes.length;
    melodyEvents.push({
      start: 0.6 + n * spacing,
      freq: mode.melodyNotes[noteIdx] * pitchFactor,
      amp: 0.11,
      decay: mode.timbre === 'organ_harp' ? 2.4 : 3.6,
      pan: 0.3 + ((n * 37) % 40) / 100
    });
  }

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;

    // Envolvente global fade-in / fade-out
    let globalEnv = 1.0;
    if (t < 1.2) globalEnv = t / 1.2;
    else if (t > durationSec - 2.0) globalEnv = (durationSec - t) / 2.0;

    // Interpolación suave (crossfade) entre los 4 acordes de la progresión
    const exactChordPos = Math.min(3.999, t / chordDuration);
    const cIdx1 = Math.floor(exactChordPos);
    const cIdx2 = Math.min(3, cIdx1 + 1);
    const frac = exactChordPos - cIdx1;
    // Curva suave de transición entre acordes
    const mix2 = 0.5 - 0.5 * Math.cos(Math.PI * frac);
    const mix1 = 1.0 - mix2;

    const chord1 = mode.chords[cIdx1];
    const chord2 = mode.chords[cIdx2];

    let left = 0;
    let right = 0;

    for (let v = 0; v < chord1.length; v++) {
      const f1 = chord1[v] * pitchFactor;
      const f2 = chord2[v] * pitchFactor;
      const lfo = 0.80 + 0.20 * Math.sin(2 * Math.PI * (0.12 + v * 0.03) * t + v);
      const voiceAmp = (0.13 - v * 0.015) * lfo;

      // Onda cálida según el timbre del modo
      const overtoneWeight = mode.timbre === 'flute_pad' ? 0.12 : mode.timbre === 'strings_chimes' ? 0.35 : 0.22;

      const s1L = Math.sin(2 * Math.PI * (f1 - 0.15) * t) + overtoneWeight * Math.sin(4 * Math.PI * f1 * t);
      const s1R = Math.sin(2 * Math.PI * (f1 + 0.15) * t) + overtoneWeight * Math.sin(4 * Math.PI * f1 * t);

      const s2L = Math.sin(2 * Math.PI * (f2 - 0.15) * t) + overtoneWeight * Math.sin(4 * Math.PI * f2 * t);
      const s2R = Math.sin(2 * Math.PI * (f2 + 0.15) * t) + overtoneWeight * Math.sin(4 * Math.PI * f2 * t);

      const sigL = s1L * mix1 + s2L * mix2;
      const sigR = s1R * mix1 + s2R * mix2;

      const pan = 0.25 + (v / chord1.length) * 0.5;
      left += sigL * voiceAmp * (1 - pan * 0.4);
      right += sigR * voiceAmp * (0.6 + pan * 0.4);
    }

    // Melodía contemplativa (arpa sagrada / cuencos / celesta de templo)
    for (const ev of melodyEvents) {
      if (t >= ev.start) {
        const dt = t - ev.start;
        if (dt < ev.decay * 3) {
          const attack = Math.min(1.0, dt / 0.04);
          const env = attack * Math.exp(-dt / ev.decay);
          const harmonic = mode.timbre === 'organ_harp'
            ? 0.4 * Math.sin(2 * Math.PI * ev.freq * 2.0 * dt) * Math.exp(-dt * 2.0)
            : 0.28 * Math.sin(2 * Math.PI * ev.freq * 2.756 * dt) * Math.exp(-dt * 1.4);
          const noteSig = (Math.sin(2 * Math.PI * ev.freq * dt) + harmonic) * ev.amp * env;
          left += noteSig * (1 - ev.pan * 0.35);
          right += noteSig * (0.65 + ev.pan * 0.35);
        }
      }
    }

    const finalL = Math.max(-0.95, Math.min(0.95, left * globalEnv));
    const finalR = Math.max(-0.95, Math.min(0.95, right * globalEnv));

    buffer.writeInt16LE(Math.round(finalL * 32767), offset);
    buffer.writeInt16LE(Math.round(finalR * 32767), offset + 2);
    offset += 4;
  }

  fs.writeFileSync(wavPath, buffer);

  const af = `lowpass=f=${mode.lowpass},aecho=0.8:0.86:190|380:0.28|0.20,volume=0.90`;
  execSync(`"${getFfmpegBin()}" -y -i "${wavPath}" -af "${af}" -c:a libmp3lame -b:a 192k "${mp3Path}"`, { stdio: 'ignore' });
  fs.unlinkSync(wavPath);

  console.log(`🎵 Música única generada para Reel #${slotIndex} [${mode.name}] -> ${path.basename(mp3Path)}`);
  return mp3Path;
}

module.exports = {
  generateUniqueTempleTrack,
  SACRED_MODES
};

if (require.main === module) {
  generateUniqueTempleTrack(1);
  generateUniqueTempleTrack(2);
  generateUniqueTempleTrack(3);
}
