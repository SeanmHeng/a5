import { Unit } from './models';

const LB_PER_KG = 2.20462;

/** Converts at full precision. Round only for display, with `display`. */
export function convert(value: number, from: Unit, to: Unit): number {
  if (from === to) return value;
  return from === 'kg' ? value * LB_PER_KG : value / LB_PER_KG;
}

/** One decimal place, as shown on screen. */
export function display(value: number): number {
  return Math.round(value * 10) / 10;
}
