// 台ごとの効果音。src/core/audio.ts の合成を使い、台ごとに音色と音階を変える
import { NOTE, noise, tone } from "../../core/audio";
import type { MachineId } from "./machines";

interface Voice {
  wave: OscillatorType;
  /** 当たりのメロディに使う音（MIDI の番号） */
  scale: number[];
  /** リールが止まる音の高さ */
  stop: number;
}

const VOICES: Record<MachineId, Voice> = {
  // 明るい長調の五音音階を三角波で
  picnic: { wave: "triangle", scale: [72, 74, 76, 79, 81, 84, 86, 88], stop: 900 },
  // 低めのサイン波。泡のように上へ滑らせる
  deep: { wave: "sine", scale: [60, 63, 65, 67, 70, 72, 75, 77], stop: 420 },
  // 高い矩形波できらめかせる
  comet: { wave: "square", scale: [79, 83, 84, 86, 88, 91, 93, 96], stop: 1500 },
};

function safe(f: () => void) {
  try {
    f();
  } catch {
    // 音が鳴らなくてもゲームは続ける
  }
}

export function sfxSpin(id: MachineId) {
  safe(() => {
    const v = VOICES[id];
    tone(NOTE(v.scale[0]), 0, 0.08, v.wave, 0.12, NOTE(v.scale[3]));
    if (id === "deep") noise(0, 0.25, 0.06, 2500);
  });
}

export function sfxStop(id: MachineId, reel: number) {
  safe(() => {
    const v = VOICES[id];
    tone(v.stop * (1 + reel * 0.06), 0, 0.05, "square", 0.08, v.stop * 0.7);
    noise(0, 0.03, 0.08, 3000);
  });
}

/** 当たり。big は 0（小）〜 3（特大） */
export function sfxWin(id: MachineId, big: number) {
  safe(() => {
    const v = VOICES[id];
    const n = [3, 5, 8, 12][big];
    const vol = v.wave === "square" ? 0.1 : 0.25;
    for (let i = 0; i < n; i++) {
      const note = v.scale[i % v.scale.length] + 12 * Math.floor(i / v.scale.length);
      tone(NOTE(note), i * 0.07, 0.22 + (big >= 2 ? 0.15 : 0), v.wave, vol, id === "deep" ? NOTE(note + 5) : undefined);
    }
    if (big >= 2) noise(n * 0.07, 0.6, 0.12, 5000);
  });
}

/** フリースピン突入・章クリア */
export function sfxFanfare(id: MachineId) {
  safe(() => {
    const v = VOICES[id];
    const vol = v.wave === "square" ? 0.1 : 0.22;
    [0, 2, 4, 7, 4, 7].forEach((k, i) => tone(NOTE(v.scale[k % v.scale.length] + (k >= v.scale.length ? 12 : 0)), i * 0.12, 0.35, v.wave, vol));
    tone(NOTE(v.scale[0] - 12), 0, 0.9, "sawtooth", 0.06);
    noise(0.6, 0.8, 0.1, 6000);
  });
}

/** 配達ポイントや真珠が1つ増えた音 */
export function sfxTick(id: MachineId) {
  safe(() => {
    const v = VOICES[id];
    tone(NOTE(v.scale[5]), 0, 0.06, "sine", 0.12);
  });
}
