/**
 * "Draw on map": a freehand trace in screen pixels becomes a small, valid polygon. The trace is
 * simplified (Douglas–Peucker) until it has at most MAX_DRAW_VERTICES corners, so the search
 * request stays short, and closed implicitly (the last point joins the first). The map draws it,
 * and the service tests listings against it, with the same even-odd rule, so a looping trace
 * searches exactly what is shaded.
 */

export type ScreenPoint = { x: number; y: number };

/** Most corners a drawn area keeps; the service accepts up to 300. */
export const MAX_DRAW_VERTICES = 120;
/** A trace smaller than this (px², about 30 × 30 px) is treated as a stray tap, not an area. */
export const MIN_DRAW_AREA_PX = 900;
/** Points closer than this (px) to the previous one add nothing while tracing. */
export const MIN_STEP_PX = 3;
const START_TOLERANCE_PX = 2;

const distanceToSegment = (p: ScreenPoint, a: ScreenPoint, b: ScreenPoint) => {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const length2 = dx * dx + dy * dy;
  const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / length2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
};

/** Douglas–Peucker, iterative (a long trace can't overflow the stack). Keeps the first and last point. */
export function simplifyPath(points: ScreenPoint[], tolerance: number): ScreenPoint[] {
  if (points.length < 3) return points.slice();
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const stack: [number, number][] = [[0, points.length - 1]];
  while (stack.length) {
    const [start, end] = stack.pop()!;
    let farthest = -1;
    let max = tolerance;
    for (let i = start + 1; i < end; i++) {
      const d = distanceToSegment(points[i], points[start], points[end]);
      if (d > max) {
        max = d;
        farthest = i;
      }
    }
    if (farthest !== -1) {
      keep[farthest] = 1;
      stack.push([start, farthest], [farthest, end]);
    }
  }
  return points.filter((_, i) => keep[i]);
}

/** Area enclosed by a ring (px²), however it winds. */
export function ringArea(points: ScreenPoint[]): number {
  let sum = 0;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) sum += (points[j].x - points[i].x) * (points[j].y + points[i].y);
  return Math.abs(sum) / 2;
}

/**
 * The polygon for a finished trace, or null when it is too small to be an area (a tap or a
 * short stroke). Repeated and closing points are dropped: the ring is closed implicitly.
 */
export function drawnPolygon(trace: ScreenPoint[], maxVertices = MAX_DRAW_VERTICES): ScreenPoint[] | null {
  const points = trace.filter((p, i) => i === 0 || p.x !== trace[i - 1].x || p.y !== trace[i - 1].y);
  if (points.length < 3) return null;
  // Close the trace so simplification sees the whole outline, then drop the duplicate end.
  const closed = [...points, points[0]];
  let tolerance = START_TOLERANCE_PX;
  let ring = simplifyPath(closed, tolerance);
  while (ring.length - 1 > maxVertices) {
    tolerance *= 1.5;
    ring = simplifyPath(closed, tolerance);
  }
  ring = ring.slice(0, -1);
  if (ring.length < 3 || ringArea(ring) < MIN_DRAW_AREA_PX) return null;
  return ring;
}
