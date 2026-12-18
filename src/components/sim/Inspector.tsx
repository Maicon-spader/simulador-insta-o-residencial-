import { AlertTriangle, CircleAlert, CircleCheck, Trash2 } from "lucide-react";
import {
  APPLIANCES,
  DEFS,
  GAUGES,
  VOLTS,
  WIRE_COLORS,
  colorOf,
  isBreaker,
  isLamp,
  type Comp,
  type Wire,
} from "@/sim/model";
import { INFO, TERMS } from "@/sim/info";
import type { SimResult } from "@/sim/solver";
import type { Selection } from "./Canvas";

export const fmt = (v: number, d = 2) =>
  v.toLocaleString("pt-BR", { maximumFractionDigits: d, minimumFractionDigits: 0 });

function Meter(props: { label: string; value: string; unit: string; hint: string; testId: string }) {
  return (
    <div className="rounded-lg border border-border bg-meter-bg p-2.5" title={props.hint}>
      <div className="text-[11px] font-bold tracking-wide text-muted-foreground uppercase">{props.label}</div>
      <div className="font-mono text-xl leading-tight font-bold text-meter" data-testid={props.testId}>
        {props.value} <span className="text-sm">{props.unit}</span>
      </div>
    </div>
  );
}

function Meters({ v, i, p, freq }: { v: number; i: number; p: number | null; freq: number }) {
  return (
    <div className="grid grid-cols-2 gap-2">
      <Meter label="Tensão" value={fmt(v, 1)} unit="V" hint={TERMS.tensao} testId="m-tensao" />
      <Meter label="Corrente" value={fmt(i, i < 1 ? 3 : 2)} unit="A" hint={TERMS.corrente} testId="m-corrente" />
      {p !== null && <Meter label="Potência" value={fmt(p, 0)} unit="W" hint={TERMS.potencia} testId="m-potencia" />}
      <Meter label="Frequência" value={fmt(freq, 0)} unit="Hz" hint={TERMS.frequencia} testId="m-frequencia" />
    </div>
  );
}

function Wave({ v, i, freq }: { v: number; i: number; freq: number }) {
  const sine = (amp: number) => {
    let d = "";
    for (let x = 0; x <= 240; x += 4) d += `${x === 0 ? "M" : "L"}${x} ${40 - amp * Math.sin((x / 120) * 2 * Math.PI)}`;
    return d;
  };
  return (
    <div className="rounded-lg border border-border bg-meter-bg p-2">
      <svg viewBox="0 0 240 80" className="w-full" role="img" aria-label="Onda da tensão e da corrente">
        <path d="M0 40 H240 M120 0 V80" className="stroke-border" strokeWidth={1} />
        <path d={sine(v > 1 ? 32 : 0)} fill="none" className="stroke-primary" strokeWidth={2.5} />
        <path d={sine(i > 0.001 ? 18 : 0)} fill="none" className="stroke-meter" strokeWidth={2.5} />
      </svg>
      <div className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-muted-foreground">
        <span className="font-bold text-primary">— tensão</span>
        <span className="font-bold text-meter">— corrente</span>
        <span>1 volta = {fmt(1000 / freq, 1)} ms</span>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">
        Na tomada a eletricidade vai e volta {freq} vezes por segundo. Pico da tensão: {fmt(v * Math.SQRT2, 0)} V.
      </p>
    </div>
  );
}

const selectCls =
  "w-full rounded-md border border-input bg-background px-2 py-1.5 text-sm font-semibold text-foreground focus:ring-2 focus:ring-ring focus:outline-hidden";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block text-xs font-bold text-muted-foreground">
      {label}
      <div className="mt-1">{children}</div>
    </label>
  );
}

interface Props {
  comp: Comp | null;
  wire: Wire | null;
  sim: SimResult;
  phaseVolt: number;
  freq: number;
  probeV: number | null;
  multimeter: boolean;
  onPatchComp: (id: string, patch: Partial<Comp>) => void;
  onPatchWire: (id: string, patch: Partial<Wire>) => void;
  onDelete: () => void;
  onSelect: (s: Selection) => void;
}

export function Inspector(p: Props) {
  const { comp, wire, sim } = p;

  if (comp) {
    const d = DEFS[comp.type];
    const r = sim.comps[comp.id] ?? { v: 0, i: 0, p: 0, residual: 0 };
    const isLoad = isLamp(comp.type) || comp.type === "tomada" || comp.type === "chuveiro" || comp.type === "fonte";
    const mine = sim.warnings.filter((w) => w.compId === comp.id);
    return (
      <div className="space-y-3">
        <div>
          <h2 className="font-display text-xl leading-tight font-bold">{d.label}</h2>
          <p className="mt-1 text-sm text-muted-foreground">{INFO[comp.type]}</p>
        </div>
        {comp.tripped && (
          <p className="rounded-lg border border-warn bg-warn/15 p-2 text-sm font-bold text-warn">
            Desarmou! Corrija o problema e clique na alavanca para religar.
          </p>
        )}
        {comp.burned && (
          <div className="rounded-lg border border-destructive bg-destructive/15 p-2 text-sm">
            <p className="font-bold text-destructive">Queimou! A tensão era alta demais para esta lâmpada.</p>
            <button type="button" className="mt-2 rounded-md bg-primary px-3 py-1.5 text-sm font-bold text-primary-foreground" onClick={() => p.onPatchComp(comp.id, { burned: false })}>
              Trocar a lâmpada
            </button>
          </div>
        )}
        <Meters v={r.v} i={r.i} p={isLoad ? r.p : null} freq={p.freq} />
        {comp.type === "dr" && (
          <p className="text-xs text-muted-foreground">
            Corrente que “escapou”: <span className="font-mono font-bold text-meter">{fmt(r.residual * 1000, 1)} mA</span> (desarma acima de 30 mA)
          </p>
        )}
        {isBreaker(comp.type) && (
          <div>
            <div className="mb-1 flex justify-between text-xs font-bold text-muted-foreground">
              <span>Uso do disjuntor</span>
              <span>{fmt((r.i / comp.rating) * 100, 0)}%</span>
            </div>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div className={`h-full rounded-full ${r.i / comp.rating > 0.8 ? "bg-destructive" : "bg-meter"}`} style={{ width: `${Math.min(100, (r.i / comp.rating) * 100)}%` }} />
            </div>
          </div>
        )}
        <Wave v={r.v} i={r.i} freq={p.freq} />

        {d.ratings.length > 0 && (
          <Field label="Corrente máxima (A)">
            <select className={selectCls} value={comp.rating} onChange={(e) => p.onPatchComp(comp.id, { rating: Number(e.target.value) })}>
              {d.ratings.map((x) => (
                <option key={x} value={x}>{x} A</option>
              ))}
            </select>
          </Field>
        )}
        {d.powers.length > 0 && (
          <Field label={comp.type === "tomada" ? "Aparelho ligado na tomada" : "Potência"}>
            <select className={selectCls} value={comp.power} onChange={(e) => p.onPatchComp(comp.id, { power: Number(e.target.value) })}>
              {d.powers.map((x) => (
                <option key={x} value={x}>
                  {comp.type === "tomada" ? `${APPLIANCES.find((a) => a.power === x)?.label ?? ""}${x > 0 ? ` (${x} W)` : ""}` : `${x} W`}
                </option>
              ))}
            </select>
          </Field>
        )}
        {d.hasVolt && (
          <Field label={comp.type === "tomada" ? "Tensão do aparelho" : "Tensão de fábrica"}>
            <select className={selectCls} value={comp.volt} onChange={(e) => p.onPatchComp(comp.id, { volt: Number(e.target.value) })}>
              {VOLTS.map((x) => (
                <option key={x} value={x}>{x} V</option>
              ))}
            </select>
          </Field>
        )}
        {mine.map((w, i) => (
          <p key={i} className="flex gap-2 rounded-lg bg-muted p-2 text-sm">
            <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${w.level === "erro" ? "text-destructive" : "text-warn"}`} />
            {w.text}
          </p>
        ))}
        {comp.type !== "fonte" && (
          <button type="button" className="flex w-full items-center justify-center gap-2 rounded-md border border-destructive px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/15" onClick={p.onDelete}>
            <Trash2 className="size-4" /> Remover peça
          </button>
        )}
      </div>
    );
  }

  if (wire) {
    const r = sim.wires[wire.id] ?? { i: 0, drop: 0, capacity: 0, length: 0, role: "outro" as const };
    const mine = sim.warnings.filter((w) => w.wireId === wire.id);
    const ratio = r.capacity > 0 ? r.i / r.capacity : 0;
    return (
      <div className="space-y-3">
        <div>
          <h2 className="font-display text-xl leading-tight font-bold">Fio (condutor)</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            A cor mostra a função do fio e a grossura (mm²) diz quanta corrente ele aguenta sem esquentar.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <Meter label="Corrente" value={fmt(r.i, r.i < 1 ? 3 : 2)} unit="A" hint={TERMS.corrente} testId="m-corrente" />
          <Meter label="Aguenta até" value={fmt(r.capacity, 1)} unit="A" hint="Capacidade do fio" testId="m-capacidade" />
          <Meter label="Comprimento" value={fmt(r.length, 1)} unit="m" hint="Comprimento do fio" testId="m-comprimento" />
          <Meter label="Queda de tensão" value={fmt(r.drop, 2)} unit="V" hint="Tensão perdida no fio" testId="m-queda" />
        </div>
        <div>
          <div className="mb-1 text-xs font-bold text-muted-foreground">Esforço do fio</div>
          <div className="h-3 overflow-hidden rounded-full bg-muted">
            <div className={`h-full rounded-full ${ratio > 1 ? "bg-destructive" : ratio > 0.8 ? "bg-warn" : "bg-meter"}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
          </div>
        </div>
        <Field label="Cor">
          <select className={selectCls} value={wire.color} onChange={(e) => p.onPatchWire(wire.id, { color: e.target.value })}>
            {WIRE_COLORS.map((c) => (
              <option key={c.id} value={c.id}>{c.label} — {c.use}</option>
            ))}
          </select>
        </Field>
        <Field label="Grossura (seção)">
          <select className={selectCls} value={wire.gauge} onChange={(e) => p.onPatchWire(wire.id, { gauge: Number(e.target.value) })}>
            {GAUGES.map((g) => (
              <option key={g.mm2} value={g.mm2}>{fmt(g.mm2, 1)} mm² — até {fmt(g.capacity, 1)} A</option>
            ))}
          </select>
        </Field>
        <p className="text-xs text-muted-foreground">
          Cor atual: <span className="font-bold text-foreground">{colorOf(wire.color).label}</span>, usada para {colorOf(wire.color).use}.
        </p>
        {mine.map((w, i) => (
          <p key={i} className="flex gap-2 rounded-lg bg-muted p-2 text-sm">
            <AlertTriangle className={`mt-0.5 size-4 shrink-0 ${w.level === "erro" ? "text-destructive" : "text-warn"}`} />
            {w.text}
          </p>
        ))}
        <button type="button" className="flex w-full items-center justify-center gap-2 rounded-md border border-destructive px-3 py-2 text-sm font-bold text-destructive hover:bg-destructive/15" onClick={p.onDelete}>
          <Trash2 className="size-4" /> Remover fio
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-xl leading-tight font-bold">Medidor da casa</h2>
        <p className="mt-1 text-sm text-muted-foreground">Clique em uma peça ou em um fio para ver as medidas dele.</p>
      </div>
      <Meters v={sim.comps["fonte"]?.v ?? 0} i={sim.totalI} p={sim.totalP} freq={p.freq} />
      {p.multimeter && (
        <div className="rounded-lg border border-primary bg-primary/10 p-3">
          <div className="text-xs font-bold text-primary uppercase">Multímetro</div>
          <div className="font-mono text-2xl font-bold text-meter" data-testid="m-multimetro">
            {p.probeV === null ? "— V" : `${fmt(p.probeV, 1)} V`}
          </div>
          <p className="text-xs text-muted-foreground">Clique em dois parafusos dourados para medir a tensão entre eles.</p>
        </div>
      )}
      <div>
        <h3 className="mb-2 text-sm font-extrabold">Avisos</h3>
        {sim.warnings.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-muted p-2 text-sm">
            <CircleCheck className="size-4 shrink-0 text-meter" /> Tudo certo com a instalação!
          </p>
        ) : (
          <ul className="space-y-2">
            {sim.warnings.map((w, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="flex w-full gap-2 rounded-lg bg-muted p-2 text-left text-sm hover:bg-accent"
                  onClick={() => p.onSelect(w.wireId ? { kind: "wire", id: w.wireId } : w.compId ? { kind: "comp", id: w.compId } : null)}
                >
                  {w.level === "erro" ? <CircleAlert className="mt-0.5 size-4 shrink-0 text-destructive" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-warn" />}
                  {w.text}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-extrabold">Como montar</h3>
        <ol className="space-y-2 text-sm text-muted-foreground">
          {[
            "Escolha uma peça na lista da esquerda. Ela aparece no ambiente e você pode arrastar.",
            "Escolha a cor e a grossura do fio na barra de cima.",
            "Clique em um parafuso dourado, depois em outro: o fio liga os dois. Clique no vazio para fazer curvas.",
            "A energia sai da fase (F1), passa pelo disjuntor, pelo interruptor, pela lâmpada e volta pelo neutro (N).",
            "Clique nas teclas e alavancas para ligar e desligar. O tracinho branco andando mostra a corrente passando.",
          ].map((t, i) => (
            <li key={i} className="flex gap-2">
              <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-extrabold text-primary-foreground">{i + 1}</span>
              {t}
            </li>
          ))}
        </ol>
      </div>
    </div>
  );
}
