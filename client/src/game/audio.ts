type SoundName = "attack" | "ability" | "hit" | "coin" | "boss" | "gameover" | "heal";

const MUTE_KEY = "dpa-muted";

class SoundEngine {
  muted = localStorage.getItem(MUTE_KEY) === "true";
  private context?: AudioContext;

  constructor() {
    const unlock = () => {
      void this.ensureContext()?.resume();
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    localStorage.setItem(MUTE_KEY, String(muted));
  }

  play(name: SoundName): void {
    if (this.muted) return;
    const context = this.ensureContext();
    if (!context) return;

    const profiles: Record<SoundName, [number, number, number]> = {
      attack: [220, 0.035, 0.04],
      ability: [420, 0.06, 0.07],
      hit: [130, 0.04, 0.05],
      coin: [720, 0.045, 0.08],
      boss: [70, 0.18, 0.12],
      gameover: [95, 0.35, 0.1],
      heal: [520, 0.12, 0.06]
    };
    const [frequency, duration, gainValue] = profiles[name];
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = name === "boss" || name === "gameover" ? "sawtooth" : "triangle";
    oscillator.frequency.setValueAtTime(frequency, context.currentTime);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(40, frequency * 0.55), context.currentTime + duration);
    gain.gain.setValueAtTime(gainValue, context.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, context.currentTime + duration);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start();
    oscillator.stop(context.currentTime + duration);
  }

  private ensureContext(): AudioContext | undefined {
    if (!this.context) {
      const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextCtor) return undefined;
      this.context = new AudioContextCtor();
    }
    return this.context;
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}

export const soundEngine = new SoundEngine();
