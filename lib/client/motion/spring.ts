// Пружины без отскока. Скорость хранится в пружине, поэтому новая цель на середине пути
// разворачивает движение плавно, а не с начала. Шаг считается точной формулой и не зависит от частоты экрана.

export type Spring = {
  /** Где пружина сейчас. */
  value: number;
  target: number;
  /** Резкость: 12 это около полсекунды до остановки. */
  stiffness: number;
  /** Ехать к новой цели. */
  to(target: number): void;
  /** Встать на место сразу. */
  jump(value: number): void;
};

type State = Spring & { velocity: number; paint: () => void; done?: () => void };

const moving = new Set<State>();
let frame = 0;
let previous = 0;

function tick(now: number) {
  const dt = Math.min(0.08, Math.max(0.001, (now - previous) / 1000));
  previous = now;
  const batch = [...moving];
  for (const spring of batch) {
    const distance = spring.value - spring.target;
    const push = spring.velocity + spring.stiffness * distance;
    const decay = Math.exp(-spring.stiffness * dt);
    spring.value = spring.target + (distance + push * dt) * decay;
    spring.velocity = (spring.velocity - spring.stiffness * push * dt) * decay;
    if (Math.abs(spring.value - spring.target) < 0.002 && Math.abs(spring.velocity) < 0.02) {
      spring.value = spring.target;
      spring.velocity = 0;
      moving.delete(spring);
    }
  }
  // Несколько пружин могут рисовать одно и то же: рисуем один раз за кадр.
  for (const paint of new Set(batch.map((spring) => spring.paint))) paint();
  for (const spring of batch) if (!moving.has(spring)) spring.done?.();
  frame = moving.size > 0 ? requestAnimationFrame(tick) : 0;
}

export function createSpring(
  value: number,
  stiffness: number,
  paint: () => void,
  done?: () => void,
): Spring {
  const spring: State = {
    value,
    target: value,
    stiffness,
    velocity: 0,
    paint,
    done,
    to(target) {
      if (target === spring.target && spring.value === target) return;
      spring.target = target;
      moving.add(spring);
      if (!frame) {
        previous = performance.now();
        frame = requestAnimationFrame(tick);
      }
    },
    jump(next) {
      spring.value = spring.target = next;
      spring.velocity = 0;
      moving.delete(spring);
    },
  };
  return spring;
}

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value));

/** Плавная ступенька: 0 до from, 1 после from + length. */
export function ramp(value: number, from: number, length: number) {
  const part = clamp((value - from) / length);
  return part * part * (3 - 2 * part);
}
