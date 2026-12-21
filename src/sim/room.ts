// Geometria do cômodo (três paredes em perspectiva) e desvio dos fios em volta da porta e da janela.
import { WORLD_H, WORLD_W, type Pt } from "./model";

export interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** Parede do fundo. */
export const BACK: Rect = { x1: 520, y1: 200, x2: 1480, y2: 900 };
export const WINDOW: Rect = { x1: 1090, y1: 310, x2: 1410, y2: 610 };
export const QUADRO: Rect = { x1: 545, y1: 225, x2: 1005, y2: 625 };

/** Borda de cima e de baixo da parede direita na posição x. */
export function rightWall(x: number): { top: number; bottom: number } {
  const k = (x - BACK.x2) / (WORLD_W - BACK.x2);
  return { top: BACK.y1 * (1 - k), bottom: BACK.y2 + (WORLD_H - BACK.y2) * k };
}

const DOOR_X1 = 1640;
const DOOR_X2 = 1860;
const doorTop = (x: number) => {
  const w = rightWall(x);
  return w.bottom - (w.bottom - w.top) * 0.78;
};
/** Porta desenhada em perspectiva na parede direita (4 cantos). */
export const DOOR: Pt[] = [
  { x: DOOR_X1, y: doorTop(DOOR_X1) },
  { x: DOOR_X2, y: doorTop(DOOR_X2) },
  { x: DOOR_X2, y: rightWall(DOOR_X2).bottom },
  { x: DOOR_X1, y: rightWall(DOOR_X1).bottom },
];

/** Áreas que os fios não podem cruzar: a janela e a porta (até o chão). */
export const OBSTACLES: Rect[] = [
  WINDOW,
  { x1: DOOR_X1, y1: Math.min(doorTop(DOOR_X1), doorTop(DOOR_X2)), x2: DOOR_X2, y2: WORLD_H + 200 },
];

const grow = (r: Rect, m: number): Rect => ({ x1: r.x1 - m, y1: r.y1 - m, x2: r.x2 + m, y2: r.y2 + m });
const inside = (p: Pt, r: Rect) => p.x > r.x1 && p.x < r.x2 && p.y > r.y1 && p.y < r.y2;

/** O trecho a→b passa por dentro do retângulo? */
export function crosses(a: Pt, b: Pt, r: Rect): boolean {
  let t0 = 0;
  let t1 = 1;
  const clip = (p: number, q: number) => {
    if (p === 0) return q > 0;
    const t = q / p;
    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }
    return true;
  };
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return clip(-dx, a.x - r.x1) && clip(dx, r.x2 - a.x) && clip(-dy, a.y - r.y1) && clip(dy, r.y2 - a.y) && t1 - t0 > 1e-9;
}

function detour(a: Pt, b: Pt, obstacles: Rect[], margin: number): Pt[] {
  // Um obstáculo que já contém uma das pontas não pode ser contornado.
  const active = obstacles.filter((o) => !inside(a, grow(o, margin)) && !inside(b, grow(o, margin)));
  const blocked = (p: Pt, q: Pt) => active.some((o) => crosses(p, q, grow(o, margin - 1)));
  if (!blocked(a, b)) return [];
  const nodes: Pt[] = [a, b];
  for (const o of active) {
    const g = grow(o, margin);
    for (const c of [
      { x: g.x1, y: g.y1 },
      { x: g.x2, y: g.y1 },
      { x: g.x2, y: g.y2 },
      { x: g.x1, y: g.y2 },
    ])
      if (c.x >= 0 && c.x <= WORLD_W && c.y >= 0 && c.y <= WORLD_H) nodes.push(c);
  }
  const n = nodes.length;
  const dist = Array<number>(n).fill(Infinity);
  const prev = Array<number>(n).fill(-1);
  const done = Array<boolean>(n).fill(false);
  dist[0] = 0;
  for (;;) {
    let u = -1;
    for (let i = 0; i < n; i++) if (!done[i] && (u < 0 || (dist[i] ?? Infinity) < (dist[u] ?? Infinity))) u = i;
    const pu = nodes[u];
    if (u < 0 || !pu || dist[u] === Infinity) return [];
    if (u === 1) break;
    done[u] = true;
    for (let v = 0; v < n; v++) {
      const pv = nodes[v];
      if (done[v] || !pv || blocked(pu, pv)) continue;
      const d = (dist[u] ?? 0) + Math.hypot(pv.x - pu.x, pv.y - pu.y);
      if (d < (dist[v] ?? Infinity)) {
        dist[v] = d;
        prev[v] = u;
      }
    }
  }
  const out: Pt[] = [];
  for (let i = prev[1] ?? -1; i > 0; i = prev[i] ?? -1) {
    const p = nodes[i];
    if (p) out.unshift(p);
  }
  return out;
}

/** Ajusta o caminho do fio para contornar a porta e a janela. */
export function routeWire(pts: Pt[], obstacles: Rect[] = OBSTACLES, margin = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    if (!p) continue;
    if (prev) out.push(...detour(prev, p, obstacles, margin));
    out.push(p);
  }
  return out;
}
