// 効果音はすべて WebAudio で合成する。音声ファイルを持たない
import { S } from "./store";

let ac: AudioContext | null = null;
let master: GainNode | null = null;

function ctx(): AudioContext | null {
  if (typeof window === "undefined" || !S().settings.sound) return null;
  if (!ac) {
    ac = new AudioContext();
    master = ac.createGain();
    master.gain.value = 0.35;
    master.connect(ac.destination);
  }
  if (ac.state === "suspended") void ac.resume();
  return ac;
}

export function tone(freq: number, at: number, dur: number, type: OscillatorType = "sine", vol = 0.5, slideTo?: number) {
  const a = ctx();
  if (!a || !master) return;
  const t0 = a.currentTime + at;
  const o = a.createOscillator();
  const g = a.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g).connect(master);
  o.start(t0);
  o.stop(t0 + dur + 0.02);
}

export function noise(at: number, dur: number, vol = 0.3, hp = 1000) {
  const a = ctx();
  if (!a || !master) return;
  const len = Math.floor(a.sampleRate * dur);
  const buf = a.createBuffer(1, len, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = a.createBufferSource();
  src.buffer = buf;
  const f = a.createBiquadFilter();
  f.type = "highpass";
  f.frequency.value = hp;
  const g = a.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(master);
  src.start(a.currentTime + at);
}

export const NOTE = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

const SOUNDS: Record<string, () => void> = {
  tap: () => tone(880, 0, 0.05, "triangle", 0.2),
  coin: () => {
    tone(NOTE(88), 0, 0.08, "square", 0.15);
    tone(NOTE(93), 0.07, 0.25, "square", 0.15);
  },
  yen: () => {
    [84, 88, 91, 96, 100].forEach((n, i) => tone(NOTE(n), i * 0.06, 0.3, "square", 0.12));
    noise(0.3, 0.4, 0.15, 6000);
  },
  bag: () => [88, 91, 93, 96].forEach((n, i) => tone(NOTE(n), i * 0.05, 0.12, "square", 0.12)),
  buy: () => {
    tone(NOTE(76), 0, 0.1, "triangle", 0.3);
    tone(NOTE(83), 0.08, 0.1, "triangle", 0.3);
    tone(NOTE(88), 0.16, 0.3, "triangle", 0.3);
  },
  reward: () => [72, 76, 79, 84].forEach((n, i) => tone(NOTE(n), i * 0.07, 0.25, "triangle", 0.25)),
  levelup: () => [67, 72, 76, 79, 84, 88].forEach((n, i) => tone(NOTE(n), i * 0.06, 0.3, "square", 0.12)),
  match: () => tone(NOTE(76 + Math.floor(Math.random() * 5)), 0, 0.12, "sine", 0.3),
  combo: () => {
    tone(NOTE(84), 0, 0.1, "sine", 0.3);
    tone(NOTE(91), 0.06, 0.18, "sine", 0.3);
  },
  boom: () => {
    noise(0, 0.35, 0.4, 200);
    tone(120, 0, 0.3, "sawtooth", 0.25, 40);
  },
  swap: () => tone(500, 0, 0.06, "sine", 0.15, 700),
  bad: () => tone(200, 0, 0.18, "square", 0.15, 140),
  hit: () => noise(0, 0.06, 0.2, 2000),
  shoot: () => tone(1400, 0, 0.04, "square", 0.04, 700),
  pickup: () => tone(NOTE(96), 0, 0.05, "sine", 0.1),
  win: () => [72, 76, 79, 84, 79, 84, 88].forEach((n, i) => tone(NOTE(n), i * 0.1, 0.3, "triangle", 0.3)),
  lose: () => [67, 63, 60, 55].forEach((n, i) => tone(NOTE(n), i * 0.16, 0.35, "triangle", 0.3)),
  charge: () => tone(200, 0, 1.4, "sawtooth", 0.12, 1600),
  reveal3: () => tone(NOTE(79), 0, 0.3, "triangle", 0.3),
  reveal4: () => [76, 83, 88].forEach((n, i) => tone(NOTE(n), i * 0.08, 0.4, "triangle", 0.3)),
  reveal5: () => {
    [72, 76, 79, 84, 88, 91, 96].forEach((n, i) => tone(NOTE(n), i * 0.07, 0.6, "square", 0.12));
    noise(0.5, 0.8, 0.12, 5000);
  },
  jackpot: () => {
    for (let k = 0; k < 3; k++) [84, 88, 91, 96].forEach((n, i) => tone(NOTE(n), k * 0.35 + i * 0.07, 0.3, "square", 0.12));
  },
  spin: () => tone(1200, 0, 0.02, "square", 0.08),
};

export function play(name: string) {
  try {
    SOUNDS[name]?.();
  } catch {
    // 音が鳴らなくてもゲームは続ける
  }
}

const SCALE = [0, 2, 4, 7, 9];

/** 連鎖が続くほど音を高く、音数を多くする */
export function playCombo(n: number) {
  try {
    const base = 72 + Math.min(n - 2, 10) * 2;
    const notes = Math.min(2 + Math.floor(n / 2), 6);
    for (let i = 0; i < notes; i++) {
      const step = SCALE[i % SCALE.length] + 12 * Math.floor(i / SCALE.length);
      tone(NOTE(base + step), i * 0.045, 0.16 + i * 0.02, n >= 5 ? "square" : "sine", n >= 5 ? 0.14 : 0.3);
    }
    if (n >= 5) noise(0.05, 0.25, 0.1, 5000);
  } catch {
    // 音が鳴らなくてもゲームは続ける
  }
}

export function vibrate(ms: number | number[]) {
  if (S().settings.vibrate && typeof navigator !== "undefined" && navigator.vibrate) navigator.vibrate(ms);
}
