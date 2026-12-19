import { makeComp, type Comp, type Wire } from "./model";

/** Circuito inicial: uma lâmpada comandada por interruptor simples. */
export function exampleCircuit(phaseVolt: number): { comps: Comp[]; wires: Wire[] } {
  const fonte = makeComp("fonte", "fonte", 565, 195, phaseVolt);
  const bn = makeComp("barra_n", "bn", 790, 205, phaseVolt);
  const bpe = makeComp("barra_pe", "bpe", 790, 255, phaseVolt);
  const dj = { ...makeComp("disj1", "dj1", 585, 365, phaseVolt), rating: 10 };
  const sw = { ...makeComp("int_simples", "int1", 1300, 620, phaseVolt), on: true };
  const lamp = makeComp("lamp_inc", "lamp1", 1000, 60, phaseVolt);
  const w = (
    id: string,
    a: [string, string],
    b: [string, string],
    color: string,
    points: [number, number][],
  ): Wire => ({
    id,
    from: { comp: a[0], term: a[1] },
    to: { comp: b[0], term: b[1] },
    color,
    gauge: 1.5,
    points: points.map(([x, y]) => ({ x, y })),
  });
  return {
    comps: [fonte, bn, bpe, dj, sw, lamp],
    wires: [
      w("w1", ["fonte", "F1"], ["dj1", "in"], "vermelho", []),
      w("w2", ["fonte", "N"], ["bn", "t0"], "azul", [[690, 330], [775, 330], [775, 223]]),
      w("w3", ["fonte", "PE"], ["bpe", "t0"], "verde_amarelo", [[735, 310], [812, 310]]),
      w("w4", ["dj1", "out"], ["int1", "A"], "vermelho", [[612, 600], [1342, 600]]),
      w("w5", ["int1", "B"], ["lamp1", "A"], "amarelo", [[1450, 760], [1450, 100], [1030, 40]]),
      w("w6", ["lamp1", "B"], ["bn", "t3"], "azul", [[1060, 40], [914, 100]]),
    ],
  };
}
