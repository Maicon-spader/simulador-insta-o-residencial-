// Solucionador do circuito em regime senoidal (cargas resistivas, análise nodal com fasores).
import {
  DEFS,
  gaugeOf,
  isAuto,
  isBreaker,
  isLamp,
  isOutlet,
  isSwitch,
  colorOf,
  wireLength,
  type Comp,
  type Wire,
} from "./model";

export interface Complex {
  re: number;
  im: number;
}

export interface CompReading {
  /** Tensão eficaz (V) nos terminais da carga ou na saída do dispositivo. */
  v: number;
  /** Corrente eficaz (A). */
  i: number;
  /** Potência ativa (W). */
  p: number;
  /** Corrente diferencial-residual (A), só para o DR. */
  residual: number;
}

export type WireRole = "neutro" | "terra" | "outro";

export interface WireReading {
  i: number;
  drop: number;
  capacity: number;
  length: number;
  role: WireRole;
}

export interface SimEvent {
  compId: string;
  kind: "sobrecarga" | "curto" | "dr" | "queima";
  value: number;
}

export interface Warning {
  level: "erro" | "aviso";
  text: string;
  compId: string | null;
  wireId: string | null;
}

export interface SimResult {
  comps: Record<string, CompReading>;
  wires: Record<string, WireReading>;
  nodeV: Record<string, Complex>;
  events: SimEvent[];
  warnings: Warning[];
  totalP: number;
  totalI: number;
}

export interface SimInput {
  comps: Comp[];
  wires: Wire[];
  /** Tensão fase-neutro da rede (V). */
  phaseVolt: number;
}

const RS = 0.02; // impedância da rede (Ω)
const RC = 0.002; // resistência de contato (Ω)
/** Consumo do sensor de presença em espera (W). */
const SENSOR_W = 1;
/** Resistores internos da minuteria que "sentem" o botão ligado no parafuso RN (Ω). */
const SENSE = 100000;
/** Resistência de teste usada para ajustar o dimmer (Ω). */
const PROBE = 100;
const LEAK = 1e-9; // condutância de fuga numérica (S)
const RHO = 0.0172; // resistividade do cobre (Ω·mm²/m)
export const DR_SENS = 0.03; // 30 mA

const mag = (c: Complex) => Math.hypot(c.re, c.im);
const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });

interface El {
  a: number;
  b: number;
  g: number;
  ref: string;
  tag: string;
}

interface Net {
  idx: Map<string, number>;
  els: El[];
  fixed: Map<number, Complex>;
}

interface State {
  /** Sensores e minuterias sem fase e neutro. */
  unpowered: Set<string>;
  /** Minuterias acionadas por um botão ligado no parafuso RN. */
  triggered: Set<string>;
  /** Resistência de cada dimmer para a intensidade escolhida. */
  dimR: Map<string, number>;
}

function build(comps: Comp[], wires: Wire[], phaseVolt: number, byId: Map<string, Comp>, st: State): Net {
  const { unpowered } = st;
  const idx = new Map<string, number>();
  const node = (k: string) => {
    let i = idx.get(k);
    if (i === undefined) {
      i = idx.size;
      idx.set(k, i);
    }
    return i;
  };
  const els: El[] = [];
  const add = (a: number, b: number, r: number, ref: string, tag: string) =>
    els.push({ a, b, g: 1 / r, ref, tag });

  const GND = node("#gnd");
  const SF1 = node("#f1");
  const SF2 = node("#f2");
  const fixed = new Map<number, Complex>([
    [GND, { re: 0, im: 0 }],
    [SF1, { re: phaseVolt, im: 0 }],
    // Segunda fase defasada de 120°: tensão entre fases = √3 × tensão de fase.
    [SF2, { re: phaseVolt * -0.5, im: phaseVolt * -Math.sqrt(3) * 0.5 }],
  ]);

  for (const c of comps) {
    const t = (id: string) => node(`${c.id}:${id}`);
    for (const term of DEFS[c.type].terminals) t(term.id);
    switch (c.type) {
      case "fonte":
        if (c.on) {
          add(SF1, t("F1"), RS, c.id, "F1");
          add(SF2, t("F2"), RS, c.id, "F2");
        }
        add(t("N"), GND, RS, c.id, "N");
        add(t("PE"), GND, RS, c.id, "PE");
        break;
      case "barra_n":
      case "barra_pe":
        for (let i = 1; i < 5; i++) add(t("t0"), t(`t${i}`), 0.0005, c.id, `b${i}`);
        break;
      case "disj1":
        if (c.on) add(t("in"), t("out"), RC, c.id, "p0");
        break;
      case "disj2":
        if (c.on) {
          add(t("in1"), t("out1"), RC, c.id, "p0");
          add(t("in2"), t("out2"), RC, c.id, "p1");
        }
        break;
      case "dr":
        if (c.on) {
          add(t("Lin"), t("Lout"), RC, c.id, "p0");
          add(t("Nin"), t("Nout"), RC, c.id, "p1");
        }
        break;
      case "dps":
        break;
      case "lamp_inc":
      case "lamp_hal":
      case "lamp_led":
      case "lamp_tub":
        if (!c.burned && c.power > 0) add(t("A"), t("B"), (c.volt * c.volt) / c.power, c.id, "load");
        break;
      case "int_simples":
        if (c.on) add(t("A"), t("B"), RC, c.id, "p0");
        break;
      case "int_duplo":
        if (c.on) add(t("A1"), t("B1"), RC, c.id, "p0");
        if (c.on2) add(t("A2"), t("B2"), RC, c.id, "p1");
        break;
      case "int_paralelo":
        add(t("C"), t(c.pos === 0 ? "A" : "B"), RC, c.id, "p0");
        break;
      case "int_inter":
        add(t("A1"), t(c.pos === 0 ? "B1" : "B2"), RC, c.id, "p0");
        add(t("A2"), t(c.pos === 0 ? "B2" : "B1"), RC, c.id, "p1");
        break;
      case "sensor":
      case "rele_foto":
        // Eletrônica entre fase e neutro; o contato só fecha quando acionado (presença ou escuro) e alimentado.
        add(t("F"), t("N"), (c.volt * c.volt) / SENSOR_W, c.id, "load");
        if (c.on && !unpowered.has(c.id)) add(t("F"), t("R"), RC, c.id, "p0");
        break;
      case "minuteria":
        add(t("L"), t("N"), (c.volt * c.volt) / SENSOR_W, c.id, "load");
        // Sem botão ligado, o parafuso RN fica "no meio" entre fase e neutro.
        add(t("L"), t("RN"), SENSE, c.id, "up");
        add(t("RN"), t("N"), SENSE, c.id, "down");
        if ((c.on || st.triggered.has(c.id)) && !unpowered.has(c.id)) add(t("L"), t("Lo"), RC, c.id, "p0");
        break;
      case "dimmer":
        if (c.level > 0) add(t("A"), t("B"), st.dimR.get(c.id) ?? RC, c.id, "p0");
        break;
      case "int_tomada":
        if (c.on) add(t("A"), t("B"), RC, c.id, "p0");
        if (c.power > 0) add(t("F"), t("N"), (c.volt * c.volt) / c.power, c.id, "load");
        break;
      case "tomada":
        if (c.power > 0) add(t("F"), t("N"), (c.volt * c.volt) / c.power, c.id, "load");
        break;
      case "campainha":
      case "chuveiro":
        if (c.power > 0) add(t("A"), t("B"), (c.volt * c.volt) / c.power, c.id, "load");
        break;
    }
  }

  for (const w of wires) {
    if (!byId.has(w.from.comp) || !byId.has(w.to.comp)) continue;
    const r = Math.max((RHO * wireLength(w, byId)) / w.gauge, 0.001);
    add(node(`${w.from.comp}:${w.from.term}`), node(`${w.to.comp}:${w.to.term}`), r, w.id, "wire");
  }
  return { idx, els, fixed };
}

function solve(net: Net): Complex[] {
  const n = net.idx.size;
  const A = new Float64Array(n * n);
  const br = new Float64Array(n);
  const bi = new Float64Array(n);
  const get = (i: number, j: number) => A[i * n + j] as number;
  const inc = (i: number, j: number, v: number) => {
    A[i * n + j] = get(i, j) + v;
  };
  for (const e of net.els) {
    inc(e.a, e.a, e.g);
    inc(e.b, e.b, e.g);
    inc(e.a, e.b, -e.g);
    inc(e.b, e.a, -e.g);
  }
  for (let i = 0; i < n; i++) inc(i, i, LEAK);
  for (const [i, v] of net.fixed) {
    for (let j = 0; j < n; j++) A[i * n + j] = i === j ? 1 : 0;
    br[i] = v.re;
    bi[i] = v.im;
  }
  // Eliminação de Gauss com pivoteamento parcial.
  for (let k = 0; k < n; k++) {
    let p = k;
    let best = Math.abs(get(k, k));
    for (let i = k + 1; i < n; i++) {
      const v = Math.abs(get(i, k));
      if (v > best) {
        best = v;
        p = i;
      }
    }
    if (best < 1e-300) continue;
    if (p !== k) {
      for (let j = k; j < n; j++) {
        const tmp = get(k, j);
        A[k * n + j] = get(p, j);
        A[p * n + j] = tmp;
      }
      const tr = br[k] as number;
      br[k] = br[p] as number;
      br[p] = tr;
      const ti = bi[k] as number;
      bi[k] = bi[p] as number;
      bi[p] = ti;
    }
    const piv = get(k, k);
    for (let i = k + 1; i < n; i++) {
      const f = get(i, k) / piv;
      if (f === 0) continue;
      for (let j = k; j < n; j++) A[i * n + j] = get(i, j) - f * get(k, j);
      br[i] = (br[i] as number) - f * (br[k] as number);
      bi[i] = (bi[i] as number) - f * (bi[k] as number);
    }
  }
  const out: Complex[] = Array.from({ length: n }, () => ({ re: 0, im: 0 }));
  for (let i = n - 1; i >= 0; i--) {
    let sr = br[i] as number;
    let si = bi[i] as number;
    for (let j = i + 1; j < n; j++) {
      const o = out[j];
      if (!o) continue;
      sr -= get(i, j) * o.re;
      si -= get(i, j) * o.im;
    }
    const piv = get(i, i);
    out[i] = Math.abs(piv) < 1e-300 ? { re: 0, im: 0 } : { re: sr / piv, im: si / piv };
  }
  return out;
}

const ZERO: Complex = { re: 0, im: 0 };

export function simulate(input: SimInput): SimResult {
  const comps = input.comps.map((c) => ({ ...c }));
  const byId = new Map(comps.map((c) => [c.id, c]));
  const events: SimEvent[] = [];

  const st: State = { unpowered: new Set(), triggered: new Set(), dimR: new Map() };
  const { unpowered } = st;
  const timed = (c: Comp) => isAuto(c.type) || c.type === "minuteria";
  let net = build(comps, input.wires, input.phaseVolt, byId, st);
  let V = solve(net);
  let cur = new Map<string, Complex>();

  const volt = (k: string): Complex => {
    const i = net.idx.get(k);
    return (i === undefined ? undefined : V[i]) ?? ZERO;
  };
  const I = (ref: string, tag: string) => cur.get(`${ref}|${tag}`) ?? ZERO;
  const compute = () => {
    net = build(comps, input.wires, input.phaseVolt, byId, st);
    V = solve(net);
    cur = new Map();
    for (const e of net.els) {
      const d = sub(V[e.a] ?? ZERO, V[e.b] ?? ZERO);
      cur.set(`${e.ref}|${e.tag}`, { re: d.re * e.g, im: d.im * e.g });
    }
  };
  const residual = (c: Comp) => {
    const a = I(c.id, "p0");
    const b = I(c.id, "p1");
    return Math.hypot(a.re + b.re, a.im + b.im);
  };
  const loadV = (c: Comp) => {
    const [a, b] = isOutlet(c.type) || isAuto(c.type) ? ["F", "N"] : c.type === "minuteria" ? ["L", "N"] : ["A", "B"];
    return mag(sub(volt(`${c.id}:${a}`), volt(`${c.id}:${b}`)));
  };
  // Dimmer: acha a resistência que deixa passar a parte escolhida da potência (com cargas resistivas,
  // o resto do circuito visto pelo dimmer é uma fonte com uma resistência em série).
  const tune = () => {
    for (const c of comps) {
      if (c.type !== "dimmer") continue;
      st.dimR.delete(c.id);
      if (c.level <= 0 || c.level >= 100) continue;
      compute();
      const i0 = mag(I(c.id, "p0"));
      if (i0 < 1e-6) continue;
      st.dimR.set(c.id, PROBE);
      compute();
      const i1 = mag(I(c.id, "p0"));
      st.dimR.delete(c.id);
      if (i0 - i1 < 1e-12) continue;
      const rth = (i1 * PROBE - i0 * RC) / (i0 - i1);
      const k = Math.sqrt(c.level / 100);
      st.dimR.set(c.id, Math.max((rth + RC) / k - rth, RC));
    }
  };

  for (let iter = 0; iter < 40; iter++) {
    tune();
    compute();
    // Sensor sem fase e neutro não tem energia para fechar o relé.
    let lost = false;
    for (const c of comps) {
      if (!timed(c) || unpowered.has(c.id) || loadV(c) >= c.volt * 0.5) continue;
      unpowered.add(c.id);
      lost = true;
    }
    if (lost) continue;
    // Minuteria: um botão que liga o parafuso RN à fase ou ao neutro dá a partida.
    let pressed = false;
    for (const c of comps) {
      if (c.type !== "minuteria" || unpowered.has(c.id) || st.triggered.has(c.id)) continue;
      const rn = volt(`${c.id}:RN`);
      const near = Math.min(mag(sub(rn, volt(`${c.id}:L`))), mag(sub(rn, volt(`${c.id}:N`))));
      if (near >= loadV(c) * 0.2) continue;
      st.triggered.add(c.id);
      pressed = true;
    }
    if (pressed) continue;
    let best: { c: Comp; ratio: number; kind: SimEvent["kind"]; value: number } | null = null;
    for (const c of comps) {
      if (!c.on) continue;
      if (isBreaker(c.type)) {
        const i = Math.max(mag(I(c.id, "p0")), mag(I(c.id, "p1")));
        const ratio = i / c.rating;
        if (ratio > 1.0001 && (!best || ratio > best.ratio))
          best = { c, ratio, kind: ratio > 10 ? "curto" : "sobrecarga", value: i };
      } else if (c.type === "dr") {
        const r = residual(c);
        const ratio = r / DR_SENS;
        if (ratio > 1 && (!best || ratio > best.ratio)) best = { c, ratio, kind: "dr", value: r };
      }
    }
    if (best) {
      best.c.on = false;
      best.c.tripped = true;
      events.push({ compId: best.c.id, kind: best.kind, value: best.value });
      continue;
    }
    let burned = false;
    for (const c of comps) {
      if (!isLamp(c.type) || c.burned) continue;
      const v = loadV(c);
      if (v > c.volt * 1.2) {
        c.burned = true;
        burned = true;
        events.push({ compId: c.id, kind: "queima", value: v });
      }
    }
    if (!burned) break;
  }

  // ---- Leituras ----
  const readings: Record<string, CompReading> = {};
  let totalP = 0;
  let totalI = 0;
  for (const c of comps) {
    const r: CompReading = { v: 0, i: 0, p: 0, residual: 0 };
    const tv = (t: string) => volt(`${c.id}:${t}`);
    if (isLamp(c.type) || isOutlet(c.type) || c.type === "chuveiro" || c.type === "campainha") {
      r.v = loadV(c);
      r.i = mag(I(c.id, "load"));
      r.p = r.v * r.i;
      totalP += r.p;
    } else if (c.type === "fonte") {
      r.i = Math.max(mag(I(c.id, "F1")), mag(I(c.id, "F2")));
      r.v = c.on ? input.phaseVolt : 0;
      totalI = r.i;
    } else if (c.type === "disj1") {
      r.i = mag(I(c.id, "p0"));
      r.v = mag(tv("out"));
    } else if (c.type === "disj2") {
      r.i = Math.max(mag(I(c.id, "p0")), mag(I(c.id, "p1")));
      r.v = mag(sub(tv("out1"), tv("out2")));
    } else if (c.type === "dr") {
      r.i = Math.max(mag(I(c.id, "p0")), mag(I(c.id, "p1")));
      r.v = mag(sub(tv("Lout"), tv("Nout")));
      r.residual = residual(c);
    } else if (c.type === "dps") {
      r.v = mag(sub(tv("L"), tv("PE")));
    } else if (timed(c)) {
      r.v = loadV(c);
      r.i = mag(I(c.id, "p0"));
    } else if (isSwitch(c.type)) {
      r.i = Math.max(mag(I(c.id, "p0")), mag(I(c.id, "p1")));
      r.v = mag(tv(DEFS[c.type].terminals[0]?.id ?? "A"));
    } else {
      r.v = mag(tv("t0"));
      let m = 0;
      for (let i = 1; i < 5; i++) m = Math.max(m, mag(I(c.id, `b${i}`)));
      r.i = m;
    }
    readings[c.id] = r;
  }
  if (readings) for (const c of comps) if (c.type === "fonte") (readings[c.id] as CompReading).p = totalP;

  // ---- Papéis dos condutores (neutro / terra) ----
  const parent = new Map<string, string>();
  const find = (k: string): string => {
    const p = parent.get(k);
    if (p === undefined || p === k) return k;
    const root = find(p);
    parent.set(k, root);
    return root;
  };
  const union = (a: string, b: string) => parent.set(find(a), find(b));
  for (const w of input.wires) union(`${w.from.comp}:${w.from.term}`, `${w.to.comp}:${w.to.term}`);
  for (const c of comps) {
    if (c.type === "barra_n" || c.type === "barra_pe")
      for (let i = 1; i < 5; i++) union(`${c.id}:t0`, `${c.id}:t${i}`);
    if (c.type === "dr") union(`${c.id}:Nin`, `${c.id}:Nout`);
  }
  const fonte = comps.find((c) => c.type === "fonte");
  const nRoot = fonte ? find(`${fonte.id}:N`) : null;
  const peRoot = fonte ? find(`${fonte.id}:PE`) : null;
  const roleOf = (k: string): WireRole => {
    const r = find(k);
    return r === nRoot ? "neutro" : r === peRoot ? "terra" : "outro";
  };

  const warnings: Warning[] = [];
  const warn = (level: Warning["level"], text: string, compId: string | null, wireId: string | null) =>
    warnings.push({ level, text, compId, wireId });
  const n1 = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 1 });

  const wires: Record<string, WireReading> = {};
  for (const w of input.wires) {
    if (!byId.has(w.from.comp) || !byId.has(w.to.comp)) continue;
    const length = wireLength(w, byId);
    const i = mag(I(w.id, "wire"));
    const g = gaugeOf(w.gauge);
    const role = roleOf(`${w.from.comp}:${w.from.term}`);
    wires[w.id] = { i, drop: (i * RHO * length) / w.gauge, capacity: g.capacity, length, role };
    if (i > g.capacity)
      warn(
        "erro",
        `Condutor de ${n1(w.gauge)} mm² com ${n1(i)} A (suporta ${n1(g.capacity)} A): risco de superaquecimento.`,
        null,
        w.id,
      );
    const use = colorOf(w.color).use;
    const both = nRoot !== null && nRoot === peRoot;
    if (role === "neutro" && use !== "neutro" && !(both && use === "terra"))
      warn("aviso", "Condutor de neutro deve ser azul-claro.", null, w.id);
    else if (role === "terra" && use !== "terra" && !(both && use === "neutro"))
      warn("aviso", "Condutor de proteção (terra) deve ser verde ou verde-amarelo.", null, w.id);
    else if (role === "outro" && use === "neutro")
      warn("aviso", "Azul-claro é reservado ao neutro; use outra cor para fase ou retorno.", null, w.id);
    else if (role === "outro" && use === "terra")
      warn("aviso", "Verde e verde-amarelo são reservados ao condutor de proteção.", null, w.id);
  }

  const attached = (compId: string, term: string) =>
    input.wires.filter(
      (w) =>
        (w.from.comp === compId && w.from.term === term) || (w.to.comp === compId && w.to.term === term),
    );

  const dimming = comps.some((k) => k.type === "dimmer" && k.level < 100 && (readings[k.id]?.i ?? 0) > 1e-4);
  for (const c of comps) {
    const r = readings[c.id];
    if (!r) continue;
    const d = DEFS[c.type];
    if (isBreaker(c.type)) {
      const outs = c.type === "disj1" ? ["out"] : ["out1", "out2"];
      const weak = outs.flatMap((t) => attached(c.id, t)).find((w) => gaugeOf(w.gauge).capacity < c.rating);
      if (weak)
        warn(
          "aviso",
          `Disjuntor de ${c.rating} A não protege o condutor de ${n1(weak.gauge)} mm² (suporta ${n1(gaugeOf(weak.gauge).capacity)} A).`,
          c.id,
          null,
        );
    }
    if (isSwitch(c.type) && nRoot !== null && d.terminals.some((t) => find(`${c.id}:${t.id}`) === nRoot))
      warn("aviso", "O interruptor deve seccionar a fase, não o neutro.", c.id, null);
    if (c.type === "int_tomada" && nRoot !== null && ["A", "B"].some((t) => find(`${c.id}:${t}`) === nRoot))
      warn("aviso", "O interruptor deve seccionar a fase, não o neutro.", c.id, null);
    if (isLamp(c.type) && !c.burned && !dimming && r.v > c.volt * 0.05 && r.v < c.volt * 0.85)
      warn("aviso", `Lâmpada com ${n1(r.v)} V (nominal ${c.volt} V): brilho fraco.`, c.id, null);
    if (isOutlet(c.type)) {
      if (r.i > c.rating)
        warn("erro", `Tomada de ${c.rating} A com ${n1(r.i)} A: sobrecarga na tomada.`, c.id, null);
      if (r.v > 10 && peRoot !== null && find(`${c.id}:PE`) !== peRoot)
        warn("aviso", "Tomada sem condutor de proteção (terra) ligado.", c.id, null);
      if (["F", "N", "PE"].some((t) => attached(c.id, t).some((w) => w.gauge < 2.5)))
        warn("aviso", "Circuitos de tomadas exigem condutor de no mínimo 2,5 mm².", c.id, null);
    }
    if ((isOutlet(c.type) || c.type === "chuveiro" || c.type === "campainha") && c.power > 0 && r.v > c.volt * 1.15)
      warn("erro", `Tensão de ${n1(r.v)} V acima da nominal do aparelho (${c.volt} V).`, c.id, null);
    if (isAuto(c.type)) {
      const name = c.type === "sensor" ? "sensor" : "relé fotoelétrico";
      const wired = d.terminals.some((t) => attached(c.id, t.id).length > 0);
      if (r.v > c.volt * 1.15)
        warn("erro", `${name[0]?.toUpperCase() ?? ""}${name.slice(1)} de ${c.volt} V ligado em ${n1(r.v)} V: a tensão é alta demais para ele.`, c.id, null);
      else if (wired && fonte?.on && unpowered.has(c.id))
        warn("aviso", `O ${name} precisa de fase (F) e neutro (N) ligados para funcionar.`, c.id, null);
    }
    if (c.type === "minuteria") {
      const wired = d.terminals.some((t) => attached(c.id, t.id).length > 0);
      if (r.v > c.volt * 1.15)
        warn("erro", `Minuteria de ${c.volt} V ligada em ${n1(r.v)} V: a tensão é alta demais para ela.`, c.id, null);
      else if (wired && fonte?.on && unpowered.has(c.id))
        warn("aviso", "A minuteria precisa de fase (L) e neutro (N) ligados para funcionar.", c.id, null);
    }
    if (c.type === "chuveiro" && r.v > 10 && peRoot !== null && find(`${c.id}:PE`) !== peRoot)
      warn("aviso", "Chuveiro sem condutor de proteção (terra) ligado.", c.id, null);
    if (c.type === "dps" && r.v < 10 && attached(c.id, "L").length > 0)
      warn("aviso", "DPS deve ficar entre uma fase energizada e o barramento de terra.", c.id, null);
  }

  const nodeV: Record<string, Complex> = {};
  for (const [k, i] of net.idx) if (!k.startsWith("#")) nodeV[k] = V[i] ?? ZERO;

  return { comps: readings, wires, nodeV, events, warnings, totalP, totalI };
}

export function voltageBetween(sim: SimResult, a: string, b: string): number {
  return mag(sub(sim.nodeV[a] ?? ZERO, sim.nodeV[b] ?? ZERO));
}
