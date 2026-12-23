// Modelo de dados do simulador: componentes, terminais, condutores e catálogos.
import { surfaceAt, tiltAt } from "./perspective";

export { WORLD_H, WORLD_W } from "./perspective";

export type CompType =
  | "fonte"
  | "barra_n"
  | "barra_pe"
  | "disj1"
  | "disj2"
  | "dr"
  | "dps"
  | "lamp_inc"
  | "lamp_hal"
  | "lamp_led"
  | "lamp_tub"
  | "int_simples"
  | "int_duplo"
  | "int_paralelo"
  | "int_inter"
  | "sensor"
  | "rele_foto"
  | "int_tomada"
  | "dimmer"
  | "minuteria"
  | "tomada"
  | "chuveiro"
  | "campainha";

export type Category = "quadro" | "iluminacao" | "comando" | "tomadas";

export interface Terminal {
  id: string;
  label: string;
  x: number;
  y: number;
}

export interface CompDef {
  label: string;
  short: string;
  category: Category;
  w: number;
  h: number;
  terminals: Terminal[];
  /** Correntes nominais disponíveis (A). */
  ratings: number[];
  /** Potências disponíveis (W). */
  powers: number[];
  hasVolt: boolean;
  init: { rating: number; power: number; on: boolean };
}

export interface Comp {
  id: string;
  type: CompType;
  x: number;
  y: number;
  on: boolean;
  on2: boolean;
  pos: 0 | 1;
  rating: number;
  power: number;
  volt: number;
  tripped: boolean;
  burned: boolean;
  /** Tamanho da peça no ambiente (1 = normal). */
  scale: number;
  /** Intensidade escolhida no dimmer (0 a 100 %). */
  level: number;
}

export interface TermRef {
  comp: string;
  term: string;
}

export interface Pt {
  x: number;
  y: number;
}

export interface Wire {
  id: string;
  from: TermRef;
  to: TermRef;
  color: string;
  gauge: number;
  points: Pt[];
}

/** Tempo que a minuteria fica ligada depois de apertar o botão (segundos). */
export const MINUTERIA_S = 10;

/** Escala do ambiente: pixels por metro. */
export const PX_PER_M = 320;

export const APPLIANCES: { power: number; label: string }[] = [
  { power: 0, label: "Nenhum aparelho" },
  { power: 10, label: "Carregador de celular" },
  { power: 100, label: "Ventilador" },
  { power: 150, label: "Televisor" },
  { power: 300, label: "Geladeira" },
  { power: 1000, label: "Ferro de passar" },
  { power: 1200, label: "Micro-ondas" },
  { power: 1500, label: "Aquecedor" },
  { power: 1900, label: "Secador de cabelo" },
];

const bar = (n: number): Terminal[] =>
  Array.from({ length: n }, (_, i) => ({ id: `t${i}`, label: "", x: 22 + 34 * i, y: 18 }));

const none = { ratings: [], powers: [], hasVolt: false };

export const DEFS: Record<CompType, CompDef> = {
  fonte: {
    label: "Entrada de energia",
    short: "Entrada",
    category: "quadro",
    w: 200,
    h: 110,
    terminals: [
      { id: "F1", label: "F1", x: 35, y: 92 },
      { id: "F2", label: "F2", x: 80, y: 92 },
      { id: "N", label: "N", x: 125, y: 92 },
      { id: "PE", label: "PE", x: 170, y: 92 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: true },
  },
  barra_n: {
    label: "Barramento de neutro",
    short: "Barra N",
    category: "quadro",
    w: 180,
    h: 36,
    terminals: bar(5),
    ...none,
    init: { rating: 0, power: 0, on: true },
  },
  barra_pe: {
    label: "Barramento de terra",
    short: "Barra PE",
    category: "quadro",
    w: 180,
    h: 36,
    terminals: bar(5),
    ...none,
    init: { rating: 0, power: 0, on: true },
  },
  disj1: {
    label: "Disjuntor monopolar",
    short: "Disjuntor 1P",
    category: "quadro",
    w: 54,
    h: 130,
    terminals: [
      { id: "in", label: "1", x: 27, y: 14 },
      { id: "out", label: "2", x: 27, y: 116 },
    ],
    ratings: [6, 10, 16, 20, 25, 32, 40, 50],
    powers: [],
    hasVolt: false,
    init: { rating: 16, power: 0, on: true },
  },
  disj2: {
    label: "Disjuntor bipolar",
    short: "Disjuntor 2P",
    category: "quadro",
    w: 90,
    h: 130,
    terminals: [
      { id: "in1", label: "1", x: 25, y: 14 },
      { id: "in2", label: "3", x: 65, y: 14 },
      { id: "out1", label: "2", x: 25, y: 116 },
      { id: "out2", label: "4", x: 65, y: 116 },
    ],
    ratings: [10, 16, 20, 25, 32, 40, 50],
    powers: [],
    hasVolt: false,
    init: { rating: 32, power: 0, on: true },
  },
  dr: {
    label: "Interruptor DR (30 mA)",
    short: "DR",
    category: "quadro",
    w: 90,
    h: 130,
    terminals: [
      { id: "Lin", label: "L", x: 25, y: 14 },
      { id: "Nin", label: "N", x: 65, y: 14 },
      { id: "Lout", label: "L", x: 25, y: 116 },
      { id: "Nout", label: "N", x: 65, y: 116 },
    ],
    ratings: [25, 40, 63],
    powers: [],
    hasVolt: false,
    init: { rating: 40, power: 0, on: true },
  },
  dps: {
    label: "DPS (protetor de surto)",
    short: "DPS",
    category: "quadro",
    w: 54,
    h: 130,
    terminals: [
      { id: "L", label: "L", x: 27, y: 14 },
      { id: "PE", label: "PE", x: 27, y: 116 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: true },
  },
  lamp_inc: {
    label: "Lâmpada incandescente",
    short: "Incandescente",
    category: "iluminacao",
    w: 90,
    h: 150,
    terminals: [
      { id: "A", label: "", x: 30, y: 13 },
      { id: "B", label: "", x: 60, y: 13 },
    ],
    ratings: [],
    powers: [40, 60, 100, 150],
    hasVolt: true,
    init: { rating: 0, power: 60, on: true },
  },
  lamp_hal: {
    label: "Lâmpada halógena",
    short: "Halógena",
    category: "iluminacao",
    w: 90,
    h: 150,
    terminals: [
      { id: "A", label: "", x: 30, y: 13 },
      { id: "B", label: "", x: 60, y: 13 },
    ],
    ratings: [],
    powers: [28, 42, 70, 100],
    hasVolt: true,
    init: { rating: 0, power: 42, on: true },
  },
  lamp_led: {
    label: "Lâmpada LED",
    short: "LED",
    category: "iluminacao",
    w: 90,
    h: 150,
    terminals: [
      { id: "A", label: "", x: 30, y: 13 },
      { id: "B", label: "", x: 60, y: 13 },
    ],
    ratings: [],
    powers: [6, 9, 12, 15],
    hasVolt: true,
    init: { rating: 0, power: 9, on: true },
  },
  lamp_tub: {
    label: "Lâmpada tubular LED",
    short: "Tubular LED",
    category: "iluminacao",
    w: 220,
    h: 70,
    terminals: [
      { id: "A", label: "", x: 95, y: 13 },
      { id: "B", label: "", x: 125, y: 13 },
    ],
    ratings: [],
    powers: [9, 18, 36],
    hasVolt: true,
    init: { rating: 0, power: 18, on: true },
  },
  int_simples: {
    label: "Interruptor simples",
    short: "Simples",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "A", label: "", x: 42, y: 12 },
      { id: "B", label: "", x: 42, y: 112 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: false },
  },
  int_duplo: {
    label: "Interruptor duplo",
    short: "Duplo",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "A1", label: "", x: 24, y: 12 },
      { id: "A2", label: "", x: 60, y: 12 },
      { id: "B1", label: "", x: 24, y: 112 },
      { id: "B2", label: "", x: 60, y: 112 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: false },
  },
  int_paralelo: {
    label: "Interruptor paralelo (three-way)",
    short: "Paralelo",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "C", label: "C", x: 42, y: 12 },
      { id: "A", label: "1", x: 24, y: 112 },
      { id: "B", label: "2", x: 60, y: 112 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: false },
  },
  int_inter: {
    label: "Interruptor intermediário (four-way)",
    short: "Intermediário",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "A1", label: "1", x: 24, y: 12 },
      { id: "A2", label: "2", x: 60, y: 12 },
      { id: "B1", label: "3", x: 24, y: 112 },
      { id: "B2", label: "4", x: 60, y: 112 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: false },
  },
  sensor: {
    label: "Sensor de presença",
    short: "Sensor",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "F", label: "F", x: 20, y: 12 },
      { id: "N", label: "N", x: 64, y: 12 },
      { id: "R", label: "R", x: 42, y: 112 },
    ],
    ratings: [],
    powers: [],
    hasVolt: true,
    init: { rating: 0, power: 0, on: false },
  },
  rele_foto: {
    label: "Relé fotoelétrico",
    short: "Relé fotoelétrico",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "F", label: "F", x: 20, y: 112 },
      { id: "N", label: "N", x: 64, y: 112 },
      { id: "R", label: "R", x: 42, y: 112 },
    ],
    ratings: [],
    powers: [],
    hasVolt: true,
    init: { rating: 0, power: 0, on: false },
  },
  int_tomada: {
    label: "Interruptor com tomada",
    short: "Interruptor + tomada",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "A", label: "", x: 16, y: 12 },
      { id: "B", label: "", x: 16, y: 112 },
      { id: "F", label: "F", x: 44, y: 12 },
      { id: "N", label: "N", x: 68, y: 12 },
      { id: "PE", label: "PE", x: 56, y: 112 },
    ],
    ratings: [10, 20],
    powers: APPLIANCES.map((a) => a.power),
    hasVolt: true,
    init: { rating: 10, power: 0, on: false },
  },
  dimmer: {
    label: "Dimmer (controle de brilho)",
    short: "Dimmer",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "A", label: "", x: 42, y: 12 },
      { id: "B", label: "", x: 42, y: 112 },
    ],
    ...none,
    init: { rating: 0, power: 0, on: true },
  },
  minuteria: {
    label: "Minuteria",
    short: "Minuteria",
    category: "comando",
    w: 84,
    h: 124,
    terminals: [
      { id: "L", label: "L", x: 20, y: 12 },
      { id: "N", label: "N", x: 64, y: 12 },
      { id: "Lo", label: "Lo", x: 20, y: 112 },
      { id: "RN", label: "RN", x: 64, y: 112 },
    ],
    ratings: [],
    powers: [],
    hasVolt: true,
    init: { rating: 0, power: 0, on: false },
  },
  tomada: {
    label: "Tomada 2P+T",
    short: "Tomada",
    category: "tomadas",
    w: 84,
    h: 124,
    terminals: [
      { id: "F", label: "F", x: 20, y: 12 },
      { id: "N", label: "N", x: 64, y: 12 },
      { id: "PE", label: "PE", x: 42, y: 112 },
    ],
    ratings: [10, 20],
    powers: APPLIANCES.map((a) => a.power),
    hasVolt: true,
    init: { rating: 10, power: 0, on: true },
  },
  chuveiro: {
    label: "Chuveiro elétrico",
    short: "Chuveiro",
    category: "tomadas",
    w: 120,
    h: 130,
    terminals: [
      { id: "A", label: "F", x: 30, y: 13 },
      { id: "B", label: "F/N", x: 60, y: 13 },
      { id: "PE", label: "PE", x: 90, y: 13 },
    ],
    ratings: [],
    powers: [4400, 5500, 6800, 7500],
    hasVolt: true,
    init: { rating: 0, power: 5500, on: true },
  },
  campainha: {
    label: "Campainha",
    short: "Campainha",
    category: "tomadas",
    w: 84,
    h: 124,
    terminals: [
      { id: "A", label: "", x: 24, y: 12 },
      { id: "B", label: "", x: 60, y: 12 },
    ],
    ratings: [],
    powers: [],
    hasVolt: true,
    init: { rating: 0, power: 10, on: true },
  },
};

export const CATEGORIES: { id: Category; label: string; types: CompType[] }[] = [
  { id: "quadro", label: "Quadro de distribuição", types: ["disj1", "disj2", "dr", "dps", "barra_n", "barra_pe"] },
  { id: "iluminacao", label: "Lâmpadas", types: ["lamp_inc", "lamp_hal", "lamp_led", "lamp_tub"] },
  { id: "comando", label: "Interruptores e sensores", types: ["int_simples", "int_duplo", "int_paralelo", "int_inter", "int_tomada", "dimmer", "sensor", "rele_foto", "minuteria"] },
  { id: "tomadas", label: "Tomadas e cargas", types: ["tomada", "chuveiro", "campainha"] },
];

export const VOLTS = [127, 220];

export const SIZES: { scale: number; label: string }[] = [
  { scale: 0.75, label: "Pequeno" },
  { scale: 1, label: "Normal" },
  { scale: 1.3, label: "Grande" },
];

export interface WireColor {
  id: string;
  label: string;
  hex: string;
  use: string;
}

export const WIRE_COLORS: WireColor[] = [
  { id: "vermelho", label: "Vermelho", hex: "#d12b2b", use: "fase" },
  { id: "preto", label: "Preto", hex: "#1c1c1e", use: "fase" },
  { id: "marrom", label: "Marrom", hex: "#7a4a26", use: "fase" },
  { id: "amarelo", label: "Amarelo", hex: "#e6c21c", use: "retorno" },
  { id: "branco", label: "Branco", hex: "#f1f1ee", use: "retorno" },
  { id: "cinza", label: "Cinza", hex: "#8d9096", use: "retorno" },
  { id: "azul", label: "Azul-claro", hex: "#3aa3ea", use: "neutro" },
  { id: "verde", label: "Verde", hex: "#1f9d4a", use: "terra" },
  { id: "verde_amarelo", label: "Verde-amarelo", hex: "#1f9d4a", use: "terra" },
];

export const colorOf = (id: string): WireColor =>
  WIRE_COLORS.find((c) => c.id === id) ?? { id, label: id, hex: "#1c1c1e", use: "fase" };

/** Seções (mm²) e capacidade de condução (A) — NBR 5410, método B1, 2 condutores carregados, PVC 70 °C. */
export const GAUGES: { mm2: number; capacity: number; width: number }[] = [
  { mm2: 1.5, capacity: 17.5, width: 4 },
  { mm2: 2.5, capacity: 24, width: 5 },
  { mm2: 4, capacity: 32, width: 6 },
  { mm2: 6, capacity: 41, width: 7.5 },
  { mm2: 10, capacity: 57, width: 9 },
];

export const gaugeOf = (mm2: number) =>
  GAUGES.find((g) => g.mm2 === mm2) ?? { mm2, capacity: 17.5, width: 4 };

export function makeComp(type: CompType, id: string, x: number, y: number, phaseVolt: number): Comp {
  const d = DEFS[type];
  return {
    id,
    type,
    x,
    y,
    on: d.init.on,
    on2: false,
    pos: 0,
    rating: d.init.rating,
    power: d.init.power,
    volt: type === "chuveiro" ? 220 : phaseVolt,
    tripped: false,
    burned: false,
    scale: 1,
    level: 100,
  };
}

/** Como o desenho da peça vai para o cômodo: tamanho + inclinação da superfície onde ela está. */
export interface Placement {
  /** Matriz (a, b, c, d, e, f) que leva um ponto do desenho para o cômodo. */
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
  /** Centro da peça e meia altura ocupada no cômodo. */
  cx: number;
  cy: number;
  halfH: number;
}

export function placement(comp: Comp): Placement {
  const def = DEFS[comp.type];
  const hw = (def.w * comp.scale) / 2;
  const hh = (def.h * comp.scale) / 2;
  const cx = comp.x + hw;
  const cy = comp.y + hh;
  // Lâmpadas e sensores ficam retos no teto e no piso; as outras peças acompanham o ângulo.
  const s = surfaceAt(cx, cy);
  const flat = (s === "teto" || s === "piso") && (isLamp(comp.type) || isAuto(comp.type));
  const t = flat ? { a: 1, b: 0, c: 0, d: 1 } : tiltAt(cx, cy);
  return {
    a: t.a * comp.scale,
    b: t.b * comp.scale,
    c: t.c * comp.scale,
    d: t.d * comp.scale,
    e: cx - t.a * hw - t.c * hh,
    f: cy - t.b * hw - t.d * hh,
    cx,
    cy,
    halfH: Math.abs(t.b) * hw + Math.abs(t.d) * hh,
  };
}

export function terminalPos(comp: Comp, term: string): Pt {
  const t = DEFS[comp.type].terminals.find((x) => x.id === term);
  const m = placement(comp);
  const x = t?.x ?? 0;
  const y = t?.y ?? 0;
  return { x: m.a * x + m.c * y + m.e, y: m.b * x + m.d * y + m.f };
}

export function wirePoints(wire: Wire, byId: Map<string, Comp>): Pt[] {
  const a = byId.get(wire.from.comp);
  const b = byId.get(wire.to.comp);
  if (!a || !b) return [];
  return [terminalPos(a, wire.from.term), ...wire.points, terminalPos(b, wire.to.term)];
}

/** Comprimento do condutor em metros, pela escala do ambiente. */
export function wireLength(wire: Wire, byId: Map<string, Comp>): number {
  const pts = wirePoints(wire, byId);
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i - 1];
    const q = pts[i];
    if (p && q) len += Math.hypot(q.x - p.x, q.y - p.y);
  }
  return Math.max(len / PX_PER_M, 0.1);
}

export const isLamp = (t: CompType) => t === "lamp_inc" || t === "lamp_hal" || t === "lamp_led" || t === "lamp_tub";
export const isSwitch = (t: CompType) =>
  t === "int_simples" || t === "int_duplo" || t === "int_paralelo" || t === "int_inter" || t === "dimmer";
/** Peças que têm uma tomada (fase, neutro e terra). */
export const isOutlet = (t: CompType) => t === "tomada" || t === "int_tomada";
/** Comandos automáticos: precisam de fase e neutro e ligam a carga pelo parafuso R. */
export const isAuto = (t: CompType) => t === "sensor" || t === "rele_foto";
export const isBreaker = (t: CompType) => t === "disj1" || t === "disj2";

export function caption(c: Comp): string {
  const d = DEFS[c.type];
  if (isBreaker(c.type)) return `${d.short} · C${c.rating}`;
  if (c.type === "dr") return `DR ${c.rating} A · 30 mA`;
  if (isLamp(c.type)) return `${d.short} · ${c.power} W · ${c.volt} V`;
  if (isOutlet(c.type)) {
    const ap = APPLIANCES.find((a) => a.power === c.power);
    return `${c.type === "tomada" ? "Tomada" : "Interruptor + tomada"} ${c.rating} A${c.power > 0 && ap ? ` · ${ap.label}` : ""}`;
  }
  if (c.type === "sensor") return `Sensor de presença · ${c.volt} V`;
  if (c.type === "rele_foto") return `Relé fotoelétrico · ${c.volt} V`;
  if (c.type === "minuteria" || c.type === "campainha") return `${d.short} · ${c.volt} V`;
  if (c.type === "dimmer") return `Dimmer · ${c.level}%`;
  if (c.type === "chuveiro") return `Chuveiro · ${c.power} W · ${c.volt} V`;
  return d.short;
}
