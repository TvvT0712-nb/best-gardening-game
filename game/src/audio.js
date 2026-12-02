// All sound in Thistledown Garden is synthesised with WebAudio: short
// oscillator plucks and filtered noise, no audio files, no network.
// The context starts on the first user gesture, as browsers require.

const NOTES = { plant: 523.25, water: 392.0, harvest: 659.25, squash: 196.0, clear: 440.0, coin: 880.0, bell: 784.0, bad: 146.83 };

export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;
  let musicTimer = null;
  let musicStep = 0;

  /** A tiny pentatonic wander for the background, one soft note a beat. */
  const MELODY = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 440.0, 523.25];

  function ensure() {
    if (context) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      context = new AudioContext();
      master = context.createGain();
      master.gain.value = muted ? 0 : 0.5;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function tone(frequency, seconds, type, volume, when = 0) {
    if (!context || muted) return;
    const start = context.currentTime + when;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, start + seconds);
    oscillator.connect(gain);
    gain.connect(master);
    oscillator.start(start);
    oscillator.stop(start + seconds + 0.05);
  }

  function noise(seconds, volume, lowpass) {
    if (!context || muted) return;
    const length = Math.max(1, Math.floor(context.sampleRate * seconds));
    const buffer = context.createBuffer(1, length, context.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = context.createBufferSource();
    source.buffer = buffer;
    const filter = context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = context.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
  }

  function unlock() {
    if (ensure() && context.state === 'suspended') context.resume().catch(() => {});
  }

  function startMusic() {
    if (musicTimer !== null || !ensure()) return;
    musicTimer = window.setInterval(() => {
      if (muted) return;
      tone(MELODY[musicStep % MELODY.length], 0.9, 'sine', 0.05);
      musicStep += 1;
    }, 600);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  return {
    unlock,
    startMusic,
    stopMusic,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    get muted() {
      return muted;
    },
    plant() {
      unlock();
      tone(NOTES.plant, 0.18, 'triangle', 0.25);
      tone(NOTES.plant * 1.5, 0.22, 'triangle', 0.15, 0.06);
    },
    water() {
      unlock();
      noise(0.35, 0.2, 1200);
      tone(NOTES.water, 0.25, 'sine', 0.08, 0.05);
    },
    harvest() {
      unlock();
      tone(NOTES.harvest, 0.15, 'triangle', 0.25);
      tone(NOTES.harvest * 1.25, 0.15, 'triangle', 0.25, 0.08);
      tone(NOTES.coin, 0.3, 'triangle', 0.2, 0.16);
    },
    squash() {
      unlock();
      noise(0.12, 0.25, 500);
      tone(NOTES.squash, 0.15, 'square', 0.12);
    },
    clear() {
      unlock();
      noise(0.15, 0.18, 900);
      tone(NOTES.clear, 0.15, 'triangle', 0.15);
    },
    buy() {
      unlock();
      tone(NOTES.coin, 0.12, 'triangle', 0.2);
      tone(NOTES.coin * 1.5, 0.2, 'triangle', 0.2, 0.09);
    },
    bad() {
      unlock();
      tone(NOTES.bad, 0.2, 'square', 0.1);
    },
    bell() {
      unlock();
      tone(NOTES.bell, 0.6, 'sine', 0.2);
      tone(NOTES.bell * 1.5, 0.6, 'sine', 0.12, 0.1);
    },
    wither() {
      unlock();
      tone(220, 0.4, 'sawtooth', 0.08);
      tone(174.61, 0.5, 'sawtooth', 0.08, 0.12);
    },
  };
}
