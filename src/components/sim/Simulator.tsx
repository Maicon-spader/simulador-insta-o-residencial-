import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Gauge, MousePointer2, RotateCcw, Trash2, Zap } from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORIES,
  DEFS,
  GAUGES,
  WIRE_COLORS,
  caption,
  makeComp,
  type Comp,
  type CompType,
  type Pt,
  type TermRef,
  type Wire,
} from "@/sim/model";
import { exampleCircuit } from "@/sim/example";
import { simulate, voltageBetween } from "@/sim/solver";
import { CompArt } from "./Art";
import { Canvas, type Selection } from "./Canvas";
import { Inspector, fmt } from "./Inspector";

const FREQ = 60;

const SLOTS: Record<string, (i: number) => Pt> = {
  quadro: (i) => ({ x: 90 + (i % 4) * 115, y: 330 + Math.floor(i / 4) * 180 }),
  iluminacao: (i) => ({ x: 980 + (i % 5) * 190, y: 90 + Math.floor(i / 5) * 190 }),
  comando: (i) => ({ x: 960 + (i % 6) * 160, y: 576 }),
  tomadas: (i) => ({ x: 960 + (i % 6) * 160, y: 832 }),
};

function freeSpot(type: CompType, comps: Comp[]): Pt {
  const d = DEFS[type];
  const slot = SLOTS[d.category];
  for (let i = 0; i < 60; i++) {
    const base = slot ? slot(i) : { x: 100, y: 100 };
    const pt = type === "chuveiro" ? { x: 1820 - i * 150, y: 300 } : type === "barra_n" || type === "barra_pe" ? { x: 330, y: 170 + i * 60 } : base;
    const hit = comps.some((c) => {
      const o = DEFS[c.type];
      return pt.x < c.x + o.w + 10 && pt.x + d.w + 10 > c.x && pt.y < c.y + o.h + 20 && pt.y + d.h + 20 > c.y;
    });
    if (!hit) return pt;
  }
  return { x: 700, y: 400 };
}

const sameTerm = (a: TermRef, b: TermRef) => a.comp === b.comp && a.term === b.term;

export function Simulator() {
  const [phaseVolt, setPhaseVolt] = useState(127);
  const [comps, setComps] = useState<Comp[]>(() => exampleCircuit(127).comps);
  const [wires, setWires] = useState<Wire[]>(() => exampleCircuit(127).wires);
  const [selection, setSelection] = useState<Selection>(null);
  const [pending, setPending] = useState<{ from: TermRef; points: Pt[] } | null>(null);
  const [color, setColor] = useState("vermelho");
  const [gauge, setGauge] = useState(1.5);
  const [multimeter, setMultimeter] = useState(false);
  const [probes, setProbes] = useState<TermRef[]>([]);
  const seq = useRef(1);
  const newId = (p: string) => `${p}${Date.now().toString(36)}${seq.current++}`;

  const sim = useMemo(() => simulate({ comps, wires, phaseVolt }), [comps, wires, phaseVolt]);

  useEffect(() => {
    if (sim.events.length === 0) return;
    setComps((cs) =>
      cs.map((c) => {
        const ev = sim.events.find((e) => e.compId === c.id);
        if (!ev) return c;
        return ev.kind === "queima" ? { ...c, burned: true } : { ...c, on: false, tripped: true };
      }),
    );
    for (const ev of sim.events) {
      const c = comps.find((x) => x.id === ev.compId);
      const name = c ? caption(c) : "Dispositivo";
      const msg =
        ev.kind === "curto"
          ? `Curto-circuito! ${name} desarmou (${fmt(ev.value, 0)} A).`
          : ev.kind === "sobrecarga"
            ? `Corrente demais! ${name} desarmou com ${fmt(ev.value, 1)} A.`
            : ev.kind === "dr"
              ? `O DR desarmou: ${fmt(ev.value * 1000, 0)} mA de corrente escaparam do circuito.`
              : `A lâmpada queimou: recebeu ${fmt(ev.value, 0)} V.`;
      toast.error(msg, { id: `${ev.compId}-${ev.kind}` });
    }
  }, [sim, comps]);

  const addComp = (type: CompType) => {
    const id = newId("c");
    setComps((cs) => {
      const pt = freeSpot(type, cs);
      return [...cs, makeComp(type, id, pt.x, pt.y, phaseVolt)];
    });
    setSelection({ kind: "comp", id });
  };

  const patchComp = useCallback((id: string, patch: Partial<Comp>) => {
    setComps((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, []);

  const onAction = (id: string, action: string) => {
    setComps((cs) =>
      cs.map((c) => {
        if (c.id !== id) return c;
        if (action === "toggle") return { ...c, on: !c.on, tripped: false };
        if (action === "toggle2") return { ...c, on2: !c.on2 };
        if (action === "pos") return { ...c, pos: c.pos === 0 ? 1 : 0 };
        if (action === "test" && c.on) return { ...c, on: false, tripped: true };
        return c;
      }),
    );
    if (action === "test") toast.info("Teste do DR: ele desligou, como deve fazer. Clique na alavanca para religar.", { id: "dr-test" });
  };

  const onTerminal = (ref: TermRef) => {
    if (multimeter) {
      setProbes((ps) => (ps.length >= 2 ? [ref] : [...ps, ref]));
      return;
    }
    if (!pending) {
      setPending({ from: ref, points: [] });
      setSelection(null);
      return;
    }
    if (sameTerm(pending.from, ref)) {
      setPending(null);
      return;
    }
    const id = newId("w");
    setWires((ws) => [...ws, { id, from: pending.from, to: ref, color, gauge, points: pending.points }]);
    setPending(null);
    setSelection({ kind: "wire", id });
  };

  const onBackground = (pt: Pt) => {
    if (pending) setPending({ ...pending, points: [...pending.points, { x: Math.round(pt.x / 10) * 10, y: Math.round(pt.y / 10) * 10 }] });
    else setSelection(null);
  };

  const removeSelected = useCallback(() => {
    if (!selection) return;
    if (selection.kind === "wire") setWires((ws) => ws.filter((w) => w.id !== selection.id));
    else {
      const c = comps.find((x) => x.id === selection.id);
      if (!c || c.type === "fonte") return;
      setComps((cs) => cs.filter((x) => x.id !== selection.id));
      setWires((ws) => ws.filter((w) => w.from.comp !== selection.id && w.to.comp !== selection.id));
      setProbes((ps) => ps.filter((q) => q.comp !== selection.id));
    }
    setSelection(null);
  }, [selection, comps]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "Escape") setPending(null);
      if (e.key === "Delete" || e.key === "Backspace") removeSelected();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removeSelected]);

  const changeVolt = (v: number) => {
    setComps((cs) => cs.map((c) => (c.volt === phaseVolt && c.type !== "chuveiro" ? { ...c, volt: v } : c)));
    setPhaseVolt(v);
  };

  const load = (empty: boolean) => {
    const ex = exampleCircuit(phaseVolt);
    setComps(empty ? ex.comps.filter((c) => c.type === "fonte" || c.type === "barra_n" || c.type === "barra_pe") : ex.comps);
    setWires(empty ? ex.wires.filter((w) => w.id === "w2" || w.id === "w3") : ex.wires);
    setSelection(null);
    setPending(null);
    setProbes([]);
  };

  const selComp = selection?.kind === "comp" ? (comps.find((c) => c.id === selection.id) ?? null) : null;
  const selWire = selection?.kind === "wire" ? (wires.find((w) => w.id === selection.id) ?? null) : null;
  const [pa, pb] = probes;
  const probeV = pa && pb ? voltageBetween(sim, `${pa.comp}:${pa.term}`, `${pb.comp}:${pb.term}`) : null;

  const hint = multimeter
    ? probeV === null
      ? "Multímetro: clique em dois parafusos dourados para medir a tensão entre eles."
      : `Multímetro: ${fmt(probeV, 1)} V entre os dois pontos. Clique em outro parafuso para medir de novo.`
    : pending
      ? "Agora clique em outro parafuso para terminar o fio. Clique no vazio para fazer uma curva. Esc cancela."
      : "Clique em um parafuso dourado para começar um fio. Arraste as peças para mudar de lugar.";

  const btn = "flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-bold transition-colors";

  return (
    <div className="flex h-dvh flex-col bg-background text-foreground">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card px-3 py-2">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Zap className="size-5" />
          </span>
          <h1 className="truncate font-display text-lg leading-tight font-bold sm:text-xl">Simulador de Instalações Elétricas</h1>
        </div>

        <label className="flex items-center gap-2 text-sm font-bold">
          Rede
          <select
            aria-label="Tensão da rede"
            className="rounded-md border border-input bg-background px-2 py-1.5 text-sm font-bold"
            value={phaseVolt}
            onChange={(e) => changeVolt(Number(e.target.value))}
          >
            <option value={127}>127 V / 220 V</option>
            <option value={220}>220 V / 380 V</option>
          </select>
          <span className="rounded-md bg-meter-bg px-2 py-1 font-mono text-meter">{FREQ} Hz</span>
        </label>

        <div className="flex rounded-lg bg-muted p-1" role="group" aria-label="Ferramenta">
          <button type="button" aria-pressed={!multimeter} className={`${btn} ${!multimeter ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`} onClick={() => { setMultimeter(false); setProbes([]); }}>
            <MousePointer2 className="size-4" /> Montar
          </button>
          <button type="button" aria-pressed={multimeter} className={`${btn} ${multimeter ? "bg-primary text-primary-foreground" : "hover:bg-accent"}`} onClick={() => { setMultimeter(true); setPending(null); setSelection(null); }}>
            <Gauge className="size-4" /> Multímetro
          </button>
        </div>

        <div className="ml-auto flex gap-2">
          <button type="button" className={`${btn} border border-border hover:bg-accent`} onClick={() => load(false)}>
            <RotateCcw className="size-4" /> Exemplo
          </button>
          <button type="button" className={`${btn} border border-border hover:bg-accent`} onClick={() => load(true)}>
            <Trash2 className="size-4" /> Limpar
          </button>
        </div>
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border bg-card/60 px-3 py-2">
        <span className="text-sm font-extrabold">Fio:</span>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Cor do fio">
          {WIRE_COLORS.map((c) => (
            <button
              key={c.id}
              type="button"
              role="radio"
              aria-checked={color === c.id}
              aria-label={`${c.label} (${c.use})`}
              title={`${c.label} — ${c.use}`}
              className={`size-7 rounded-full border-2 ${color === c.id ? "border-primary ring-2 ring-primary" : "border-border"}`}
              style={{ background: c.id === "verde_amarelo" ? `repeating-linear-gradient(45deg, ${c.hex} 0 5px, #f2d21f 5px 10px)` : c.hex }}
              onClick={() => setColor(c.id)}
            />
          ))}
        </div>
        <span className="text-xs font-bold text-muted-foreground">
          {WIRE_COLORS.find((c) => c.id === color)?.label} = {WIRE_COLORS.find((c) => c.id === color)?.use}
        </span>
        <div className="flex flex-wrap gap-1" role="radiogroup" aria-label="Grossura do fio">
          {GAUGES.map((g) => (
            <button
              key={g.mm2}
              type="button"
              role="radio"
              aria-checked={gauge === g.mm2}
              title={`Aguenta até ${fmt(g.capacity, 1)} A`}
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold ${gauge === g.mm2 ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent"}`}
              onClick={() => setGauge(g.mm2)}
            >
              <span className="rounded-full bg-current" style={{ width: 18, height: g.width }} />
              {fmt(g.mm2, 1)} mm²
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        <aside className="shrink-0 overflow-auto border-b border-border bg-card p-2 lg:w-60 lg:border-r lg:border-b-0" aria-label="Peças">
          <div className="flex gap-3 lg:block lg:space-y-3">
            {CATEGORIES.map((cat) => (
              <section key={cat.id} className="shrink-0">
                <h2 className="mb-1.5 px-1 text-xs font-extrabold tracking-wide whitespace-nowrap text-muted-foreground uppercase">{cat.label}</h2>
                <div className="flex gap-1.5 lg:grid lg:grid-cols-2">
                  {cat.types.map((t) => {
                    const d = DEFS[t];
                    return (
                      <button
                        key={t}
                        type="button"
                        title={d.label}
                        aria-label={`Adicionar ${d.label}`}
                        className="flex w-24 shrink-0 flex-col items-center gap-1 rounded-lg border border-border bg-muted p-2 text-center hover:border-primary hover:bg-accent lg:w-auto"
                        onClick={() => addComp(t)}
                      >
                        <svg viewBox={`-4 -4 ${d.w + 8} ${d.h + 8}`} className="h-14 w-full" aria-hidden="true">
                          <CompArt comp={makeComp(t, t, 0, 0, phaseVolt)} reading={null} onAction={null} />
                        </svg>
                        <span className="text-[11px] leading-tight font-bold">{d.short}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        </aside>

        <main className="relative min-h-[45vh] min-w-0 flex-1">
          <Canvas
            comps={comps}
            wires={wires}
            sim={sim}
            selection={selection}
            pending={pending ? { ...pending, color, gauge } : null}
            probes={probes}
            onSelect={setSelection}
            onMove={(id, x, y) => patchComp(id, { x, y })}
            onTerminal={onTerminal}
            onBackground={onBackground}
            onAction={onAction}
          />
          <p className="pointer-events-none absolute top-2 left-1/2 w-[calc(100%-1rem)] max-w-xl -translate-x-1/2 rounded-full border border-border bg-card/95 px-4 py-1.5 text-center text-xs font-bold shadow-lg sm:text-sm" data-testid="hint">
            {hint}
          </p>
        </main>

        <aside className="max-h-[40vh] shrink-0 overflow-y-auto border-t border-border bg-card p-3 lg:max-h-none lg:w-80 lg:border-t-0 lg:border-l" aria-label="Medidas">
          <Inspector
            comp={selComp}
            wire={selWire}
            sim={sim}
            phaseVolt={phaseVolt}
            freq={FREQ}
            probeV={probeV}
            multimeter={multimeter}
            onPatchComp={patchComp}
            onPatchWire={(id, patch) => setWires((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w)))}
            onDelete={removeSelected}
            onSelect={setSelection}
          />
        </aside>
      </div>
    </div>
  );
}
