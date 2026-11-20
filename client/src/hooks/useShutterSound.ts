import { useEffect, useState } from 'react';

const STORAGE_KEY = 'photoblock:shutter-sound';
const PREFERENCE_EVENT = 'photoblock:shutter-sound-change';

let enabled = true;
let audioContext: AudioContext | null = null;
let noiseBuffer: AudioBuffer | null = null;

function readPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

enabled = readPreference();

export function getShutterSoundEnabled(): boolean {
  return enabled;
}

export function setShutterSoundEnabled(next: boolean): void {
  enabled = next;
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Audio still works when storage is unavailable.
  }
  window.dispatchEvent(
    new CustomEvent(PREFERENCE_EVENT, { detail: next }),
  );
}

function getAudioContext(): AudioContext {
  if (!audioContext) {
    audioContext = new AudioContext({ latencyHint: 'interactive' });
  }
  return audioContext;
}

function getNoiseBuffer(context: AudioContext): AudioBuffer {
  if (noiseBuffer) return noiseBuffer;
  const length = Math.floor(context.sampleRate * 0.14);
  noiseBuffer = context.createBuffer(1, length, context.sampleRate);
  const data = noiseBuffer.getChannelData(0);
  for (let index = 0; index < length; index += 1) {
    const envelope = 1 - index / length;
    data[index] = (Math.random() * 2 - 1) * envelope;
  }
  return noiseBuffer;
}

function noiseBurst(
  context: AudioContext,
  output: AudioNode,
  when: number,
  duration: number,
  frequency: number,
  volume: number,
): void {
  const source = context.createBufferSource();
  const filter = context.createBiquadFilter();
  const gain = context.createGain();
  source.buffer = getNoiseBuffer(context);
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(frequency, when);
  filter.Q.setValueAtTime(1.1, when);
  gain.gain.setValueAtTime(0.0001, when);
  gain.gain.exponentialRampToValueAtTime(volume, when + 0.004);
  gain.gain.exponentialRampToValueAtTime(
    0.0001,
    when + duration,
  );
  source.connect(filter);
  filter.connect(gain);
  gain.connect(output);
  source.start(when);
  source.stop(when + duration + 0.01);
}

function mechanicalTick(
  context: AudioContext,
  output: AudioNode,
  when: number,
  frequency: number,
  volume: number,
): void {
  const oscillator = context.createOscillator();
  const gain = context.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(frequency, when);
  oscillator.frequency.exponentialRampToValueAtTime(
    frequency * 0.46,
    when + 0.035,
  );
  gain.gain.setValueAtTime(volume, when);
  gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.045);
  oscillator.connect(gain);
  gain.connect(output);
  oscillator.start(when);
  oscillator.stop(when + 0.05);
}

async function playShutter(): Promise<void> {
  const context = getAudioContext();
  if (context.state === 'suspended') {
    await context.resume();
  }

  const now = context.currentTime + 0.006;
  const compressor = context.createDynamicsCompressor();
  const master = context.createGain();
  compressor.threshold.setValueAtTime(-20, now);
  compressor.knee.setValueAtTime(12, now);
  compressor.ratio.setValueAtTime(4, now);
  master.gain.setValueAtTime(0.54, now);
  compressor.connect(master);
  master.connect(context.destination);

  noiseBurst(context, compressor, now, 0.032, 4300, 0.22);
  mechanicalTick(context, compressor, now, 2850, 0.042);
  noiseBurst(context, compressor, now + 0.046, 0.038, 3300, 0.13);
  mechanicalTick(context, compressor, now + 0.043, 1450, 0.02);
}

export function useShutterSound(): void {
  useEffect(() => {
    const handlePreference = (event: Event) => {
      enabled = Boolean(
        (event as CustomEvent<boolean>).detail,
      );
    };
    const handleClick = (event: MouseEvent) => {
      if (!enabled || !event.isTrusted) return;
      void playShutter().catch((error) => {
        console.warn('Unable to play shutter sound', error);
      });
    };

    window.addEventListener(PREFERENCE_EVENT, handlePreference);
    document.addEventListener('click', handleClick, true);
    return () => {
      window.removeEventListener(
        PREFERENCE_EVENT,
        handlePreference,
      );
      document.removeEventListener('click', handleClick, true);
    };
  }, []);
}

export function useShutterSoundPreference(): {
  enabled: boolean;
  toggle: () => void;
} {
  const [preference, setPreference] = useState(
    getShutterSoundEnabled,
  );

  useEffect(() => {
    const handlePreference = (event: Event) => {
      setPreference(
        Boolean((event as CustomEvent<boolean>).detail),
      );
    };
    window.addEventListener(PREFERENCE_EVENT, handlePreference);
    return () =>
      window.removeEventListener(
        PREFERENCE_EVENT,
        handlePreference,
      );
  }, []);

  return {
    enabled: preference,
    toggle: () => setShutterSoundEnabled(!preference),
  };
}
