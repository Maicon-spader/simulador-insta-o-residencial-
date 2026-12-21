import { describe, expect, it } from "vitest";
import { makeComp, type Comp, type CompType, type Wire } from "@/sim/model";
import { simulate } from "@/sim/solver";

let n = 0;
const c = (type: CompType, id: string, patch: Partial<Comp> = {}): Comp => ({
  ...makeComp(type, id, (n++ % 10) * 150, Math.floor(n / 10) * 200, 127),
  ...patch,
});
const w = (a: string, b: string, gauge = 2.5, color = "preto"): Wire => {
  const [ac, at] = a.split(":");
  const [bc, bt] = b.split(":");
  return {
    id: `${a}-${b}`,
    from: { comp: ac ?? "", term: at ?? "" },
    to: { comp: bc ?? "", term: bt ?? "" },
    color,
    gauge,
    points: [],
  };
};
const run = (comps: Comp[], wires: Wire[], phaseVolt = 127) => simulate({ comps, wires, phaseVolt });

describe("simulador de circuitos", () => {
  it("lâmpada de 60 W em 127 V consome cerca de 0,47 A", () => {
    const r = run(
      [c("fonte", "s"), c("disj1", "d", { rating: 10 }), c("int_simples", "i", { on: true }), c("lamp_inc", "l")],
      [w("s:F1", "d:in"), w("d:out", "i:A"), w("i:B", "l:A"), w("l:B", "s:N", 2.5, "azul")],
    );
    expect(r.events).toEqual([]);
    expect(r.comps["l"]?.i).toBeCloseTo(60 / 127, 2);
    expect(r.comps["l"]?.v).toBeCloseTo(127, 0);
    expect(r.comps["l"]?.p).toBeCloseTo(60, 0);
    expect(r.comps["d"]?.i).toBeCloseTo(60 / 127, 2);
  });

  it("interruptor aberto corta a corrente", () => {
    const r = run(
      [c("fonte", "s"), c("int_simples", "i", { on: false }), c("lamp_led", "l")],
      [w("s:F1", "i:A"), w("i:B", "l:A"), w("l:B", "s:N")],
    );
    expect(r.comps["l"]?.i).toBeLessThan(1e-4);
  });

  it("tensão entre as duas fases é 220 V na rede 127 V e 380 V na rede 220 V", () => {
    expect(run([c("fonte", "s"), c("dps", "x")], [w("s:F1", "x:L"), w("s:F2", "x:PE")]).comps["x"]?.v).toBeCloseTo(220, 0);
    expect(run([c("fonte", "s"), c("dps", "x")], [w("s:F1", "x:L"), w("s:F2", "x:PE")], 220).comps["x"]?.v).toBeCloseTo(381, 0);
  });

  it("disjuntor de 10 A desarma por sobrecarga com dois aquecedores de 1500 W", () => {
    const r = run(
      [c("fonte", "s"), c("disj1", "d", { rating: 10 }), c("tomada", "t1", { power: 1500 }), c("tomada", "t2", { power: 1500 })],
      [w("s:F1", "d:in"), w("d:out", "t1:F"), w("t1:F", "t2:F"), w("t1:N", "s:N"), w("t2:N", "s:N")],
    );
    expect(r.events).toHaveLength(1);
    expect(r.events[0]?.kind).toBe("sobrecarga");
    expect(r.events[0]?.value).toBeCloseTo(23.6, 0);
    expect(r.comps["t1"]?.i).toBeLessThan(1e-4);
  });

  it("um aquecedor de 1500 W não desarma o disjuntor de 16 A", () => {
    const r = run(
      [c("fonte", "s"), c("disj1", "d", { rating: 16 }), c("tomada", "t1", { power: 1500 })],
      [w("s:F1", "d:in"), w("d:out", "t1:F"), w("t1:N", "s:N")],
    );
    expect(r.events).toEqual([]);
    expect(r.comps["t1"]?.i).toBeCloseTo(11.8, 0);
  });

  it("curto-circuito entre fase e neutro desarma o disjuntor", () => {
    const r = run([c("fonte", "s"), c("disj1", "d", { rating: 16 })], [w("s:F1", "d:in"), w("d:out", "s:N")]);
    expect(r.events[0]?.kind).toBe("curto");
  });

  it("ligação paralela (three-way) comanda a lâmpada de dois pontos", () => {
    const circuit = (p1: 0 | 1, p2: 0 | 1) =>
      run(
        [c("fonte", "s"), c("int_paralelo", "a", { pos: p1 }), c("int_paralelo", "b", { pos: p2 }), c("lamp_inc", "l")],
        [w("s:F1", "a:C"), w("a:A", "b:A"), w("a:B", "b:B"), w("b:C", "l:A"), w("l:B", "s:N")],
      ).comps["l"]?.i ?? 0;
    expect(circuit(0, 0)).toBeGreaterThan(0.4);
    expect(circuit(1, 0)).toBeLessThan(1e-4);
    expect(circuit(1, 1)).toBeGreaterThan(0.4);
    expect(circuit(0, 1)).toBeLessThan(1e-4);
  });

  it("intermediário (four-way) inverte o estado da lâmpada", () => {
    const circuit = (pos: 0 | 1) =>
      run(
        [c("fonte", "s"), c("int_paralelo", "a"), c("int_inter", "m", { pos }), c("int_paralelo", "b"), c("lamp_inc", "l")],
        [
          w("s:F1", "a:C"), w("a:A", "m:A1"), w("a:B", "m:A2"), w("m:B1", "b:A"), w("m:B2", "b:B"),
          w("b:C", "l:A"), w("l:B", "s:N"),
        ],
      ).comps["l"]?.i ?? 0;
    expect(circuit(0)).toBeGreaterThan(0.4);
    expect(circuit(1)).toBeLessThan(1e-4);
  });

  it("DR não desarma em circuito correto e desarma quando o neutro retorna por fora dele", () => {
    const ok = run(
      [c("fonte", "s"), c("dr", "r"), c("tomada", "t", { power: 1000 })],
      [w("s:F1", "r:Lin"), w("s:N", "r:Nin"), w("r:Lout", "t:F"), w("t:N", "r:Nout")],
    );
    expect(ok.events).toEqual([]);
    expect(ok.comps["r"]?.residual).toBeLessThan(0.001);
    const bad = run(
      [c("fonte", "s"), c("dr", "r"), c("tomada", "t", { power: 1000 })],
      [w("s:F1", "r:Lin"), w("s:N", "r:Nin"), w("r:Lout", "t:F"), w("t:N", "s:N")],
    );
    expect(bad.events[0]?.kind).toBe("dr");
  });

  it("lâmpada de 127 V ligada entre duas fases (220 V) queima", () => {
    const r = run([c("fonte", "s"), c("lamp_inc", "l")], [w("s:F1", "l:A"), w("l:B", "s:F2")]);
    expect(r.events[0]?.kind).toBe("queima");
    expect(r.comps["l"]?.i).toBeLessThan(1e-4);
  });

  it("avisa quando o condutor é fino demais para a corrente", () => {
    const r = run(
      [c("fonte", "s"), c("chuveiro", "ch", { power: 5500, volt: 220 })],
      [w("s:F1", "ch:A", 1.5), w("s:F2", "ch:B", 1.5)],
    );
    expect(r.comps["ch"]?.i).toBeCloseTo(25, 0);
    expect(r.warnings.some((x) => x.level === "erro" && x.wireId !== null)).toBe(true);
  });

  describe("sensor de presença", () => {
    const wiring = [w("s:F1", "p:F"), w("p:N", "s:N", 2.5, "azul"), w("p:R", "l:A"), w("l:B", "s:N", 2.5, "azul")];
    const lampI = (on: boolean, phaseVolt: number, volt: number, wires = wiring) =>
      run([c("fonte", "s"), c("sensor", "p", { on, volt }), c("lamp_led", "l", { volt })], wires, phaseVolt);

    it("acende a lâmpada só quando há alguém, em 127 V e em 220 V", () => {
      expect(lampI(false, 127, 127).comps["l"]?.i).toBeLessThan(1e-4);
      expect(lampI(true, 127, 127).comps["l"]?.p).toBeCloseTo(9, 0);
      expect(lampI(false, 220, 220).comps["l"]?.i).toBeLessThan(1e-4);
      const r = lampI(true, 220, 220);
      expect(r.comps["l"]?.p).toBeCloseTo(9, 0);
      expect(r.comps["p"]?.v).toBeCloseTo(220, 0);
      expect(r.warnings).toEqual([]);
    });

    it("sem neutro o sensor não funciona e avisa", () => {
      const r = lampI(true, 127, 127, wiring.filter((x) => x.id !== "p:N-s:N"));
      expect(r.comps["l"]?.i).toBeLessThan(1e-4);
      expect(r.warnings.some((x) => x.compId === "p" && x.text.includes("neutro"))).toBe(true);
    });

    it("sensor de 127 V em rede de 220 V é marcado como erro", () => {
      const r = run([c("fonte", "s"), c("sensor", "p", { volt: 127 })], [w("s:F1", "p:F"), w("p:N", "s:N", 2.5, "azul")], 220);
      expect(r.warnings.some((x) => x.compId === "p" && x.level === "erro")).toBe(true);
    });
  });

  describe("relé fotoelétrico", () => {
    const wiring = [w("s:F1", "p:F"), w("p:N", "s:N", 2.5, "azul"), w("p:R", "l:A"), w("l:B", "s:N", 2.5, "azul")];
    const circuit = (dark: boolean, phaseVolt: number, volt: number, wires = wiring) =>
      run([c("fonte", "s"), c("rele_foto", "p", { on: dark, volt }), c("lamp_led", "l", { volt })], wires, phaseVolt);

    it("acende a lâmpada só no escuro, em 127 V e em 220 V", () => {
      expect(circuit(false, 127, 127).comps["l"]?.i).toBeLessThan(1e-4);
      expect(circuit(true, 127, 127).comps["l"]?.p).toBeCloseTo(9, 0);
      expect(circuit(false, 220, 220).comps["l"]?.i).toBeLessThan(1e-4);
      const r = circuit(true, 220, 220);
      expect(r.comps["l"]?.p).toBeCloseTo(9, 0);
      expect(r.warnings).toEqual([]);
    });

    it("sem neutro não funciona e avisa", () => {
      const r = circuit(true, 127, 127, wiring.filter((x) => x.id !== "p:N-s:N"));
      expect(r.comps["l"]?.i).toBeLessThan(1e-4);
      expect(r.warnings.some((x) => x.compId === "p" && x.text.includes("relé fotoelétrico"))).toBe(true);
    });

    it("relé de 127 V em rede de 220 V é marcado como erro", () => {
      const r = run([c("fonte", "s"), c("rele_foto", "p", { volt: 127 })], [w("s:F1", "p:F"), w("p:N", "s:N", 2.5, "azul")], 220);
      expect(r.warnings.some((x) => x.compId === "p" && x.level === "erro")).toBe(true);
    });
  });

  it("avisa sobre cor errada no neutro", () => {
    const r = run([c("fonte", "s"), c("lamp_inc", "l")], [w("s:F1", "l:A"), w("l:B", "s:N", 1.5, "preto")]);
    expect(r.warnings.some((x) => x.text.includes("azul-claro"))).toBe(true);
  });
});
