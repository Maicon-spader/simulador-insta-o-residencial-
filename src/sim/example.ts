import { makeComp, type Comp, type Wire } from "./model";

/** Circuito inicial: uma lâmpada comandada por interruptor simples. */
export function exampleCircuit(phaseVolt: number): { comps: Comp[]; wires: Wire[] } {
  const fonte = makeComp("fonte", "fonte", 70, 150, phaseVolt);
  const bn = makeComp("barra_n", "bn", 330, 170, phaseVolt);
  const bpe = makeComp("barra_pe", "bpe", 330, 230, phaseVolt);
  const dj = { ...makeComp("disj1", "dj1", 90, 330, phaseVolt), rating: 10 };
  const sw = { ...makeComp("int_simples", "int1", 960, 576, phaseVolt), on: true };
  const lamp = makeComp("lamp_inc", "lamp1", 1200, 90, phaseVolt);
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
      w("w1", ["fonte", "F1"], ["dj1", "in"], "vermelho", [[105, 300], [117, 300]]),
      w("w2", ["fonte", "N"], ["bn", "t0"], "azul", [[195, 290], [300, 290], [300, 188]]),
      w("w3", ["fonte", "PE"], ["bpe", "t0"], "verde_amarelo", [[240, 275], [316, 275], [316, 248]]),
      w("w4", ["dj1", "out"], ["int1", "A"], "vermelho", [[117, 500], [930, 500], [930, 540], [1002, 540]]),
      w("w5", ["int1", "B"], ["lamp1", "A"], "amarelo", [[1002, 730], [1090, 730], [1090, 50], [1230, 50]]),
      w("w6", ["lamp1", "B"], ["bn", "t3"], "azul", [[1260, 30], [454, 30]]),
    ],
  };
}
