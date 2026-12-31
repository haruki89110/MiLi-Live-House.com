/**
 * MiLi の Live House — Built-in Original Music Demo Synthesizer
 * Generates warm, musical multi-instrument WAV demos in memory so <audio> players
 * and interactive work previews play real music across all pages with zero external audio failures.
 */
(function (global) {
  'use strict';

  const SAMPLE_RATE = 22050;
  const NOTE_MAP = {
    C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5,
    'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11
  };

  function noteToFreq(note) {
    if (!note || note === '-') return 0;
    const m = /^([A-G][#b]?)(-?\d)$/.exec(note);
    if (!m) return 0;
    const midi = (parseInt(m[2], 10) + 1) * 12 + NOTE_MAP[m[1]];
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  const TRACKS = {
    'sweet-breeze': {
      title: '甜點嶼的微風 (Original Demo)',
      bpm: 108,
      bars: 8,
      chords: [
        ['F3', 'A3', 'C4', 'E4'],
        ['G3', 'B3', 'D4', 'F4'],
        ['E3', 'G3', 'B3', 'D4'],
        ['A3', 'C4', 'E4', 'G4'],
        ['D3', 'F3', 'A3', 'C4'],
        ['G3', 'B3', 'D4', 'F4'],
        ['C3', 'E3', 'G3', 'B3'],
        ['C3', 'E3', 'G3', 'A3']
      ],
      bass: ['F2', 'F2', 'G2', 'G2', 'E2', 'E2', 'A2', 'A2', 'D2', 'D2', 'G2', 'G2', 'C2', 'G2', 'C2', 'G2'],
      melody: [
        'C5', '-', 'E5', 'G5', 'A5', '-', 'G5', 'E5',
        'D5', '-', 'F5', 'A5', 'G5', '-', 'F5', 'D5',
        'E5', '-', 'G5', 'B5', 'A5', '-', 'G5', 'E5',
        'C5', 'D5', 'E5', 'G5', 'E5', '-', 'D5', '-',
        'F5', '-', 'A5', 'G5', 'F5', 'E5', 'D5', 'C5',
        'D5', '-', 'G5', 'F5', 'E5', '-', 'D5', 'B4',
        'C5', '-', 'E5', 'G5', 'C6', '-', 'B5', 'G5',
        'A5', 'G5', 'E5', 'D5', 'C5', '-', '-', '-'
      ],
      style: 'breeze'
    },
    'citrus-soda': {
      title: '柑橘汽水夜曲 (City-Pop Demo)',
      bpm: 114,
      bars: 8,
      chords: [
        ['D3', 'F#3', 'A3', 'C#4'],
        ['C#3', 'E3', 'G#3', 'B3'],
        ['B2', 'D3', 'F#3', 'A3'],
        ['E3', 'G#3', 'B3', 'D4'],
        ['G3', 'B3', 'D4', 'F#4'],
        ['F#3', 'A3', 'C#4', 'E4'],
        ['E3', 'G3', 'B3', 'D4'],
        ['A3', 'C#4', 'E4', 'G4']
      ],
      bass: ['D2', 'A2', 'C#2', 'G#2', 'B1', 'F#2', 'E2', 'B2', 'G2', 'D3', 'F#2', 'C#3', 'E2', 'B2', 'A2', 'E2'],
      melody: [
        'F#5', '-', 'A5', 'C#6', 'B5', 'A5', 'F#5', '-',
        'E5', '-', 'G#5', 'B5', 'A5', 'G#5', 'E5', '-',
        'D5', '-', 'F#5', 'A5', 'B5', '-', 'A5', 'F#5',
        'G#5', 'A5', 'B5', '-', 'E5', '-', 'F#5', '-',
        'B5', '-', 'D6', 'C#6', 'B5', 'A5', 'F#5', 'D5',
        'A5', '-', 'C#6', 'B5', 'A5', 'F#5', 'E5', '-',
        'G5', 'F#5', 'E5', 'D5', 'E5', '-', 'F#5', 'G5',
        'A5', '-', 'E5', 'F#5', 'A5', '-', '-', '-'
      ],
      style: 'citypop'
    },
    'love-trial-bass': {
      title: '戀愛裁判 (Bass Groove Cover Demo)',
      bpm: 124,
      bars: 8,
      chords: [
        ['A3', 'C4', 'E4', 'G4'],
        ['F3', 'A3', 'C4', 'E4'],
        ['G3', 'B3', 'D4', 'F4'],
        ['E3', 'G#3', 'B3', 'D4'],
        ['A3', 'C4', 'E4', 'G4'],
        ['D3', 'F3', 'A3', 'C4'],
        ['F3', 'A3', 'C4', 'E4'],
        ['E3', 'G#3', 'B3', 'E4']
      ],
      bass: ['A2', 'E2', 'F2', 'C2', 'G2', 'D2', 'E2', 'B2', 'A2', 'G2', 'D2', 'A2', 'F2', 'G2', 'E2', 'E2'],
      melody: [
        'A5', 'G5', 'E5', '-', 'A5', 'B5', 'C6', '-',
        'A5', 'G5', 'F5', 'E5', 'C5', '-', 'F5', 'A5',
        'G5', '-', 'B5', 'A5', 'G5', 'F5', 'D5', '-',
        'E5', 'G#5', 'B5', 'D6', 'C6', 'B5', 'G#5', '-',
        'A5', 'C6', 'B5', 'A5', 'E5', '-', 'A5', 'B5',
        'D6', '-', 'C6', 'A5', 'F5', '-', 'D5', 'E5',
        'F5', 'G5', 'A5', 'C6', 'B5', 'A5', 'G5', 'F5',
        'E5', '-', 'G#5', 'B5', 'A5', '-', '-', '-'
      ],
      style: 'bass'
    },
    'starlight-acoustic': {
      title: '星光甜點歌回 (Acoustic Live Demo)',
      bpm: 94,
      bars: 8,
      chords: [
        ['C3', 'E3', 'G3', 'B3'],
        ['G3', 'B3', 'D4', 'F#4'],
        ['A3', 'C4', 'E4', 'G4'],
        ['E3', 'G3', 'B3', 'D4'],
        ['F3', 'A3', 'C4', 'E4'],
        ['C3', 'E3', 'G3', 'B3'],
        ['D3', 'F3', 'A3', 'C4'],
        ['G3', 'B3', 'D4', 'G4']
      ],
      bass: ['C2', 'G2', 'G2', 'D2', 'A2', 'E2', 'E2', 'B2', 'F2', 'C2', 'C2', 'G2', 'D2', 'A2', 'G2', 'D2'],
      melody: [
        'E5', '-', 'G5', 'C6', 'B5', '-', 'G5', '-',
        'D5', '-', 'G5', 'B5', 'A5', '-', 'G5', '-',
        'C5', '-', 'E5', 'A5', 'G5', '-', 'E5', '-',
        'B4', '-', 'E5', 'G5', 'F#5', '-', 'E5', '-',
        'A4', '-', 'C5', 'F5', 'E5', '-', 'C5', '-',
        'G4', '-', 'C5', 'E5', 'D5', '-', 'C5', '-',
        'D5', 'E5', 'F5', 'A5', 'G5', '-', 'F5', 'E5',
        'D5', '-', 'G5', 'B5', 'C6', '-', '-', '-'
      ],
      style: 'acoustic'
    }
  };

  const blobUrlCache = {};

  function addNote(buf, startSec, durSec, freq, amp, type) {
    if (!freq || durSec <= 0) return;
    const startIdx = Math.floor(startSec * SAMPLE_RATE);
    const len = Math.floor(durSec * SAMPLE_RATE);
    const endIdx = Math.min(buf.length, startIdx + len);
    const twoPiF = 2 * Math.PI * freq;

    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / SAMPLE_RATE;
      const norm = t / durSec;
      let env = 1;
      let sample = 0;

      if (type === 'rhodes') {
        env = Math.min(1, t / 0.015) * Math.exp(-t * 2.1) * (1 - Math.pow(norm, 6));
        sample = Math.sin(twoPiF * t) * 0.72 +
                 Math.sin(twoPiF * 2 * t) * 0.22 * Math.exp(-t * 5) +
                 Math.sin(twoPiF * 3 * t) * 0.08 * Math.exp(-t * 9);
      } else if (type === 'bass') {
        env = Math.min(1, t / 0.008) * Math.exp(-t * 3.2) * (1 - Math.pow(norm, 8));
        sample = Math.sin(twoPiF * t) * 0.78 +
                 Math.sin(twoPiF * 2 * t) * 0.34 * Math.exp(-t * 4.5) +
                 Math.sin(twoPiF * 3 * t) * 0.14 * Math.exp(-t * 8);
      } else if (type === 'bell') {
        env = Math.min(1, t / 0.006) * Math.exp(-t * 4.2);
        sample = Math.sin(twoPiF * t) * 0.65 +
                 Math.sin(twoPiF * 2 * t) * 0.22 * Math.exp(-t * 6) +
                 Math.sin(twoPiF * 4 * t) * 0.10 * Math.exp(-t * 11);
      } else if (type === 'pluck') {
        env = Math.min(1, t / 0.005) * Math.exp(-t * 3.6);
        sample = Math.sin(twoPiF * t) * 0.62 +
                 Math.sin(twoPiF * 2 * t) * 0.28 * Math.exp(-t * 5) +
                 Math.sin(twoPiF * 3 * t) * 0.14 * Math.exp(-t * 9);
      }
      buf[i] += sample * env * amp;
    }
  }

  function addPercussion(buf, startSec, kind, amp) {
    const startIdx = Math.floor(startSec * SAMPLE_RATE);
    const dur = kind === 'kick' ? 0.14 : 0.045;
    const endIdx = Math.min(buf.length, startIdx + Math.floor(dur * SAMPLE_RATE));
    let seed = (startIdx * 1103515245 + 12345) & 0x7fffffff;

    for (let i = startIdx; i < endIdx; i++) {
      const t = (i - startIdx) / SAMPLE_RATE;
      if (kind === 'kick') {
        const f = 135 * Math.exp(-t * 28) + 46;
        const env = Math.exp(-t * 22);
        buf[i] += Math.sin(2 * Math.PI * f * t) * env * amp;
      } else {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        const noise = (seed / 0x7fffffff) * 2 - 1;
        const env = Math.exp(-t * 68);
        buf[i] += noise * env * amp;
      }
    }
  }

  function encodeWav(floatBuf) {
    const numSamples = floatBuf.length;
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);

    function writeStr(offset, s) {
      for (let i = 0; i < s.length; i++) view.setUint8(offset + i, s.charCodeAt(i));
    }

    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true); // PCM
    view.setUint16(22, 1, true); // Mono
    view.setUint32(24, SAMPLE_RATE, true);
    view.setUint32(28, SAMPLE_RATE * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);

    // Gentle normalization / soft clip
    let peak = 0.01;
    for (let i = 0; i < numSamples; i++) {
      const a = Math.abs(floatBuf[i]);
      if (a > peak) peak = a;
    }
    const scale = Math.min(0.88 / peak, 1.0);
    let offset = 44;
    for (let i = 0; i < numSamples; i++) {
      let s = Math.tanh(floatBuf[i] * scale * 1.15);
      view.setInt16(offset, Math.max(-1, Math.min(1, s)) * 32767, true);
      offset += 2;
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function synthesizeTrack(trackId) {
    const spec = TRACKS[trackId] || TRACKS['sweet-breeze'];
    const beatDur = 60 / spec.bpm;
    const barDur = beatDur * 4;
    const totalSec = spec.bars * barDur + 0.6;
    const buf = new Float32Array(Math.floor(totalSec * SAMPLE_RATE));

    // 1. Chords
    spec.chords.forEach((chord, barIdx) => {
      const barStart = barIdx * barDur;
      if (spec.style === 'acoustic') {
        chord.forEach((n, ni) => {
          addNote(buf, barStart + ni * (beatDur * 0.5), beatDur * 2.2, noteToFreq(n), 0.14, 'pluck');
          addNote(buf, barStart + beatDur * 2 + ni * (beatDur * 0.5), beatDur * 1.8, noteToFreq(n), 0.11, 'pluck');
        });
      } else if (spec.style === 'bass') {
        [0, 1.5, 2.5].forEach((beatOff) => {
          chord.forEach((n) => {
            addNote(buf, barStart + beatOff * beatDur, beatDur * 0.85, noteToFreq(n), 0.09, 'rhodes');
          });
        });
      } else {
        chord.forEach((n, ni) => {
          addNote(buf, barStart + ni * 0.02, barDur * 0.96, noteToFreq(n), 0.11, 'rhodes');
        });
        if (spec.style === 'citypop') {
          chord.forEach((n) => {
            addNote(buf, barStart + beatDur * 2.5, beatDur * 1.1, noteToFreq(n), 0.07, 'rhodes');
          });
        }
      }
    });

    // 2. Bassline
    const bassStep = barDur / 2;
    spec.bass.forEach((n, idx) => {
      const t = idx * bassStep;
      const amp = spec.style === 'bass' ? 0.34 : 0.24;
      addNote(buf, t, bassStep * 0.88, noteToFreq(n), amp, 'bass');
      if (spec.style === 'bass' || spec.style === 'citypop') {
        addNote(buf, t + bassStep * 0.5, bassStep * 0.42, noteToFreq(n) * 2, amp * 0.48, 'bass');
      }
    });

    // 3. Lead Melody
    const melStep = beatDur / 2;
    const melType = spec.style === 'acoustic' ? 'pluck' : 'bell';
    spec.melody.forEach((n, idx) => {
      if (n && n !== '-') {
        addNote(buf, idx * melStep, melStep * 1.75, noteToFreq(n), 0.22, melType);
      }
    });

    // 4. Soft rhythmic groove
    if (spec.style !== 'acoustic') {
      const totalBeats = spec.bars * 4;
      for (let b = 0; b < totalBeats; b++) {
        const t = b * beatDur;
        if (b % 2 === 0) addPercussion(buf, t, 'kick', spec.style === 'bass' ? 0.26 : 0.18);
        addPercussion(buf, t + beatDur * 0.5, 'hat', 0.055);
        if (b % 4 === 1 || b % 4 === 3) addPercussion(buf, t, 'hat', 0.09);
      }
    }

    // Gentle fade out at end
    const fadeSamples = Math.floor(0.35 * SAMPLE_RATE);
    for (let i = 0; i < fadeSamples && i < buf.length; i++) {
      buf[buf.length - 1 - i] *= i / fadeSamples;
    }

    return URL.createObjectURL(encodeWav(buf));
  }

  function getTrackUrl(trackId) {
    const key = TRACKS[trackId] ? trackId : 'sweet-breeze';
    if (!blobUrlCache[key]) {
      blobUrlCache[key] = synthesizeTrack(key);
    }
    return blobUrlCache[key];
  }

  let sharedAudio = null;
  let sharedTrackId = null;

  function playPreview(trackId, onEnd) {
    const url = getTrackUrl(trackId);
    if (!sharedAudio) {
      sharedAudio = new Audio();
    }
    if (sharedTrackId === trackId && !sharedAudio.paused) {
      sharedAudio.pause();
      return false;
    }
    sharedAudio.src = url;
    sharedTrackId = trackId;
    sharedAudio.onended = () => { if (typeof onEnd === 'function') onEnd(); };
    sharedAudio.play().catch(() => {});
    return true;
  }

  function stopPreview() {
    if (sharedAudio) {
      sharedAudio.pause();
      sharedAudio.currentTime = 0;
    }
    sharedTrackId = null;
  }

  function attachAudioElements() {
    document.querySelectorAll('audio[data-mili-track]').forEach((el) => {
      if (el.dataset.miliLoaded) return;
      const trackId = el.getAttribute('data-mili-track');
      const url = getTrackUrl(trackId);
      el.src = url;
      el.dataset.miliLoaded = '1';
    });
  }

  global.MiLiAudio = {
    TRACKS,
    getTrackUrl,
    playPreview,
    stopPreview,
    attachAudioElements
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', attachAudioElements);
  } else {
    attachAudioElements();
  }
})(window);
