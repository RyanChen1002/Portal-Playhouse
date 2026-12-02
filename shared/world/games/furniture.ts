import type { Vec3 } from '../../contracts';

/** A furniture box in the X/Z plane: centre and half-extents. */
export interface FurnitureBox {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}

const SAMPLE_STEP = 0.1;

/** True when a point sampled along the path lies strictly inside any box. */
export function pathHitsFurniture(boxes: readonly FurnitureBox[], from: Vec3, to: Vec3): boolean {
  const steps = Math.max(1, Math.ceil(Math.hypot(to.x - from.x, to.z - from.z) / SAMPLE_STEP));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const x = from.x + (to.x - from.x) * t;
    const z = from.z + (to.z - from.z) * t;
    if (boxes.some((b) => Math.abs(x - b.x) < b.halfX && Math.abs(z - b.z) < b.halfZ)) return true;
  }
  return false;
}
