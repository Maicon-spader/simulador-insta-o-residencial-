import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Maximize, Minus, Plus } from "lucide-react";
import {
  DEFS,
  WORLD_H,
  WORLD_W,
  caption,
  colorOf,
  gaugeOf,
  wirePoints,
  type Comp,
  type Pt,
  type TermRef,
  type Wire,
} from "@/sim/model";
import type { SimResult } from "@/sim/solver";
import { CompArt } from "./Art";

export type Selection = { kind: "comp" | "wire"; id: string } | null;

interface Props {
  comps: Comp[];
  wires: Wire[];
  sim: SimResult;
  selection: Selection;
  pending: { from: TermRef; points: Pt[]; color: string; gauge: number } | null;
  probes: TermRef[];
  onSelect: (s: Selection) => void;
  onMove: (id: string, x: number, y: number) => void;
  onTerminal: (ref: TermRef) => void;
  onBackground: (pt: Pt) => void;
  onAction: (id: string, action: string) => void;
}

const MIN_Z = 0.25;
const MAX_Z = 3;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const snap = (v: number) => Math.round(v / 10) * 10;

export function roundedPath(pts: Pt[], r = 16): string {
  const first = pts[0];
  if (!first) return "";
  let d = `M${first.x} ${first.y}`;
  for (let i = 1; i < pts.length; i++) {
    const p = pts[i];
    const prev = pts[i - 1];
    const next = pts[i + 1];
    if (!p || !prev) continue;
    if (!next) {
      d += ` L${p.x} ${p.y}`;
      continue;
    }
    const l1 = Math.hypot(p.x - prev.x, p.y - prev.y);
    const l2 = Math.hypot(next.x - p.x, next.y - p.y);
    const rr = Math.min(r, l1 / 2, l2 / 2);
    if (rr < 1) {
      d += ` L${p.x} ${p.y}`;
      continue;
    }
    const a = { x: p.x - ((p.x - prev.x) / l1) * rr, y: p.y - ((p.y - prev.y) / l1) * rr };
    const b = { x: p.x + ((next.x - p.x) / l2) * rr, y: p.y + ((next.y - p.y) / l2) * rr };
    d += ` L${a.x} ${a.y} Q${p.x} ${p.y} ${b.x} ${b.y}`;
  }
  return d;
}

function Room() {
  return (
    <g>
      <rect x={0} y={0} width={WORLD_W} height={WORLD_H} fill="#e9e3d5" />
      <rect x={0} y={0} width={WORLD_W} height={90} fill="#b9b2a3" />
      <path d="M0 90 H2000" stroke="#8f887a" strokeWidth={3} />
      <text x={1960} y={24} textAnchor="end" fontSize={15} fontWeight={700} fill="#6b6557">
        TETO (os fios passam por cima da laje)
      </text>
      <rect x={0} y={975} width={WORLD_W} height={15} fill="#d3ccbc" />
      <rect x={0} y={990} width={WORLD_W} height={110} fill="#8d6e52" />
      <path d="M0 1026 H2000 M0 1062 H2000 M260 990 V1026 M780 990 V1026 M1340 990 V1026 M520 1026 V1062 M1080 1026 V1062 M1700 1026 V1062" stroke="#73583f" strokeWidth={2} />
      {/* porta */}
      <rect x={640} y={318} width={256} height={672} fill="#a9825c" stroke="#7a5b3c" strokeWidth={6} />
      <rect x={668} y={350} width={200} height={270} rx={4} fill="none" stroke="#8a684a" strokeWidth={4} />
      <rect x={668} y={660} width={200} height={290} rx={4} fill="none" stroke="#8a684a" strokeWidth={4} />
      <circle cx={868} cy={640} r={11} fill="#d9b24a" stroke="#8a6c1c" strokeWidth={2} />
      {/* alturas de referência */}
      <path d="M910 638 H1980" stroke="#a39b88" strokeWidth={2} strokeDasharray="10 10" />
      <text x={1975} y={628} textAnchor="end" fontSize={15} fontWeight={700} fill="#8a8270">
        altura dos interruptores · 1,10 m
      </text>
      <path d="M910 894 H1980" stroke="#a39b88" strokeWidth={2} strokeDasharray="10 10" />
      <text x={1975} y={884} textAnchor="end" fontSize={15} fontWeight={700} fill="#8a8270">
        altura das tomadas · 0,30 m
      </text>
      {/* quadro de distribuição */}
      <rect x={34} y={104} width={552} height={612} rx={14} fill="#aab0b8" />
      <rect x={40} y={110} width={540} height={600} rx={10} fill="#dde0e4" stroke="#8f959c" strokeWidth={2} />
      <text x={310} y={135} textAnchor="middle" fontSize={15} fontWeight={800} fill="#59606a" letterSpacing={2}>
        QUADRO DE DISTRIBUIÇÃO
      </text>
      <rect x={60} y={385} width={500} height={20} rx={3} fill="#b9bec5" stroke="#9aa0a8" strokeWidth={1} />
      <rect x={60} y={565} width={500} height={20} rx={3} fill="#b9bec5" stroke="#9aa0a8" strokeWidth={1} />
    </g>
  );
}

export function Canvas(p: Props) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState({ z: 0.6, x: 0, y: 0 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [cursor, setCursor] = useState<Pt | null>(null);
  const pointers = useRef(new Map<number, Pt>());
  const gesture = useRef<
    | { kind: "pan"; sx: number; sy: number; ox: number; oy: number; moved: boolean }
    | { kind: "drag"; id: string; dx: number; dy: number }
    | { kind: "pinch"; dist: number }
    | null
  >(null);

  const byId = useMemo(() => new Map(p.comps.map((c) => [c.id, c])), [p.comps]);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const z = clamp(Math.min(r.width / WORLD_W, r.height / WORLD_H), MIN_Z, MAX_Z);
    setView({ z, x: (r.width - WORLD_W * z) / 2, y: (r.height - WORLD_H * z) / 2 });
  }, []);
  const touched = useRef(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    fit();
    setReady(true);
    const ro = new ResizeObserver(() => {
      if (!touched.current) fit();
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  const zoomAt = useCallback((px: number, py: number, next: number) => {
    touched.current = true;
    setView((v) => {
      const z = clamp(next, MIN_Z, MAX_Z);
      const k = z / v.z;
      return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
    });
  }, []);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const dy = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1);
      zoomAt(e.clientX - rect.left, e.clientY - rect.top, viewRef.current.z * Math.exp(-dy * 0.0015));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt]);

  const local = (e: { clientX: number; clientY: number }): Pt => {
    const rect = ref.current?.getBoundingClientRect();
    return { x: e.clientX - (rect?.left ?? 0), y: e.clientY - (rect?.top ?? 0) };
  };
  const world = (e: { clientX: number; clientY: number }): Pt => {
    const l = local(e);
    const v = viewRef.current;
    return { x: (l.x - v.x) / v.z, y: (l.y - v.y) / v.z };
  };

  const onDown = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.set(e.pointerId, local(e));
    if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      if (a && b) gesture.current = { kind: "pinch", dist: Math.hypot(a.x - b.x, a.y - b.y) };
      return;
    }
    const target = e.target as Element;
    if (target.closest("[data-toggle],[data-term]")) return;
    const compEl = target.closest("[data-comp]");
    const wireEl = target.closest("[data-wire]");
    if (compEl) {
      const id = compEl.getAttribute("data-comp") ?? "";
      const c = byId.get(id);
      if (!c) return;
      const w = world(e);
      gesture.current = { kind: "drag", id, dx: w.x - c.x, dy: w.y - c.y };
      p.onSelect({ kind: "comp", id });
    } else if (wireEl) {
      p.onSelect({ kind: "wire", id: wireEl.getAttribute("data-wire") ?? "" });
      return;
    } else {
      const v = viewRef.current;
      gesture.current = { kind: "pan", sx: e.clientX, sy: e.clientY, ox: v.x, oy: v.y, moved: false };
    }
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onMoveEv = (e: React.PointerEvent<SVGSVGElement>) => {
    if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, local(e));
    if (p.pending) setCursor(world(e));
    const g = gesture.current;
    if (!g) return;
    if (g.kind === "pinch") {
      const [a, b] = [...pointers.current.values()];
      if (!a || !b) return;
      const dist = Math.hypot(a.x - b.x, a.y - b.y);
      if (g.dist > 0) zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, viewRef.current.z * (dist / g.dist));
      g.dist = dist;
    } else if (g.kind === "pan") {
      const dx = e.clientX - g.sx;
      const dy = e.clientY - g.sy;
      if (Math.hypot(dx, dy) > 4) g.moved = true;
      if (g.moved) touched.current = true;
      if (g.moved) setView((v) => ({ ...v, x: g.ox + dx, y: g.oy + dy }));
    } else {
      const w = world(e);
      const c = byId.get(g.id);
      if (!c) return;
      const d = DEFS[c.type];
      p.onMove(g.id, clamp(snap(w.x - g.dx), 0, WORLD_W - d.w), clamp(snap(w.y - g.dy), 0, WORLD_H - d.h));
    }
  };

  const onUp = (e: React.PointerEvent<SVGSVGElement>) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    gesture.current = null;
    if (g?.kind === "pan" && !g.moved) p.onBackground(world(e));
  };

  const center = () => {
    const r = ref.current?.getBoundingClientRect();
    return { x: (r?.width ?? 0) / 2, y: (r?.height ?? 0) / 2 };
  };

  const pendingPts = useMemo(() => {
    if (!p.pending) return null;
    const c = byId.get(p.pending.from.comp);
    const t = c ? DEFS[c.type].terminals.find((x) => x.id === p.pending?.from.term) : undefined;
    if (!c || !t) return null;
    return [{ x: c.x + t.x, y: c.y + t.y }, ...p.pending.points, ...(cursor ? [cursor] : [])];
  }, [p.pending, cursor, byId]);

  const warnWires = useMemo(
    () => new Set(p.sim.warnings.filter((w) => w.level === "erro" && w.wireId).map((w) => w.wireId)),
    [p.sim.warnings],
  );

  return (
    <div ref={ref} className="relative h-full w-full touch-none overflow-hidden bg-canvas select-none">
      <svg
        className="h-full w-full"
        role="application"
        aria-label="Área de montagem do circuito"
        style={{ cursor: p.pending ? "crosshair" : "grab", opacity: ready ? 1 : 0 }}
        onPointerDown={onDown}
        onPointerMove={onMoveEv}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onContextMenu={(e) => e.preventDefault()}
      >
        <defs>
          <radialGradient id="glow-inc">
            <stop offset="0" stopColor="#ffd27a" stopOpacity={0.95} />
            <stop offset="0.45" stopColor="#ffb648" stopOpacity={0.45} />
            <stop offset="1" stopColor="#ffb648" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="glow-hal">
            <stop offset="0" stopColor="#fff3c4" stopOpacity={0.95} />
            <stop offset="0.45" stopColor="#ffe08a" stopOpacity={0.45} />
            <stop offset="1" stopColor="#ffe08a" stopOpacity={0} />
          </radialGradient>
          <radialGradient id="glow-led">
            <stop offset="0" stopColor="#ffffff" stopOpacity={0.98} />
            <stop offset="0.45" stopColor="#dff0ff" stopOpacity={0.5} />
            <stop offset="1" stopColor="#dff0ff" stopOpacity={0} />
          </radialGradient>
        </defs>
        <g transform={`translate(${view.x} ${view.y}) scale(${view.z})`}>
          <Room />

          {p.comps.map((c) => {
            const d = DEFS[c.type];
            const sel = p.selection?.kind === "comp" && p.selection.id === c.id;
            return (
              <g key={c.id} data-comp={c.id} data-testid={`comp-${c.id}`} transform={`translate(${c.x} ${c.y})`} style={{ cursor: "move" }}>
                {sel && (
                  <rect x={-8} y={-8} width={d.w + 16} height={d.h + 16} rx={12} fill="none" stroke="#ffb400" strokeWidth={4} strokeDasharray="10 6" />
                )}
                <CompArt comp={c} reading={p.sim.comps[c.id] ?? null} onAction={(a) => p.onAction(c.id, a)} />
                <text x={d.w / 2} y={d.h + 17} textAnchor="middle" fontSize={13} fontWeight={700} fill="#4b4638" style={{ pointerEvents: "none" }}>
                  {caption(c)}
                </text>
              </g>
            );
          })}

          {p.wires.map((w) => {
            const pts = wirePoints(w, byId);
            if (pts.length < 2) return null;
            const d = roundedPath(pts);
            const col = colorOf(w.color);
            const width = gaugeOf(w.gauge).width;
            const r = p.sim.wires[w.id];
            const sel = p.selection?.kind === "wire" && p.selection.id === w.id;
            const hot = warnWires.has(w.id);
            return (
              <g key={w.id} data-wire={w.id} data-testid={`wire-${w.id}`} style={{ cursor: "pointer" }} fill="none" strokeLinecap="round" strokeLinejoin="round">
                {(sel || hot) && <path d={d} stroke={hot ? "#ff3b30" : "#ffb400"} strokeWidth={width + 10} strokeOpacity={0.55} />}
                <path d={d} stroke="#000" strokeOpacity={0.35} strokeWidth={width + 2.5} />
                <path d={d} stroke={col.hex} strokeWidth={width} />
                {w.color === "verde_amarelo" && <path d={d} stroke="#f2d21f" strokeWidth={width} strokeDasharray="12 12" strokeLinecap="butt" />}
                <path d={d} stroke="#fff" strokeOpacity={0.25} strokeWidth={Math.max(1, width / 4)} />
                {r && r.i > 0.001 && <path d={d} className="wire-flow" stroke="#fff" strokeOpacity={0.9} strokeWidth={Math.max(2, width / 2.2)} />}
                <path d={d} stroke="transparent" strokeWidth={width + 14} />
              </g>
            );
          })}

          {pendingPts && p.pending && (
            <path
              d={roundedPath(pendingPts)}
              fill="none"
              stroke={colorOf(p.pending.color).hex}
              strokeWidth={gaugeOf(p.pending.gauge).width}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray="10 8"
              opacity={0.85}
              style={{ pointerEvents: "none" }}
            />
          )}

          {p.comps.map((c) => {
            const d = DEFS[c.type];
            return d.terminals.map((t) => {
              const start = p.pending?.from.comp === c.id && p.pending.from.term === t.id;
              const probe = p.probes.findIndex((q) => q.comp === c.id && q.term === t.id);
              const top = t.y < d.h / 2;
              return (
                <g
                  key={`${c.id}:${t.id}`}
                  data-term
                  data-testid={`term-${c.id}-${t.id}`}
                  role="button"
                  aria-label={`Terminal ${t.label || t.id} de ${d.label}`}
                  transform={`translate(${c.x + t.x} ${c.y + t.y})`}
                  style={{ cursor: "crosshair" }}
                  onClick={() => p.onTerminal({ comp: c.id, term: t.id })}
                >
                  {(start || p.pending) && (
                    <circle r={start ? 15 : 12} fill="none" stroke={start ? "#ffb400" : "#ffffff"} strokeWidth={start ? 4 : 2} strokeOpacity={start ? 1 : 0.7} />
                  )}
                  {probe >= 0 && <circle r={15} fill="none" stroke={probe === 0 ? "#ff3b30" : "#111"} strokeWidth={5} />}
                  <circle r={7.5} fill="#d9b24a" stroke="#6f5713" strokeWidth={1.5} />
                  <path d="M-4.5 -2.5 L4.5 2.5" stroke="#6f5713" strokeWidth={2} strokeLinecap="round" />
                  {t.label && (
                    <text y={top ? 21 : -12} textAnchor="middle" fontSize={10} fontWeight={800} fill={c.type === "fonte" ? "#e8e8e8" : "#4a4c50"} style={{ pointerEvents: "none" }}>
                      {t.label}
                    </text>
                  )}
                  <circle r={14} fill="transparent" />
                </g>
              );
            });
          })}
        </g>
      </svg>

      <div className="absolute right-3 bottom-3 flex gap-1 rounded-lg border border-border bg-card p-1 shadow-lg">
        <button type="button" aria-label="Afastar" className="rounded-md p-2 hover:bg-accent" onClick={() => { const c = center(); zoomAt(c.x, c.y, view.z / 1.25); }}>
          <Minus className="size-4" />
        </button>
        <button type="button" aria-label="Aproximar" className="rounded-md p-2 hover:bg-accent" onClick={() => { const c = center(); zoomAt(c.x, c.y, view.z * 1.25); }}>
          <Plus className="size-4" />
        </button>
        <button type="button" aria-label="Ver tudo" className="rounded-md p-2 hover:bg-accent" onClick={() => { touched.current = false; fit(); }}>
          <Maximize className="size-4" />
        </button>
      </div>
    </div>
  );
}
