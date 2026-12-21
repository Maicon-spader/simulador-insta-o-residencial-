import { AlertTriangle, CircleAlert, CircleCheck, Trash2, X } from "lucide-react";
import {
  APPLIANCES,
  DEFS,
  GAUGES,
  SIZES,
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
    <div className="rounded-md border border-border bg-meter-bg px-2 py-1" title={props.hint}>
      <div className="text-[10px] font-bold tracking-wide text-muted-foreground uppercase">{props.label}</div>
      <div className="font-mono text-sm leading-tight font-bold text-meter" data-testid={props.testId}>
        {props.value} <span className="text-xs">{props.unit}</span>
      </div>
    </div>
  );
}

function Meters({ v, i, p, freq }: { v: number; i: number; p: number | null; freq: number }) {
  return (
    <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
      <Meter label="Tensão" value={fmt(v, 1)} unit="V" hint={TERMS.tensao} testId="m-tensao" />
      <Meter label="Corrente" value={fmt(i, i < 1 ? 3 : 2)} unit="A" hint={TERMS.corrente} testId="m-corrente" />
      {p !== null && <Meter label="Potência" value={fmt(p, 0)} unit="W" hint={TERMS.potencia} testId="m-potencia" />}
      <Meter label="Frequência" value={fmt(freq, 0)} unit="Hz" hint={TERMS.frequencia} testId="m-frequencia" />
    </div>
  );
}

function Title({ text, onClose }: { text: string; onClose: (() => void) | null }) {
  return (
    <div className="flex items-start justify-between gap-2">
      <h2 className="font-display text-base leading-tight font-bold">{text}</h2>
      {onClose && (
        <button type="button" aria-label="Fechar" className="shrink-0 rounded-md p-1 hover:bg-accent" onClick={onClose}>
          <X className="size-4" />
        </button>
      )}
    </div>
  );
}

const selectCls =
  "w-full rounded-md border border-input bg-background px-2 py-1 text-xs font-semibold text-foreground focus:ring-2 focus:ring-ring focus:outline-hidden";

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
  freq: number;
  probeV: number | null;
  multimeter: boolean;
  onPatchComp: (id: string, patch: Partial<Comp>) => void;
  onPatchWire: (id: string, patch: Partial<Wire>) => void;
  onDelete: () => void;
  onClose: () => void;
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
      <div className="space-y-2.5">
        <div>
          <Title text={d.label} onClose={p.onClose} />
          <p className="mt-1 text-xs text-muted-foreground">{INFO[comp.type]}</p>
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
        {comp.type === "sensor" && (
          <button
            type="button"
            aria-pressed={comp.on}
            className={`w-full rounded-md border px-2 py-1.5 text-xs font-bold ${comp.on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-accent"}`}
            onClick={() => p.onPatchComp(comp.id, { on: !comp.on })}
          >
            {comp.on ? "Tem alguém passando" : "Ninguém por perto"}
          </button>
        )}
        {comp.type === "rele_foto" && (
          <button
            type="button"
            aria-pressed={comp.on}
            className={`w-full rounded-md border px-2 py-1.5 text-xs font-bold ${comp.on ? "border-primary bg-primary text-primary-foreground" : "border-input bg-background hover:bg-accent"}`}
            onClick={() => p.onPatchComp(comp.id, { on: !comp.on })}
          >
            {comp.on ? "Está escuro (noite)" : "Está claro (dia)"}
          </button>
        )}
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

        {d.ratings.length > 0 && (
          <Field label="Corrente máxima (A)">
            <select aria-label="Corrente máxima" className={selectCls} value={comp.rating} onChange={(e) => p.onPatchComp(comp.id, { rating: Number(e.target.value) })}>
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
        <Field label="Tamanho">
          <select aria-label="Tamanho" className={selectCls} value={comp.scale} onChange={(e) => p.onPatchComp(comp.id, { scale: Number(e.target.value) })}>
            {SIZES.map((z) => (
              <option key={z.scale} value={z.scale}>{z.label}</option>
            ))}
          </select>
        </Field>
        {mine.map((w, i) => (
          <p key={i} className="flex gap-2 rounded-lg border border-destructive bg-destructive/10 p-2 text-xs">
            <X className="mt-0.5 size-4 shrink-0 text-destructive" strokeWidth={4} />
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
    const i = sim.wires[wire.id]?.i ?? 0;
    const mine = sim.warnings.filter((w) => w.wireId === wire.id);
    return (
      <div className="space-y-2.5">
        <div>
          <Title text="Fio (condutor)" onClose={p.onClose} />
          <p className="mt-1 text-xs text-muted-foreground">
            A cor mostra a função do fio: {colorOf(wire.color).label.toLowerCase()} é usado para {colorOf(wire.color).use}.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-1.5 md:grid-cols-1">
          <Meter label="Corrente" value={fmt(i, i < 1 ? 3 : 2)} unit="A" hint={TERMS.corrente} testId="m-corrente" />
          <Meter label="Frequência" value={fmt(p.freq, 0)} unit="Hz" hint={TERMS.frequencia} testId="m-frequencia" />
        </div>
        <Field label="Cor">
          <select className={selectCls} value={wire.color} onChange={(e) => p.onPatchWire(wire.id, { color: e.target.value })}>
            {WIRE_COLORS.map((c) => (
              <option key={c.id} value={c.id}>{c.label} — {c.use}</option>
            ))}
          </select>
        </Field>
        <Field label="Grossura">
          <select className={selectCls} value={wire.gauge} onChange={(e) => p.onPatchWire(wire.id, { gauge: Number(e.target.value) })}>
            {GAUGES.map((g) => (
              <option key={g.mm2} value={g.mm2}>{fmt(g.mm2, 1)} mm²</option>
            ))}
          </select>
        </Field>
        {mine.map((w, k) => (
          <p key={k} className="flex gap-2 rounded-lg border border-destructive bg-destructive/10 p-2 text-xs">
            <X className="mt-0.5 size-4 shrink-0 text-destructive" strokeWidth={4} />
            {w.text}
          </p>
        ))}
        <button type="button" className="flex w-full items-center justify-center gap-2 rounded-md border border-destructive px-3 py-1.5 text-xs font-bold text-destructive hover:bg-destructive/15" onClick={p.onDelete}>
          <Trash2 className="size-4" /> Remover fio
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      <Title text="Medidor da casa" onClose={null} />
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
        <h3 className="mb-1.5 text-xs font-extrabold">Avisos</h3>
        {sim.warnings.length === 0 ? (
          <p className="flex items-center gap-2 rounded-lg bg-muted p-2 text-xs">
            <CircleCheck className="size-4 shrink-0 text-meter" /> Tudo certo com a instalação!
          </p>
        ) : (
          <ul className="space-y-2">
            {sim.warnings.map((w, i) => (
              <li key={i}>
                <button
                  type="button"
                  className="flex w-full gap-2 rounded-lg bg-muted p-2 text-left text-xs hover:bg-accent"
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
    </div>
  );
}
