import { describe, expect, it } from "vitest";
import { OBSTACLES, WINDOW, crosses, routeWire } from "@/sim/room";
import { makeComp, terminalPos } from "@/sim/model";

const clear = (pts: { x: number; y: number }[]) => {
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    if (a && b) for (const o of OBSTACLES) if (crosses(a, b, o)) return false;
  }
  return true;
};

describe("passagem dos fios", () => {
  it("contorna a janela em vez de passar por cima dela", () => {
    const a = { x: WINDOW.x1 - 100, y: 400 };
    const b = { x: WINDOW.x2 + 60, y: 420 };
    expect(crosses(a, b, WINDOW)).toBe(true);
    const r = routeWire([a, b]);
    expect(r.length).toBeGreaterThan(2);
    expect(r[0]).toEqual(a);
    expect(r[r.length - 1]).toEqual(b);
    expect(clear(r)).toBe(true);
  });

  it("passa por cima da porta, nunca por baixo", () => {
    const r = routeWire([{ x: 1560, y: 800 }, { x: 1940, y: 800 }]);
    expect(clear(r)).toBe(true);
    expect(Math.min(...r.map((p) => p.y))).toBeLessThan(300);
  });

  it("não mexe em fio que não cruza porta nem janela", () => {
    const pts = [{ x: 600, y: 700 }, { x: 1400, y: 700 }];
    expect(routeWire(pts)).toEqual(pts);
  });
});

describe("tamanho da peça", () => {
  it("os parafusos acompanham o tamanho escolhido", () => {
    const c = { ...makeComp("int_simples", "i", 700, 650, 127), scale: 1.5 };
    const at = terminalPos(c, "B");
    expect(at.x).toBeCloseTo(700 + 42 * 1.5, 6);
    expect(at.y).toBeCloseTo(650 + 112 * 1.5, 6);
  });
});
