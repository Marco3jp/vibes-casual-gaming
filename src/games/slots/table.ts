// 生成したリールの並び（src/data/slots.json）と仕様を合わせた台。画面・攻略wiki・バランス確認から読む
import data from "../../data/slots.json";
import { buildMachine, type Machine, type MachineData } from "./engine";
import { MACHINE_SPECS, type MachineId } from "./machines";

const DATA = (data as { machines: MachineData[] }).machines;

export const MACHINES: Machine[] = MACHINE_SPECS.map((spec) => buildMachine(spec, DATA.find((d) => d.id === spec.id)!));

export function machine(id: MachineId): Machine {
  return MACHINES.find((m) => m.id === id)!;
}
