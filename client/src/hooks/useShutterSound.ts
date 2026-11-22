import { useEffect, useRef, useState } from 'react';

const STORAGE_KEY = 'photoblock:shutter-sound';
const PREFERENCE_EVENT = 'photoblock:shutter-sound-change';
const INTRO_SOURCE = '/audio/gallery-intro.mp3';
const SHUTTER_SOURCE = '/audio/shutter.mp3';

let enabled = true;
let introAudio: HTMLAudioElement | null = null;
let transitionAudio: HTMLAudioElement | null = null;
let shutterAudio: HTMLAudioElement | null = null;
let transitionTimer: number | undefined;
let introRestoreTimer: number | undefined;
let transitionFadeFrame: number | undefined;

function readPreference(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'false';
  } catch {
    return true;
  }
}

enabled = readPreference();

function createAudio(source: string, volume: number): HTMLAudioElement {
  const audio = new Audio(source);
  audio.preload = 'auto';
  audio.volume = volume;
  return audio;
}

function getIntroAudio(): HTMLAudioElement {
  introAudio ??= createAudio(INTRO_SOURCE, 0.26);
  return introAudio;
}

function getTransitionAudio(): HTMLAudioElement {
  transitionAudio ??= createAudio(INTRO_SOURCE, 0.14);
  return transitionAudio;
}

function getShutterAudio(): HTMLAudioElement {
  shutterAudio ??= createAudio(SHUTTER_SOURCE, 0.32);
  return shutterAudio;
}

function stopAllSounds(): void {
  for (const audio of [introAudio, transitionAudio, shutterAudio]) {
    if (!audio) continue;
    audio.pause();
    audio.currentTime = 0;
  }
  if (transitionTimer) window.clearTimeout(transitionTimer);
  if (introRestoreTimer) window.clearTimeout(introRestoreTimer);
  if (transitionFadeFrame) window.cancelAnimationFrame(transitionFadeFrame);
}

export function getShutterSoundEnabled(): boolean {
  return enabled;
}

export function setShutterSoundEnabled(next: boolean): void {
  enabled = next;
  if (!next) stopAllSounds();
  try {
    localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Audio still works when storage is unavailable.
  }
  window.dispatchEvent(
    new CustomEvent(PREFERENCE_EVENT, { detail: next }),
  );
}

export function playEntranceSound(): void {
  if (!enabled) return;
  const audio = getIntroAudio();
  audio.currentTime = 0;
  audio.volume = 0.26;
  void audio.play().catch(() => {
    // Autoplay can be blocked until the first user gesture.
  });
}

export function playPageTransitionSound(): void {
  if (!enabled) return;
  const audio = getTransitionAudio();
  audio.currentTime = 0.12;
  audio.volume = 0.14;
  void audio.play().catch(() => {
    // The browser may still be waiting for the first user gesture.
  });

  if (introAudio && !introAudio.paused) {
    introAudio.volume = 0.1;
    if (introRestoreTimer) window.clearTimeout(introRestoreTimer);
    introRestoreTimer = window.setTimeout(() => {
      if (introAudio && enabled) introAudio.volume = 0.26;
    }, 850);
  }

  if (transitionTimer) window.clearTimeout(transitionTimer);
  if (transitionFadeFrame) window.cancelAnimationFrame(transitionFadeFrame);
  const fadeStartedAt = performance.now();
  const fadeDuration = 760;
  const fade = (now: number) => {
    const progress = Math.min(
      (now - fadeStartedAt) / fadeDuration,
      1,
    );
    audio.volume = Math.max(0.02, 0.14 * (1 - progress));
    if (progress < 1 && enabled) {
      transitionFadeFrame = window.requestAnimationFrame(fade);
    }
  };
  transitionFadeFrame = window.requestAnimationFrame(fade);
  transitionTimer = window.setTimeout(() => {
    audio.pause();
    audio.currentTime = 0;
  }, 820);
}

export function playShutterSound(): void {
  if (!enabled) return;
  const audio = getShutterAudio();
  audio.currentTime = 0;
  audio.volume = 0.32;
  void audio.play().catch(() => {
    // Ignore blocked playback.
  });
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
      playShutterSound();
    };

    playEntranceSound();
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

export function usePageTransitionSound(pathname: string): void {
  const previousPath = useRef(pathname);

  useEffect(() => {
    if (previousPath.current === pathname) return;
    previousPath.current = pathname;
    const timer = window.setTimeout(playPageTransitionSound, 70);
    return () => window.clearTimeout(timer);
  }, [pathname]);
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
