// Perspectiva do cômodo: em que superfície um ponto está e como uma peça se inclina para acompanhá-la.

export interface Rect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const WORLD_W = 2000;
export const WORLD_H = 1100;

/** Parede do fundo. */
export const BACK: Rect = { x1: 520, y1: 200, x2: 1480, y2: 900 };

export type Surface = "fundo" | "esquerda" | "direita" | "teto" | "piso";

/** Superfície do cômodo em que o ponto está. */
export function surfaceAt(x: number, y: number): Surface {
  // k = 0 na borda da tela, 1 no canto com a parede do fundo.
  const k = x < BACK.x1 ? x / BACK.x1 : x > BACK.x2 ? (WORLD_W - x) / (WORLD_W - BACK.x2) : 1;
  const top = BACK.y1 * k;
  const bottom = WORLD_H - (WORLD_H - BACK.y2) * k;
  if (y < top) return "teto";
  if (y > bottom) return "piso";
  return x < BACK.x1 ? "esquerda" : x > BACK.x2 ? "direita" : "fundo";
}

interface P {
  x: number;
  y: number;
}

/** Encontro das retas a→b e c→d (ponto de fuga de uma superfície). */
function meet(a: P, b: P, c: P, d: P): P {
  const r = { x: b.x - a.x, y: b.y - a.y };
  const s = { x: d.x - c.x, y: d.y - c.y };
  const t = ((c.x - a.x) * s.y - (c.y - a.y) * s.x) / (r.x * s.y - r.y * s.x);
  return { x: a.x + r.x * t, y: a.y + r.y * t };
}

const TL = { x: 0, y: 0 };
const TR = { x: WORLD_W, y: 0 };
const BL = { x: 0, y: WORLD_H };
const BR = { x: WORLD_W, y: WORLD_H };
const bTL = { x: BACK.x1, y: BACK.y1 };
const bTR = { x: BACK.x2, y: BACK.y1 };
const bBL = { x: BACK.x1, y: BACK.y2 };
const bBR = { x: BACK.x2, y: BACK.y2 };

const VANISH: Record<Exclude<Surface, "fundo">, P> = {
  esquerda: meet(TL, bTL, BL, bBL),
  direita: meet(TR, bTR, BR, bBR),
  teto: meet(TL, bTL, TR, bTR),
  piso: meet(BL, bBL, BR, bBR),
};

/** Quanto a peça "encolhe" na direção que se afasta de quem olha. */
export const DEPTH = 0.8;
/** No teto e no piso a peça nunca deita mais do que isto (parte vertical mínima da direção). */
const MIN_UP = 0.75;

/** Inclinação da peça: (a, b) é para onde vai o lado horizontal e (c, d) o lado vertical. */
export interface Tilt {
  a: number;
  b: number;
  c: number;
  d: number;
}

/** Inclinação que faz uma peça centrada em (x, y) acompanhar a parede, o teto ou o piso. */
export function tiltAt(x: number, y: number): Tilt {
  const s = surfaceAt(x, y);
  if (s === "fundo") return { a: 1, b: 0, c: 0, d: 1 };
  const v = VANISH[s];
  let dx = v.x - x;
  let dy = v.y - y;
  const len = Math.hypot(dx, dy) || 1;
  dx = (dx / len) * DEPTH;
  dy = (dy / len) * DEPTH;
  if (s === "esquerda" || s === "direita") {
    // Nas paredes laterais as linhas horizontais apontam para o fundo do cômodo.
    const sign = dx < 0 ? -1 : 1;
    return { a: dx * sign, b: dy * sign, c: 0, d: 1 };
  }
  // No teto e no piso são as linhas verticais que apontam para o fundo.
  // Perto dos cantos a inclinação é limitada para a peça não ficar achatada demais.
  const sign = dy < 0 ? -1 : 1;
  const up = Math.max(Math.abs(dy) / DEPTH, MIN_UP);
  const side = Math.sqrt(1 - up * up) * Math.sign(dx * sign);
  return { a: 1, b: 0, c: side * DEPTH, d: up * DEPTH };
}
