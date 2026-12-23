import { describe, expect, it } from "vitest";
import { DEFS, makeComp, placement, terminalPos, type CompType } from "@/sim/model";
import { BACK, surfaceAt, tiltAt } from "@/sim/perspective";

describe("peças acompanham o ângulo do cômodo", () => {
  it("reconhece parede do fundo, paredes laterais, teto e piso", () => {
    expect(surfaceAt(1000, 550)).toBe("fundo");
    expect(surfaceAt(200, 550)).toBe("esquerda");
    expect(surfaceAt(1800, 550)).toBe("direita");
    expect(surfaceAt(1000, 80)).toBe("teto");
    expect(surfaceAt(1000, 1000)).toBe("piso");
    // Perto do canto de cima da tela, logo acima da quina da parede esquerda.
    expect(surfaceAt(260, 60)).toBe("teto");
    expect(surfaceAt(260, 140)).toBe("esquerda");
  });

  it("na parede do fundo a peça fica reta", () => {
    expect(tiltAt(1000, 550)).toEqual({ a: 1, b: 0, c: 0, d: 1 });
  });

  it("na parede esquerda o lado de cima segue a quina com o teto", () => {
    // Um ponto sobre a quina teto–parede esquerda: a inclinação é a da própria quina.
    const t = tiltAt(260, 100.0001);
    expect(t.b / t.a).toBeCloseTo(BACK.y1 / BACK.x1, 3);
    expect(t.c).toBe(0);
    expect(t.d).toBe(1);
    // Acima do meio desce em direção ao fundo; abaixo do meio sobe.
    expect(tiltAt(200, 300).b).toBeGreaterThan(0);
    expect(tiltAt(200, 800).b).toBeLessThan(0);
  });

  it("a parede direita é o espelho da esquerda", () => {
    const l = tiltAt(200, 300);
    const r = tiltAt(1800, 300);
    expect(r.a).toBeCloseTo(l.a, 6);
    expect(r.b).toBeCloseTo(-l.b, 6);
  });

  it("no teto e no piso os lados da peça apontam para o fundo do cômodo", () => {
    expect(tiltAt(1000, 80).c).toBeCloseTo(0, 6);
    expect(tiltAt(400, 80).c).toBeGreaterThan(0);
    expect(tiltAt(1600, 80).c).toBeLessThan(0);
    expect(tiltAt(400, 1020).c).toBeLessThan(0);
    expect(tiltAt(1600, 1020).c).toBeGreaterThan(0);
    expect(tiltAt(400, 80).b).toBe(0);
  });

  it("lâmpadas e sensores ficam retos no teto e no piso; as outras peças se inclinam", () => {
    // Centro da peça em (400, 80) no teto e em (400, 1020) no piso.
    const at = (type: CompType, cy: number) => {
      const d = DEFS[type];
      return placement(makeComp(type, "p", 400 - d.w / 2, cy - d.h / 2, 127));
    };
    for (const cy of [80, 1020]) {
      for (const type of ["lamp_inc", "lamp_hal", "lamp_led", "sensor", "rele_foto"] as const) {
        const m = at(type, cy);
        expect([m.a, m.b, m.c, m.d]).toEqual([1, 0, 0, 1]);
      }
      for (const type of ["int_simples", "tomada", "chuveiro"] as const) expect(at(type, cy).c).not.toBe(0);
    }
    // Na parede lateral a lâmpada continua acompanhando o ângulo.
    const d = DEFS.lamp_led;
    expect(placement(makeComp("lamp_led", "p", 200 - d.w / 2, 300 - d.h / 2, 127)).b).toBeGreaterThan(0);
  });

  it("os parafusos acompanham a inclinação e o centro da peça não sai do lugar", () => {
    const c = makeComp("int_simples", "i", 150, 400, 127);
    const m = placement(c);
    expect(m.cx).toBe(150 + 42);
    expect(m.cy).toBe(400 + 62);
    const a = terminalPos(c, "A");
    const b = terminalPos(c, "B");
    // A e B ficam na mesma vertical da peça, e a parede lateral mantém as verticais.
    expect(a.x).toBeCloseTo(b.x, 6);
    expect(b.y - a.y).toBeCloseTo(100, 6);
    // O centro entre eles continua sendo o centro da peça.
    expect((a.x + b.x) / 2).toBeCloseTo(m.cx, 6);
    expect((a.y + b.y) / 2).toBeCloseTo(m.cy, 6);
  });
});
