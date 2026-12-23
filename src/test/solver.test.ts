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

describe("lâmpada tubular LED", () => {
  const wires = [w("s:F1", "l:A"), w("l:B", "s:N", 2.5, "azul")];
  it("consome a potência escolhida em 127 V e em 220 V", () => {
    expect(run([c("fonte", "s"), c("lamp_tub", "l", { power: 18 })], wires).comps["l"]?.p).toBeCloseTo(18, 0);
    expect(run([c("fonte", "s"), c("lamp_tub", "l", { power: 36, volt: 220 })], wires, 220).comps["l"]?.p).toBeCloseTo(36, 0);
  });
  it("queima se for de 127 V e receber 220 V", () => {
    const r = run([c("fonte", "s"), c("lamp_tub", "l", { volt: 127 })], wires, 220);
    expect(r.events.some((e) => e.compId === "l" && e.kind === "queima")).toBe(true);
  });
});

describe("campainha", () => {
  const wires = [w("s:F1", "i:A"), w("i:B", "k:A"), w("k:B", "s:N", 2.5, "azul")];
  const ring = (on: boolean, phaseVolt: number, volt: number) =>
    run([c("fonte", "s"), c("int_simples", "i", { on }), c("campainha", "k", { volt })], wires, phaseVolt);
  it("toca só com o botão apertado, em 127 V e em 220 V", () => {
    expect(ring(false, 127, 127).comps["k"]?.v).toBeLessThan(1);
    expect(ring(true, 127, 127).comps["k"]?.v).toBeCloseTo(127, 0);
    const r = ring(true, 220, 220);
    expect(r.comps["k"]?.v).toBeCloseTo(220, 0);
    expect(r.warnings).toEqual([]);
  });
  it("campainha de 127 V em 220 V é marcada como erro", () => {
    expect(ring(true, 220, 127).warnings.some((x) => x.compId === "k" && x.level === "erro")).toBe(true);
  });
});

describe("interruptor com tomada", () => {
  const wires = [
    w("s:F1", "x:A"), w("x:B", "l:A"), w("l:B", "s:N", 2.5, "azul"),
    w("s:F1", "x:F"), w("x:N", "s:N", 2.5, "azul"), w("x:PE", "s:PE", 2.5, "verde"),
  ];
  const circuit = (on: boolean) =>
    run([c("fonte", "s"), c("int_tomada", "x", { on, power: 1000 }), c("lamp_led", "l")], wires);
  it("a tecla comanda a lâmpada e a tomada continua com energia", () => {
    const off = circuit(false);
    expect(off.comps["l"]?.i).toBeLessThan(1e-4);
    expect(off.comps["x"]?.i).toBeCloseTo(1000 / 127, 1);
    const on = circuit(true);
    expect(on.comps["l"]?.p).toBeCloseTo(9, 0);
    expect(on.comps["x"]?.p).toBeCloseTo(1000, -1);
    expect(on.warnings).toEqual([]);
  });
  it("avisa quando a tomada fica sem terra", () => {
    const r = run(
      [c("fonte", "s"), c("int_tomada", "x", { power: 1000 }), c("lamp_led", "l")],
      wires.filter((x) => x.id !== "x:PE-s:PE"),
    );
    expect(r.warnings.some((x) => x.compId === "x" && x.text.includes("terra"))).toBe(true);
  });
});

describe("dimmer", () => {
  const wires = [w("s:F1", "d:A"), w("d:B", "l:A"), w("l:B", "s:N", 2.5, "azul")];
  const at = (level: number) => run([c("fonte", "s"), c("dimmer", "d", { level }), c("lamp_inc", "l", { power: 100 })], wires);
  it("no máximo a lâmpada recebe toda a potência e no zero apaga", () => {
    expect(at(100).comps["l"]?.p).toBeCloseTo(100, 0);
    expect(at(0).comps["l"]?.p).toBeLessThan(0.01);
  });
  it("na metade a lâmpada recebe metade da potência, sem aviso de erro", () => {
    const r = at(50);
    expect(r.comps["l"]?.p).toBeCloseTo(50, 0);
    expect(r.warnings).toEqual([]);
    expect(at(25).comps["l"]?.p).toBeCloseTo(25, 0);
  });
});

describe("minuteria", () => {
  const base = [w("s:F1", "m:L"), w("m:N", "s:N", 2.5, "azul"), w("m:Lo", "l:A"), w("l:B", "s:N", 2.5, "azul")];
  const circuit = (patch: Partial<Comp>, phaseVolt = 127, wires = base, button = false) =>
    run(
      [c("fonte", "s"), c("minuteria", "m", { volt: phaseVolt, ...patch }), c("lamp_led", "l", { volt: phaseVolt }), c("int_simples", "b", { on: button })],
      wires,
      phaseVolt,
    );
  it("parada não acende; com o botão dela apertado acende, em 127 V e em 220 V", () => {
    const idle = circuit({ on: false });
    expect(idle.comps["l"]?.i).toBeLessThan(1e-4);
    expect(idle.warnings).toEqual([]);
    expect(circuit({ on: true }).comps["l"]?.p).toBeCloseTo(9, 0);
    expect(circuit({ on: true }, 220).comps["l"]?.p).toBeCloseTo(9, 0);
  });
  it("um botão ligando RN à fase ou ao neutro dá a partida", () => {
    const fase = [...base, w("s:F1", "b:A"), w("b:B", "m:RN")];
    expect(circuit({}, 127, fase, false).comps["l"]?.i).toBeLessThan(1e-4);
    expect(circuit({}, 127, fase, true).comps["l"]?.p).toBeCloseTo(9, 0);
    const neutro = [...base, w("s:N", "b:A", 2.5, "azul"), w("b:B", "m:RN")];
    expect(circuit({}, 127, neutro, false).comps["l"]?.i).toBeLessThan(1e-4);
    expect(circuit({}, 127, neutro, true).comps["l"]?.p).toBeCloseTo(9, 0);
  });
  it("sem neutro não funciona e avisa; de 127 V em 220 V é erro", () => {
    const r = circuit({ on: true }, 127, base.filter((x) => x.id !== "m:N-s:N"));
    expect(r.comps["l"]?.i).toBeLessThan(1e-4);
    expect(r.warnings.some((x) => x.compId === "m" && x.text.includes("neutro"))).toBe(true);
    const hi = run([c("fonte", "s"), c("minuteria", "m", { volt: 127 })], [w("s:F1", "m:L"), w("m:N", "s:N", 2.5, "azul")], 220);
    expect(hi.warnings.some((x) => x.compId === "m" && x.level === "erro")).toBe(true);
  });
});
