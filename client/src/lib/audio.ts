import { playPlace, react } from "./ambience";
import { STREET, type Feat } from "./game/street";
import { asset } from "./env";
import type { BiomeType } from "./track";
/**
 * Sound for Dream Nexus Rally.
 *
 * - Music: real recorded Latin tracks (cumbia, salsa, merengue...), one per place.
 * - Engine + every sound effect is synthesized with the Web Audio API,
 *   so there are no missing files and everything reacts to gameplay.
 * - Browsers block sound until the player touches/clicks/presses a key,
 *   so App calls `audioManager.unlock()` on the first interaction.
 */

type Settings = { muted: boolean; music: number; sfx: number };

const STORAGE_KEY = "dreamNexusRallyAudio";

function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { muted: false, music: 0.55, sfx: 0.8, ...JSON.parse(raw) };
  } catch {
    /* ignore */
  }
  return { muted: false, music: 0.55, sfx: 0.8 };
}

/** Music by place. "default" is the menu track. */
export type MusicTheme = "default" | "cumbia" | "salsa" | "merengue" | "arroz" | "pepe" | "neon" | "synthwave";

// Real recorded tracks (Kevin MacLeod, incompetech.com, CC BY 4.0 — credited in the game)
const TRACKS: Record<MusicTheme, string> = {
  default: "cumbia_suave", // menu: laid-back cumbia
  cumbia: "cumbia", // coffee hills, Cartagena
  salsa: "salsa", // Cali
  merengue: "merengue", // Tatacoa, Ciudad Perdida
  arroz: "arroz", // the Andes: fast Latin jazz
  pepe: "pepe", // Guatapé
  neon: "neon", // Comuna 13 at night
  synthwave: "neon",
};

/** The recordings differ up to 16 dB, and end in seconds of silence: level them, and jump back before the silence. */
const MASTERING: Record<string, { gain: number; end: number }> = {
  cumbia_suave: { gain: 1.27, end: 229.5 },
  cumbia: { gain: 1.3, end: 200.9 },
  salsa: { gain: 1.9, end: 165.2 },
  merengue: { gain: 1.46, end: 177.8 },
  arroz: { gain: 0.76, end: 154 },
  pepe: { gain: 2.88, end: 156.3 },
  neon: { gain: 0.47, end: 198.7 },
};

/** Sound-effect samples (Kenney, CC0) layered with the synthesized effects. */
const SAMPLES = ["coin", "gem", "hit", "hurt", "impact", "kill", "big_kill", "land", "dash", "shoot", "level_up", "revive", "downed", "boss", "ui", "confirm", "step"] as const;
type SampleName = (typeof SAMPLES)[number];

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;

  private music: HTMLAudioElement | null = null;
  private mp3Gain: GainNode | null = null;
  private musicTone: { low: BiquadFilterNode; bass: BiquadFilterNode } | null = null;
  private musicMood = "clear";
  private theme: MusicTheme = "default";
  private synth: { out: GainNode; timer: number; step: number; next: number } | null = null;
  private musicRouted = false;
  private wantMusic = false;
  private musicDuck = 1;

  private engine: {
    osc1: OscillatorNode;
    osc2: OscillatorNode;
    filter: BiquadFilterNode;
    gain: GainNode;
  } | null = null;
  private rumble: { src: AudioBufferSourceNode; gain: GainNode } | null = null;

  settings: Settings = loadSettings();
  private listeners = new Set<() => void>();

  constructor() {
    if (typeof window === "undefined") return;
    this.music = new Audio(asset(`/sounds/music/${TRACKS.default}.mp3`));
    this.music.loop = true;
    this.music.preload = "auto";
    this.music.crossOrigin = "anonymous";
    this.music.addEventListener("timeupdate", () => {
      const el = this.music!;
      if (el.currentTime > MASTERING[TRACKS[this.theme]].end && el.src.includes(`/${TRACKS[this.theme]}.mp3`)) el.currentTime = 0.3;
    });
    this.applyVolumes();

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) {
        this.music?.pause();
        this.ctx?.suspend().catch(() => {});
      } else {
        this.ctx?.resume().catch(() => {});
        if (this.wantMusic) this.tryPlayMusic();
      }
    });
  }

  /* ---------------- setup ---------------- */

  /** Call from a user gesture. Safe to call many times. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as any).webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.musicGain = this.ctx.createGain();
      this.musicGain.connect(this.master);
      this.sfxGain = this.ctx.createGain();
      this.sfxGain.connect(this.master);

      // shared white noise buffer for whooshes, crashes, splashes, rumble
      const len = this.ctx.sampleRate * 2;
      this.noiseBuffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;

      // Route music through Web Audio so volume works on iOS too
      if (this.music) {
        try {
          const src = this.ctx.createMediaElementSource(this.music);
          this.mp3Gain = this.ctx.createGain();
          this.mp3Gain.gain.value = MASTERING[TRACKS[this.theme]].gain;
          const low = this.ctx.createBiquadFilter();
          low.type = "lowpass";
          low.frequency.value = 20000;
          const bass = this.ctx.createBiquadFilter();
          bass.type = "lowshelf";
          bass.frequency.value = 140;
          const limit = this.ctx.createDynamicsCompressor(); // the quiet tracks are turned up a lot: catch their peaks
          limit.threshold.value = -6;
          limit.ratio.value = 12;
          src.connect(this.mp3Gain).connect(low).connect(bass).connect(limit).connect(this.musicGain);
          this.musicTone = { low, bass };
          this.musicRouted = true;
        } catch {
          this.musicRouted = false;
        }
      }
      this.applyVolumes();
      this.loadSamples();
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
    if (this.wantMusic) this.tryPlayMusic();
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.settings));
    } catch {
      /* ignore */
    }
    this.listeners.forEach((l) => l());
  }

  private applyVolumes() {
    const { muted, music, sfx } = this.settings;
    const m = muted ? 0 : music * this.musicDuck;
    if (this.music) {
      if (this.musicRouted) this.music.volume = 1;
      else this.music.volume = Math.min(1, m * 0.7);
    }
    const now = this.ctx?.currentTime ?? 0;
    this.musicGain?.gain.setTargetAtTime(m * 0.7, now, 0.08);
    this.sfxGain?.gain.setTargetAtTime(muted ? 0 : sfx, now, 0.05);
    if (this.master) this.master.gain.value = 1;
  }

  get isMuted() {
    return this.settings.muted;
  }

  toggleMute() {
    this.unlock();
    this.settings.muted = !this.settings.muted;
    this.applyVolumes();
    this.saveSettings();
    if (!this.settings.muted && this.wantMusic) this.tryPlayMusic();
    return this.settings.muted;
  }

  setMusicVolume(v: number) {
    this.settings.music = v;
    this.applyVolumes();
    this.saveSettings();
  }

  setSfxVolume(v: number) {
    this.settings.sfx = v;
    this.applyVolumes();
    this.saveSettings();
  }

  /* ---------------- music ---------------- */

  private tryPlayMusic() {
    if (!this.music || document.hidden) return;
    if (!this.music.paused) return;
    this.music.play().catch(() => {
      /* waits for the next unlock() */
    });
  }

  playBackgroundMusic() {
    this.wantMusic = true;
    this.tryPlayMusic();
  }

  stopBackgroundMusic() {
    this.wantMusic = false;
    this.music?.pause();
  }

  /** Speed the music up a little (last lap!) or back to normal. */
  setMusicRate(rate: number) {
    if (this.music) {
      this.music.playbackRate = rate;
      (this.music as any).preservesPitch = false;
    }
  }

  /** The music follows the race: extra bass on a turbo, as if underwater when you're hit, asleep or paused. */
  setMusicMood(mood: "clear" | "turbo" | "muffled") {
    if (mood === this.musicMood || !this.musicTone || !this.ctx) return;
    this.musicMood = mood;
    const t = this.ctx.currentTime;
    this.musicTone.low.frequency.setTargetAtTime(mood === "muffled" ? 650 : 20000, t, mood === "muffled" ? 0.06 : 0.25);
    this.musicTone.bass.gain.setTargetAtTime(mood === "turbo" ? 7 : 0, t, 0.12);
  }

  /** Lower the music (pause menu, game over) without stopping it. */
  duckMusic(amount: number) {
    this.musicDuck = amount;
    this.setMusicMood(amount <= 0.4 ? "muffled" : "clear");
    this.applyVolumes();
  }

  /* ---------------- synthwave (Comuna 13 at night) ----------------
   * An original, generated Miami-night style loop: four-on-the-floor kick,
   * gated snare, 8th-note saw bass, warm pads and a delayed arpeggio over
   * Am – F – C – G. Crossfades with the normal music track. */

  setMusicTheme(theme: MusicTheme) {
    if (TRACKS[theme] === TRACKS[this.theme]) {
      this.theme = theme;
      return;
    }
    this.theme = theme;
    this.swapTrack();
  }

  private swapTimer = 0;
  /** Fade the current track out, switch file, fade the new one in. */
  private swapTrack() {
    const el = this.music;
    if (!el) return;
    const url = asset(`/sounds/music/${TRACKS[this.theme]}.mp3`);
    const swap = () => {
      el.src = url;
      el.load();
      el.playbackRate = 1;
      if (this.mp3Gain && this.ctx) {
        this.mp3Gain.gain.cancelScheduledValues(this.ctx.currentTime);
        this.mp3Gain.gain.setValueAtTime(0.0001, this.ctx.currentTime);
        this.mp3Gain.gain.linearRampToValueAtTime(MASTERING[TRACKS[this.theme]].gain, this.ctx.currentTime + 0.6);
      }
      if (this.wantMusic) this.tryPlayMusic();
    };
    window.clearTimeout(this.swapTimer);
    if (this.mp3Gain && this.ctx && !el.paused) {
      this.mp3Gain.gain.cancelScheduledValues(this.ctx.currentTime);
      this.mp3Gain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
      this.swapTimer = window.setTimeout(swap, 380);
    } else swap();
  }

  /* ---------------- samples ---------------- */
  private samples = new Map<string, AudioBuffer>();
  private samplesLoading = false;

  private loadSamples() {
    if (this.samplesLoading || !this.ctx) return;
    this.samplesLoading = true;
    const ctx = this.ctx;
    const street = ["bichofue", ...Object.values(STREET).flatMap((s) => s!.calls.map(([clip]) => clip))];
    for (const [dir, name] of [...SAMPLES.map((n) => ["sfx", n]), ...Array.from(new Set(street), (n) => ["calle", n])]) {
      fetch(asset(`/sounds/${dir}/${name}.mp3`))
        .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status)))))
        .then((buf) => new Promise<AudioBuffer>((res, rej) => ctx.decodeAudioData(buf, res, rej)))
        .then((audio) => this.samples.set(name, audio))
        .catch(() => {
          /* the synthesized version still plays */
        });
    }
  }

  /** Play a sample if it has loaded. Returns false when it hasn't (caller falls back to synth). */
  private sample(name: SampleName, vol = 0.6, rate = 1, delay = 0) {
    const buf = this.samples.get(name);
    if (!buf || !this.ctx || !this.sfxGain) return false;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = vol;
    src.connect(g).connect(this.sfxGain);
    src.start(this.ctx.currentTime + delay);
    return true;
  }

  private startSynth() {
    if (!this.ctx || !this.musicGain) return;
    if (this.synth) {
      this.synth.out.gain.setTargetAtTime(1, this.ctx.currentTime, 0.9);
      return;
    }
    const ctx = this.ctx;
    const out = ctx.createGain();
    out.gain.value = 0;
    out.gain.setTargetAtTime(1, ctx.currentTime, 0.9);
    out.connect(this.musicGain);
    const synth = { out, timer: 0, step: 0, next: ctx.currentTime + 0.1 };
    synth.timer = window.setInterval(() => {
      if (!this.ctx) return;
      while (synth.next < this.ctx.currentTime + 0.15) {
        const th = this.theme;
        if (th === "cumbia") this.cumbiaStep(synth.step, synth.next, out);
        else if (th === "salsa") this.salsaStep(synth.step, synth.next, out);
        else this.synthStep(synth.step, synth.next, out);
        synth.next += 60 / (th === "cumbia" ? 96 : th === "salsa" ? 100 : 108) / 4;
        synth.step++;
      }
    }, 25);
    this.synth = synth;
  }

  private stopSynth() {
    if (!this.synth || !this.ctx) return;
    const s = this.synth;
    this.synth = null;
    s.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.6);
    window.setTimeout(() => {
      clearInterval(s.timer);
      s.out.disconnect();
    }, 3500);
  }

  private synthStep(step: number, t: number, out: GainNode) {
    const ctx = this.ctx!;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    // Am, F, C, G (root in Hz, then chord tones)
    const chords = [
      [110, [220, 261.63, 329.63]],
      [87.31, [174.61, 220, 261.63]],
      [130.81, [261.63, 329.63, 392]],
      [98, [196, 246.94, 293.66]],
    ] as const;
    const [root, tones] = chords[bar];

    const env = (node: AudioNode, peak: number, attack: number, dur: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + attack);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      node.connect(g).connect(out);
      return g;
    };

    // kick on every beat
    if (s16 % 4 === 0) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(150, t);
      o.frequency.exponentialRampToValueAtTime(42, t + 0.22);
      env(o, 0.85, 0.005, 0.32);
      o.start(t);
      o.stop(t + 0.35);
    }
    // gated snare on 2 and 4
    if (s16 === 4 || s16 === 12) {
      if (this.noiseBuffer) {
        const n = ctx.createBufferSource();
        n.buffer = this.noiseBuffer;
        const f = ctx.createBiquadFilter();
        f.type = "bandpass";
        f.frequency.value = 1800;
        f.Q.value = 0.7;
        n.connect(f);
        env(f, 0.4, 0.003, 0.22);
        n.start(t, Math.random());
        n.stop(t + 0.25);
      }
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(220, t);
      o.frequency.exponentialRampToValueAtTime(120, t + 0.1);
      env(o, 0.25, 0.002, 0.12);
      o.start(t);
      o.stop(t + 0.15);
    }
    // hi-hats
    if (this.noiseBuffer && s16 % 2 === 0) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = "highpass";
      f.frequency.value = 7500;
      n.connect(f);
      env(f, s16 % 4 === 2 ? 0.14 : 0.06, 0.002, s16 % 4 === 2 ? 0.12 : 0.04);
      n.start(t, Math.random());
      n.stop(t + 0.15);
    }
    // 8th-note saw bass, octave bounce
    if (s16 % 2 === 0) {
      const o = ctx.createOscillator();
      o.type = "sawtooth";
      o.frequency.value = s16 % 4 === 2 ? root * 2 : root;
      const f = ctx.createBiquadFilter();
      f.type = "lowpass";
      f.frequency.setValueAtTime(900, t);
      f.frequency.exponentialRampToValueAtTime(220, t + 0.2);
      o.connect(f);
      env(f, 0.22, 0.005, 0.24);
      o.start(t);
      o.stop(t + 0.26);
    }
    // warm detuned pad at the start of each bar
    if (s16 === 0) {
      const barLen = (60 / 108) * 4;
      tones.forEach((fq) => {
        [-6, 6].forEach((det) => {
          const o = ctx.createOscillator();
          o.type = "sawtooth";
          o.frequency.value = fq;
          o.detune.value = det;
          const f = ctx.createBiquadFilter();
          f.type = "lowpass";
          f.frequency.value = 1100;
          o.connect(f);
          env(f, 0.035, 0.5, barLen);
          o.start(t);
          o.stop(t + barLen + 0.05);
        });
      });
    }
    // arpeggio (with a simple echo) on 16ths
    {
      const pattern = [0, 1, 2, 1];
      const fq = tones[pattern[s16 % 4]] * 2;
      [0, 0.42].forEach((delay, k) => {
        const o = ctx.createOscillator();
        o.type = "square";
        o.frequency.value = fq;
        const f = ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 2600;
        o.connect(f);
        const g = ctx.createGain();
        const tt = t + delay;
        g.gain.setValueAtTime(0.0001, tt);
        g.gain.linearRampToValueAtTime(k ? 0.012 : 0.03, tt + 0.005);
        g.gain.exponentialRampToValueAtTime(0.0001, tt + 0.11);
        f.connect(g).connect(out);
        o.start(tt);
        o.stop(tt + 0.13);
      });
    }
  }

  /* ---------------- cumbia (Pueblo + Cartagena) ----------------
   * Original loop in a Colombian cumbia feel: guacharaca scraper, tambora,
   * llamador, root–fifth bass and a little accordion-style melody. C–F–G–C. */
  private cumbiaStep(step: number, t: number, out: GainNode) {
    const ctx = this.ctx!;
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const roots = [130.81, 174.61, 196, 130.81];
    const root = roots[bar];
    const hit = (node: AudioNode, peak: number, dur: number, at = t) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.004);
      g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      node.connect(g).connect(out);
    };
    // guacharaca: "chi-ki-cha" scrape on every 8th, longer on the off-beats
    if (this.noiseBuffer && s16 % 2 === 0) {
      const n = ctx.createBufferSource();
      n.buffer = this.noiseBuffer;
      const f = ctx.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 3200;
      f.Q.value = 1.2;
      n.connect(f);
      const long = s16 % 4 === 2;
      hit(f, long ? 0.22 : 0.1, long ? 0.16 : 0.05);
      n.start(t, Math.random());
      n.stop(t + 0.2);
    }
    // tambora (low drum)
    if (s16 === 0 || s16 === 6 || s16 === 8 || s16 === 14) {
      const o = ctx.createOscillator();
      o.frequency.setValueAtTime(110, t);
      o.frequency.exponentialRampToValueAtTime(55, t + 0.18);
      hit(o, s16 === 0 ? 0.7 : 0.45, 0.25);
      o.start(t);
      o.stop(t + 0.28);
    }
    // llamador (high drum) on the "and"
    if (s16 === 4 || s16 === 12) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.setValueAtTime(320, t);
      o.frequency.exponentialRampToValueAtTime(200, t + 0.06);
      hit(o, 0.25, 0.09);
      o.start(t);
      o.stop(t + 0.1);
    }
    // bass: root on 1, fifth on 3, pickup notes
    if (s16 === 0 || s16 === 8 || s16 === 14) {
      const o = ctx.createOscillator();
      o.type = "triangle";
      o.frequency.value = (s16 === 8 ? root * 1.5 : root) / 2;
      hit(o, 0.32, 0.3);
      o.start(t);
      o.stop(t + 0.32);
    }
    // accordion-ish melody on 8ths (two detuned reeds + vibrato)
    if (s16 % 2 === 0) {
      const scale = [261.63, 293.66, 329.63, 349.23, 392, 440, 493.88, 523.25];
      const phrases = [
        [4, 4, 2, 4, 5, 4, 2, 0],
        [3, 3, 5, 3, 2, 3, 5, 7],
        [4, 6, 4, 1, 4, 6, 7, 6],
        [4, 2, 0, 2, 4, 2, 0, -1],
      ];
      const deg = phrases[bar][s16 / 2];
      if (deg >= 0) {
        [-7, 7].forEach((det) => {
          const o = ctx.createOscillator();
          o.type = "square";
          o.frequency.value = scale[deg];
          o.detune.value = det;
          const vib = ctx.createOscillator();
          vib.frequency.value = 6;
          const vg = ctx.createGain();
          vg.gain.value = 6;
          vib.connect(vg).connect(o.detune);
          const f = ctx.createBiquadFilter();
          f.type = "lowpass";
          f.frequency.value = 1800;
          o.connect(f);
          hit(f, 0.025, 0.24);
          o.start(t);
          vib.start(t);
          o.stop(t + 0.26);
          vib.stop(t + 0.26);
        });
      }
    }
  }

  /* ---------------- salsa (Cali) ----------------
   * Original loop in a salsa feel: 2-3 clave, cowbell, conga tumbao,
   * anticipated bass and a piano montuno over Am – Dm – E7 – Am. */
  private salsaStep(step: number, t: number, out: GainNode) {
    const ctx = this.ctx!;
    const s32 = step % 32; // two bars = one clave cycle
    const s16 = step % 16;
    const bar = Math.floor(step / 16) % 4;
    const hit = (node: AudioNode, peak: number, dur: number) => {
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(peak, t + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      node.connect(g).connect(out);
    };
    const tone = (type: OscillatorType, f: number, peak: number, dur: number, f2?: number) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.setValueAtTime(f, t);
      if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
      hit(o, peak, dur);
      o.start(t);
      o.stop(t + dur + 0.02);
    };
    // clave 2-3: (2 side) beats 2 & 3, (3 side) 1, 2&, 4
    if ([4, 8, 16, 22, 28].includes(s32)) tone("triangle", 2400, 0.16, 0.05);
    // cowbell on the beat
    if (s16 % 4 === 0) {
      tone("square", 800, s16 === 0 ? 0.07 : 0.05, 0.08);
      tone("square", 1210, 0.03, 0.06);
    }
    // conga tumbao: open tones on 4 and 4&, slap on 2
    if (s16 === 12 || s16 === 14) tone("sine", 330, 0.3, 0.16, 300);
    if (s16 === 4) tone("triangle", 520, 0.18, 0.07, 400);
    if (s16 === 6 || s16 === 10) tone("sine", 260, 0.12, 0.08);
    // bass tumbao: anticipates on 2& and 4
    const roots = [110, 146.83, 164.81, 110];
    if (s16 === 6 || s16 === 12) tone("triangle", (s16 === 12 ? roots[(bar + 1) % 4] : roots[bar]) / 2, 0.38, 0.3);
    // piano montuno (octaves bouncing on the off-beats)
    const chords = [
      [220, 261.63, 329.63],
      [293.66, 349.23, 440],
      [329.63, 415.3, 493.88],
      [220, 261.63, 329.63],
    ];
    const pattern = [0, 3, 6, 8, 10, 13, 14];
    const idx = pattern.indexOf(s16);
    if (idx >= 0) {
      const ch = chords[bar];
      const notes = idx % 2 ? [ch[1], ch[2]] : [ch[0], ch[0] * 2];
      notes.forEach((f) => tone("triangle", f * 2, 0.045, 0.14));
    }
  }

  /* ---------------- engine ---------------- */

  startEngineSound() {
    if (!this.ctx || !this.sfxGain || this.engine) return;
    const ctx = this.ctx;
    const osc1 = ctx.createOscillator();
    osc1.type = "sawtooth";
    const osc2 = ctx.createOscillator();
    osc2.type = "square";
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 400;
    filter.Q.value = 3;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const g2 = ctx.createGain();
    g2.gain.value = 0.5;
    osc1.connect(filter);
    osc2.connect(g2).connect(filter);
    filter.connect(gain).connect(this.sfxGain);
    osc1.frequency.value = 50;
    osc2.frequency.value = 25;
    osc1.start();
    osc2.start();
    gain.gain.setTargetAtTime(0.05, ctx.currentTime, 0.3);
    this.engine = { osc1, osc2, filter, gain };

    // tyre/road rumble
    if (this.noiseBuffer) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "lowpass";
      bp.frequency.value = 300;
      const rg = ctx.createGain();
      rg.gain.value = 0;
      src.connect(bp).connect(rg).connect(this.sfxGain);
      src.start();
      this.rumble = { src, gain: rg };
    }
  }

  /* ---------------- the place ---------------- */
  private nextPlace = 0;

  /** Birds, frogs, waves, bells... call it every frame while racing: it decides when the next one sounds. */
  private placeGain: GainNode | null = null;
  playAmbience(biome: BiomeType) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer || this.ctx.currentTime < this.nextPlace) return;
    if (!this.placeGain) {
      this.placeGain = this.ctx.createGain();
      this.placeGain.gain.value = 2; // loud enough to be heard over the engine
      this.placeGain.connect(this.sfxGain);
    }
    this.nextPlace = this.ctx.currentTime + playPlace({ ctx: this.ctx, out: this.placeGain, noise: this.noiseBuffer, clip: this.clip }, biome);
  }

  /** Play a real street recording into `to`. False when it hasn't loaded. */
  private clip = (name: string, to: AudioNode, vol: number) => {
    const buffer = this.samples.get(name);
    if (!buffer || !this.ctx) return false;
    const src = new AudioBufferSourceNode(this.ctx, { buffer });
    src.connect(new GainNode(this.ctx, { gain: vol })).connect(to);
    src.start();
    return true;
  };
  /** A seller by the road calls out. False when the recording hasn't loaded. */
  call(name: string, side: number) {
    if (!this.ctx || !this.sfxGain) return false;
    const pan = new StereoPannerNode(this.ctx, { pan: side });
    pan.connect(this.sfxGain);
    return this.clip(name, pan, 0.55);
  }

  /** Someone by the road whistles or claps; `side` -1 is the left ear, 1 the right. */
  react(what: Feat, side: number) {
    if (this.ctx && this.sfxGain && this.noiseBuffer) react({ ctx: this.ctx, out: this.sfxGain, noise: this.noiseBuffer }, what, side);
  }

  private siren: { osc: OscillatorNode; lfo: OscillatorNode; gain: GainNode } | null = null;

  /** Police siren (wailing two-tone). `distance` fades it with how far the cop is. */
  setSiren(on: boolean, distance = 0) {
    if (!this.ctx || !this.sfxGain) return;
    const ctx = this.ctx;
    if (on && !this.siren) {
      const osc = ctx.createOscillator();
      osc.type = "triangle";
      osc.frequency.value = 760;
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 1.1;
      const depth = ctx.createGain();
      depth.gain.value = 160;
      lfo.connect(depth).connect(osc.frequency);
      const gain = ctx.createGain();
      gain.gain.value = 0;
      osc.connect(gain).connect(this.sfxGain);
      osc.start();
      lfo.start();
      this.siren = { osc, lfo, gain };
    }
    if (!this.siren) return;
    if (!on) {
      const s = this.siren;
      this.siren = null;
      s.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
      setTimeout(() => {
        try {
          s.osc.stop();
          s.lfo.stop();
        } catch {}
      }, 600);
      return;
    }
    const vol = 0.14 * Math.max(0.15, 1 - distance / 70);
    this.siren.gain.gain.setTargetAtTime(vol, ctx.currentTime, 0.1);
  }

  private skid: { src: AudioBufferSourceNode; gain: GainNode; filter: BiquadFilterNode } | null = null;
  private skidLevel = 0;

  /** Tyre squeal: 0 = gripping, 1 = full slide. A pitched, wavering noise that follows the slide. */
  setSkid(level: number) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    if (level > 0.05 && !this.skid) {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1900;
      filter.Q.value = 6;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.sfxGain);
      src.start();
      this.skid = { src, gain, filter };
    }
    if (!this.skid) return;
    // only touch the audio graph when the level really changes
    if (Math.abs(level - this.skidLevel) < 0.03) return;
    this.skidLevel = level;
    const t = ctx.currentTime;
    this.skid.gain.gain.setTargetAtTime(level * 0.16, t, 0.06);
    this.skid.filter.frequency.setTargetAtTime(1500 + level * 900 + Math.random() * 120, t, 0.08);
    if (level <= 0.02) {
      const sk = this.skid;
      this.skid = null;
      this.skidLevel = 0;
      sk.gain.gain.setTargetAtTime(0, t, 0.08);
      setTimeout(() => {
        try {
          sk.src.stop();
        } catch {}
      }, 500);
    }
  }

  private crowd: { src: AudioBufferSourceNode; gain: GainNode; lfo: OscillatorNode } | null = null;

  /** Crowd noise: "build" swells during the countdown, "roar" cheers and fades, "stop" ends it. */
  playCrowd(mode: "build" | "roar" | "stop") {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const ctx = this.ctx;
    const t = ctx.currentTime;
    if (!this.crowd && mode !== "stop") {
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 700;
      bp.Q.value = 0.6;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 2200;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      // slow wobble so it sounds like many voices, not a hiss
      const lfo = ctx.createOscillator();
      lfo.type = "sine";
      lfo.frequency.value = 3.1;
      const depth = ctx.createGain();
      depth.gain.value = 250;
      lfo.connect(depth).connect(bp.frequency);
      src.connect(bp).connect(lp).connect(gain).connect(this.sfxGain);
      src.start();
      lfo.start();
      this.crowd = { src, gain, lfo };
    }
    if (!this.crowd) return;
    const g = this.crowd.gain.gain;
    g.cancelScheduledValues(t);
    if (mode === "build") {
      g.setValueAtTime(g.value, t);
      g.linearRampToValueAtTime(0.12, t + 2.4);
    } else if (mode === "roar") {
      g.setValueAtTime(Math.max(g.value, 0.1), t);
      g.linearRampToValueAtTime(0.32, t + 0.25);
      g.setTargetAtTime(0.0, t + 1.2, 1.4);
      // a few whistles and air horns in the crowd
      for (let i = 0; i < 4; i++) this.tone(1800 + Math.random() * 900, 0.25, { type: "sine", vol: 0.05, delay: 0.2 + Math.random() * 1.5, slideTo: 1400 });
      this.tone(220, 0.9, { type: "sawtooth", vol: 0.05, delay: 0.3 });
      this.tone(330, 0.9, { type: "sawtooth", vol: 0.04, delay: 0.35 });
    } else {
      g.setTargetAtTime(0, t, 0.3);
      const c = this.crowd;
      this.crowd = null;
      setTimeout(() => {
        try {
          c.src.stop();
          c.lfo.stop();
        } catch {}
      }, 1500);
    }
  }

  playWhistle() {
    this.tone(2200, 0.12, { type: "square", vol: 0.12, slideTo: 2600 });
    this.tone(2400, 0.25, { type: "square", vol: 0.12, delay: 0.14, slideTo: 1900 });
  }

  stopEngineSound() {
    this.setSiren(false);
    this.playCrowd("stop");
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.engine) {
      const e = this.engine;
      e.gain.gain.setTargetAtTime(0, t, 0.1);
      e.osc1.stop(t + 0.5);
      e.osc2.stop(t + 0.5);
      this.engine = null;
    }
    if (this.rumble) {
      const r = this.rumble;
      r.gain.gain.setTargetAtTime(0, t, 0.1);
      r.src.stop(t + 0.5);
      this.rumble = null;
    }
  }

  /** speed in km/h; offroad adds gravel rumble; boost makes it scream. */
  private lastGear = -1;
  private shiftAt = 0;

  /**
   * Engine note. `throttle` 0..1 (lifting off drops the revs and volume),
   * `accel` m/s² (hard acceleration pushes the revs up). Gear changes dip the
   * pitch, and there's a little wobble so it never sits on one note.
   */
  updateEngineSound(speed: number, offroad = false, boost = false, throttle = 0.6, accel = 0) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const r = Math.min(speed / 230, 1.2);
    const gears = 6;
    const g = Math.min(gears - 1, Math.floor(r * gears));
    const inGear = r * gears - g;
    if (g !== this.lastGear) {
      this.lastGear = g;
      this.shiftAt = t;
    }
    const sinceShift = t - this.shiftAt;
    const dip = sinceShift < 0.25 ? (1 - sinceShift / 0.25) * 0.22 : 0; // clutch in, revs drop, back up
    const wobble = Math.sin(t * 6.7) * 0.015 + Math.sin(t * 11.3) * 0.01 + (offroad ? (Math.random() - 0.5) * 0.08 : 0);
    const load = Math.max(0, Math.min(1, throttle + accel * 0.04));
    const revs = (48 + g * 11 + inGear * 64) * (1 - dip) * (1 + wobble) * (0.93 + load * 0.1) + (boost ? 38 : 0);
    this.engine.osc1.frequency.setTargetAtTime(revs, t, 0.03);
    this.engine.osc2.frequency.setTargetAtTime(revs / 2, t, 0.03);
    this.engine.filter.frequency.setTargetAtTime(280 + r * 1300 + load * 700 + (boost ? 900 : 0), t, 0.06);
    this.engine.gain.gain.setTargetAtTime((0.028 + r * 0.04) * (0.6 + load * 0.5) * (1 - dip * 0.6), t, 0.05);
    if (this.rumble) {
      this.rumble.gain.gain.setTargetAtTime((offroad ? 0.28 : 0.03) * Math.min(1, r * 2), t, 0.08);
    }
  }

  /* ---------------- sfx helpers ---------------- */

  private tone(
    freq: number,
    dur: number,
    opts: { type?: OscillatorType; vol?: number; delay?: number; slideTo?: number } = {},
  ) {
    if (!this.ctx || !this.sfxGain) return;
    const { type = "sine", vol = 0.3, delay = 0, slideTo } = opts;
    const t = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfxGain);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  private noise(
    dur: number,
    opts: { vol?: number; type?: BiquadFilterType; from?: number; to?: number; q?: number; delay?: number } = {},
  ) {
    if (!this.ctx || !this.sfxGain || !this.noiseBuffer) return;
    const { vol = 0.3, type = "lowpass", from = 1000, to, q = 1, delay = 0 } = opts;
    const t = this.ctx.currentTime + delay;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(from, t);
    if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.sfxGain);
    src.start(t, Math.random());
    src.stop(t + dur + 0.05);
  }

  /* ---------------- game sounds ---------------- */

  /** Jar pickup: pitch climbs with the combo for that "ding ding DING" feel. */
  playPickup(combo = 0) {
    const step = Math.min(combo, 12);
    // real coin sound, pitched up as the combo climbs
    if (this.sample("coin", 0.5, Math.pow(2, step / 12))) return;
    const base = 660 * Math.pow(2, step / 12);
    this.tone(base, 0.12, { type: "triangle", vol: 0.25 });
    this.tone(base * 1.5, 0.18, { type: "sine", vol: 0.2, delay: 0.05 });
  }

  playSuccess() {
    this.playPickup(0);
  }

  playNitro() {
    this.sample("dash", 0.55);
    this.noise(0.9, { vol: 0.35, type: "bandpass", from: 300, to: 4000, q: 2 });
    this.tone(110, 0.6, { type: "sawtooth", vol: 0.15, slideTo: 440 });
  }

  playNitroReady() {
    this.tone(880, 0.1, { type: "square", vol: 0.1 });
    this.tone(1320, 0.15, { type: "square", vol: 0.1, delay: 0.09 });
  }

  playShield() {
    this.sample("revive", 0.5);
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, 0.4, { type: "triangle", vol: 0.15, delay: i * 0.05 }),
    );
  }

  playHeart() {
    [392, 523, 659].forEach((f, i) => this.tone(f, 0.3, { type: "sine", vol: 0.25, delay: i * 0.08 }));
  }

  playShieldBreak() {
    this.sample("downed", 0.45);
    this.noise(0.3, { vol: 0.3, type: "highpass", from: 2000 });
    this.tone(1200, 0.3, { type: "triangle", vol: 0.15, slideTo: 300 });
  }

  playCrash() {
    this.sample("hurt", 0.7);
    this.sample("impact", 0.6, 0.8);
    this.noise(0.6, { vol: 0.6, type: "lowpass", from: 3000, to: 200 });
    this.tone(120, 0.45, { type: "sine", vol: 0.5, slideTo: 40 });
    this.tone(70, 0.3, { type: "square", vol: 0.12, slideTo: 35 });
  }

  playSmash() {
    if (this.sample("impact", 0.6, 0.95 + Math.random() * 0.2)) {
      this.tone(200, 0.15, { type: "square", vol: 0.06, slideTo: 80 });
      return;
    }
    this.noise(0.35, { vol: 0.45, type: "bandpass", from: 1500, to: 300, q: 0.8 });
    this.tone(200, 0.2, { type: "square", vol: 0.12, slideTo: 80 });
  }

  playSplash() {
    this.noise(0.5, { vol: 0.35, type: "highpass", from: 800, to: 3000 });
    this.noise(0.3, { vol: 0.2, type: "lowpass", from: 500, delay: 0.05 });
  }

  playNearMiss() {
    this.noise(0.35, { vol: 0.3, type: "bandpass", from: 600, to: 2500, q: 3 });
  }

  playJump() {
    this.tone(300, 0.25, { type: "square", vol: 0.1, slideTo: 900 });
    this.noise(0.3, { vol: 0.15, type: "bandpass", from: 800, to: 2000 });
  }

  playLand() {
    this.sample("land", 0.6);
    this.tone(90, 0.2, { type: "sine", vol: 0.4, slideTo: 45 });
    this.noise(0.15, { vol: 0.25, type: "lowpass", from: 800 });
  }

  playCountdown(final = false) {
    // the classic three low beeps and one long high one
    this.tone(final ? 880 : 440, final ? 0.6 : 0.22, { type: "square", vol: 0.16 });
    if (final) this.tone(1320, 0.6, { type: "triangle", vol: 0.1 });
  }

  playMilestone() {
    if (this.sample("level_up", 0.5)) return;
    [523, 659, 784, 1047].forEach((f, i) =>
      this.tone(f, i === 3 ? 0.5 : 0.14, { type: "square", vol: 0.09, delay: i * 0.1 }),
    );
  }

  playCombo(level: number) {
    const f = 440 * Math.pow(2, Math.min(level, 6) / 6);
    this.tone(f, 0.12, { type: "square", vol: 0.1 });
    this.tone(f * 2, 0.2, { type: "triangle", vol: 0.12, delay: 0.08 });
  }

  playGameOver() {
    [392, 330, 262, 196].forEach((f, i) =>
      this.tone(f, 0.35, { type: "triangle", vol: 0.2, delay: i * 0.18 }),
    );
  }

  playClick() {
    if (this.sample("ui", 0.4)) return;
    this.tone(1000, 0.05, { type: "square", vol: 0.06 });
  }

  /* ---- item sounds ---- */
  /** Picked up an item box. */
  playBox() {
    if (!this.sample("gem", 0.55)) this.playPickup(6);
  }
  /** Threw / launched something. */
  playThrow() {
    if (!this.sample("shoot", 0.55)) this.playJump();
  }
  /** Your item landed on a rival. */
  playHitLanded() {
    this.sample("big_kill", 0.55);
    this.sample("hit", 0.6);
  }
  /** Something big went off (apagón, volador). */
  playBoom() {
    this.sample("boss", 0.6);
    this.noise(0.7, { vol: 0.5, type: "lowpass", from: 2500, to: 150 });
    this.tone(90, 0.5, { type: "sine", vol: 0.45, slideTo: 35 });
  }
  /** Guacharaca scrape: the drift sound. */
  playScrape(level = 0) {
    this.noise(0.09, { vol: 0.16 + level * 0.05, type: "bandpass", from: 2600 + level * 900, to: 5200 + level * 900, q: 4 });
  }
  playConfirm() {
    if (!this.sample("confirm", 0.5)) this.playClick();
  }

  cleanup() {
    this.stopEngineSound();
    this.setSkid(0);
  }
}

export const audioManager = new AudioManager();
if (typeof window !== "undefined") (window as any).__audio = audioManager; // debug
