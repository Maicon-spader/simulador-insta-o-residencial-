import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Check, Gauge, MousePointer2, RotateCcw, Trash2, Undo2, Zap } from "lucide-react";
import { toast } from "sonner";
import {
  CATEGORIES,
  DEFS,
  GAUGES,
  SIZES,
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
import { SavePdf } from "./SavePdf";

const FREQ = 60;

/** Lugar onde a peça pedida aparece: no meio do cômodo, sem cair em cima de outra recém-colocada. */
function freeSpot(type: CompType, scale: number, comps: Comp[]): Pt {
  const d = DEFS[type];
  let x = Math.round((1040 - (d.w * scale) / 2) / 10) * 10;
  let y = Math.round((720 - (d.h * scale) / 2) / 10) * 10;
  while (comps.some((c) => Math.abs(c.x - x) < 20 && Math.abs(c.y - y) < 20)) {
    x += 30;
    y += 20;
  }
  return { x, y };
}

const START = (phaseVolt: number): Comp[] => exampleCircuit(phaseVolt).comps.filter((c) => c.type === "fonte");

const sameTerm = (a: TermRef, b: TermRef) => a.comp === b.comp && a.term === b.term;

export function Simulator() {
  const [phaseVolt, setPhaseVolt] = useState(127);
  const [comps, setComps] = useState<Comp[]>(() => START(127));
  const [wires, setWires] = useState<Wire[]>([]);
  const [selection, setSelection] = useState<Selection>(null);
  const [pending, setPending] = useState<{ from: TermRef; points: Pt[] } | null>(null);
  const [color, setColor] = useState("vermelho");
  const [gauge, setGauge] = useState(1.5);
  const [multimeter, setMultimeter] = useState(false);
  const [probes, setProbes] = useState<TermRef[]>([]);
  const [askCat, setAskCat] = useState(CATEGORIES[1]?.id ?? "iluminacao");
  const [askType, setAskType] = useState<CompType>("lamp_led");
  const [askSize, setAskSize] = useState(1);
  const seq = useRef(1);
  const newId = (p: string) => `${p}${Date.now().toString(36)}${seq.current++}`;

  // Desfazer: guarda como o projeto estava antes de cada ação do usuário.
  const [past, setPast] = useState<{ comps: Comp[]; wires: Wire[]; phaseVolt: number }[]>([]);
  const now = useRef({ comps, wires, phaseVolt });
  now.current = { comps, wires, phaseVolt };
  const lastRec = useRef({ key: "", at: 0 });
  /** Ações repetidas em sequência (arrastar, ajustar um valor) contam como uma só. */
  const record = useCallback((key = "") => {
    const t = Date.now();
    const l = lastRec.current;
    if (key && l.key === key && t - l.at < 800) {
      l.at = t;
      return;
    }
    lastRec.current = { key, at: t };
    const snap = now.current;
    setPast((p) => [...p.slice(-59), snap]);
  }, []);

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

  const addComp = (type: CompType, scale: number) => {
    const id = newId("c");
    record();
    setComps((cs) => {
      const pt = freeSpot(type, scale, cs);
      return [...cs, { ...makeComp(type, id, pt.x, pt.y, phaseVolt), scale }];
    });
    setSelection({ kind: "comp", id });
  };

  const patchComp = useCallback((id: string, patch: Partial<Comp>) => {
    record(`patch:${id}`);
    setComps((cs) => cs.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }, [record]);

  const moveComp = (id: string, x: number, y: number) => {
    const c = comps.find((k) => k.id === id);
    if (!c || (c.x === x && c.y === y)) return;
    record(`move:${id}`);
    setComps((cs) => cs.map((k) => (k.id === id ? { ...k, x, y } : k)));
  };

  const onAction = (id: string, action: string) => {
    record();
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
    record();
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
    if (selection.kind === "wire") {
      record();
      setWires((ws) => ws.filter((w) => w.id !== selection.id));
    } else {
      const c = comps.find((x) => x.id === selection.id);
      if (!c || c.type === "fonte") return;
      record();
      setComps((cs) => cs.filter((x) => x.id !== selection.id));
      setWires((ws) => ws.filter((w) => w.from.comp !== selection.id && w.to.comp !== selection.id));
      setProbes((ps) => ps.filter((q) => q.comp !== selection.id));
    }
    setSelection(null);
  }, [selection, comps, record]);

  const undo = useCallback(() => {
    if (pending) {
      setPending(pending.points.length > 0 ? { ...pending, points: pending.points.slice(0, -1) } : null);
      return;
    }
    const prev = past[past.length - 1];
    if (!prev) return;
    lastRec.current = { key: "", at: 0 };
    setPast(past.slice(0, -1));
    setComps(prev.comps);
    setWires(prev.wires);
    setPhaseVolt(prev.phaseVolt);
    setSelection(null);
    setProbes([]);
  }, [pending, past]);
  const canUndo = pending !== null || past.length > 0;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (e.key === "Escape") setPending(null);
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z") {
        e.preventDefault();
        undo();
        return;
      }
      if (e.key === "Delete" || e.key === "Backspace") removeSelected();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removeSelected, undo]);

  const changeVolt = (v: number) => {
    record();
    setComps((cs) => cs.map((c) => (c.volt === phaseVolt && c.type !== "chuveiro" ? { ...c, volt: v } : c)));
    setPhaseVolt(v);
  };

  const load = (empty: boolean) => {
    const ex = exampleCircuit(phaseVolt);
    record();
    setComps(empty ? START(phaseVolt) : ex.comps);
    setWires(empty ? [] : ex.wires);
    setSelection(null);
    setPending(null);
    setProbes([]);
  };

  const selComp = selection?.kind === "comp" ? (comps.find((c) => c.id === selection.id) ?? null) : null;
  const selWire = selection?.kind === "wire" ? (wires.find((w) => w.id === selection.id) ?? null) : null;
  const [pa, pb] = probes;
  const probeV = pa && pb ? voltageBetween(sim, `${pa.comp}:${pa.term}`, `${pb.comp}:${pb.term}`) : null;

  const askCls = "min-w-0 rounded-md border border-input bg-background px-2 py-1.5 text-sm font-bold";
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

        <div className="ml-auto flex flex-wrap gap-2">
          <button
            type="button"
            title="Desfazer a última ação (Ctrl+Z)"
            disabled={!canUndo}
            className={`${btn} border border-border hover:bg-accent disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent`}
            onClick={undo}
          >
            <Undo2 className="size-4" /> Desfazer
          </button>
          <button type="button" className={`${btn} border border-border hover:bg-accent`} onClick={() => load(false)}>
            <RotateCcw className="size-4" /> Exemplo
          </button>
          <button type="button" className={`${btn} border border-border hover:bg-accent`} onClick={() => load(true)}>
            <Trash2 className="size-4" /> Limpar
          </button>
          <SavePdf
            className={`${btn} border border-border hover:bg-accent`}
            network={`Rede ${phaseVolt === 127 ? "127 V / 220 V" : "220 V / 380 V"} · ${FREQ} Hz`}
            onOpen={() => { setSelection(null); setPending(null); }}
          />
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
              className={`flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-bold ${gauge === g.mm2 ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent"}`}
              onClick={() => setGauge(g.mm2)}
            >
              <span className="rounded-full bg-current" style={{ width: 18, height: g.width }} />
              {fmt(g.mm2, 1)} mm²
            </button>
          ))}
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        <main className="relative min-h-[40vh] min-w-0 flex-1">
          <Canvas
            comps={comps}
            wires={wires}
            sim={sim}
            selection={selection}
            pending={pending ? { ...pending, color, gauge } : null}
            probes={probes}
            onSelect={setSelection}
            onMove={moveComp}
            onTerminal={onTerminal}
            onBackground={onBackground}
            onAction={onAction}
          />
        </main>

        <aside className="max-h-[30vh] shrink-0 overflow-y-auto border-t border-border bg-card p-2.5 md:max-h-none md:w-40 md:border-t-0 md:border-l" aria-label="Informações">
          <Inspector
            comp={selComp}
            wire={selWire}
            sim={sim}
            freq={FREQ}
            probeV={probeV}
            multimeter={multimeter}
            onPatchComp={patchComp}
            onPatchWire={(id, patch) => { record(`wire:${id}`); setWires((ws) => ws.map((w) => (w.id === id ? { ...w, ...patch } : w))); }}
            onDelete={removeSelected}
            onClose={() => setSelection(null)}
            onSelect={setSelection}
          />
        </aside>
      </div>

      <form
        className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border bg-card px-3 py-2"
        aria-label="Pedir peça"
        onSubmit={(e) => {
          e.preventDefault();
          addComp(askType, askSize);
        }}
      >
        <span className="text-sm font-extrabold">Pedir peça:</span>
        <select
          aria-label="Tipo de peça"
          className={askCls}
          value={askCat}
          onChange={(e) => {
            const cat = CATEGORIES.find((c) => c.id === e.target.value);
            const first = cat?.types[0];
            if (!cat || !first) return;
            setAskCat(cat.id);
            setAskType(first);
          }}
        >
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>{c.label}</option>
          ))}
        </select>
        <select aria-label="Peça" className={askCls} value={askType} onChange={(e) => setAskType(e.target.value as CompType)}>
          {(CATEGORIES.find((c) => c.id === askCat)?.types ?? []).map((t) => (
            <option key={t} value={t}>{DEFS[t].label}</option>
          ))}
        </select>
        <select aria-label="Tamanho da peça" className={askCls} value={askSize} onChange={(e) => setAskSize(Number(e.target.value))}>
          {SIZES.map((z) => (
            <option key={z.scale} value={z.scale}>Tamanho: {z.label}</option>
          ))}
        </select>
        <svg viewBox={`-4 -4 ${DEFS[askType].w + 8} ${DEFS[askType].h + 8}`} className="h-10 w-12 shrink-0 rounded-md bg-muted p-0.5" aria-hidden="true">
          <CompArt comp={makeComp(askType, askType, 0, 0, phaseVolt)} reading={null} onAction={null} />
        </svg>
        <button type="submit" className={`${btn} bg-primary px-5 text-primary-foreground hover:opacity-90`}>
          <Check className="size-4" /> OK
        </button>
      </form>
    </div>
  );
}
