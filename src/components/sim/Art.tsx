// Desenhos realistas dos componentes (as cores aqui representam os objetos físicos).
import type { ReactNode } from "react";
import { DEFS, type Comp } from "@/sim/model";
import type { CompReading } from "@/sim/solver";

type Act = ((action: string) => void) | null;

function Tog(props: { label: string; action: string; onAction: Act; children: ReactNode }) {
  const fire = () => props.onAction?.(props.action);
  return (
    <g
      data-toggle
      role="button"
      aria-label={props.label}
      tabIndex={0}
      style={{ cursor: "pointer" }}
      onClick={fire}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          fire();
        }
      }}
    >
      {props.children}
    </g>
  );
}

function DinBody({ w, children }: { w: number; children: ReactNode }) {
  return (
    <g>
      <rect x={0} y={0} width={w} height={130} rx={5} fill="#f3f3ee" stroke="#a9aaa3" strokeWidth={1.5} />
      <rect x={3} y={3} width={w - 6} height={24} rx={3} fill="#d6d7cf" />
      <rect x={3} y={103} width={w - 6} height={24} rx={3} fill="#d6d7cf" />
      <rect x={0} y={34} width={w} height={62} fill="#fbfbf8" stroke="#c9cac2" strokeWidth={1} />
      {children}
    </g>
  );
}

function Handle(props: { x: number; w: number; on: boolean; tripped: boolean; label: string; onAction: Act }) {
  const y = props.on ? 44 : props.tripped ? 56 : 64;
  return (
    <Tog label={props.label} action="toggle" onAction={props.onAction}>
      <rect x={props.x} y={40} width={props.w} height={44} rx={3} fill="#26282b" />
      <rect
        x={props.x + 2}
        y={y}
        width={props.w - 4}
        height={16}
        rx={2}
        fill={props.tripped ? "#f08a24" : props.on ? "#2f7fe0" : "#55595f"}
        stroke="#111"
        strokeWidth={0.8}
      />
      <rect x={props.x + props.w + 3} y={56} width={7} height={10} rx={1.5} fill={props.on ? "#d33" : "#2ea44f"} />
    </Tog>
  );
}

function Plate({ children }: { children: ReactNode }) {
  return (
    <g>
      <rect x={0} y={0} width={84} height={124} rx={9} fill="#fafaf6" stroke="#bfc0b8" strokeWidth={1.5} />
      <rect x={5} y={5} width={74} height={114} rx={6} fill="none" stroke="#e3e3dc" strokeWidth={1.5} />
      {children}
    </g>
  );
}

function Rocker(props: { x: number; w: number; down: boolean; label: string; action: string; onAction: Act }) {
  const { x, w, down } = props;
  return (
    <Tog label={props.label} action={props.action} onAction={props.onAction}>
      <rect x={x} y={32} width={w} height={60} rx={4} fill="#ecece6" stroke="#aeb0a8" strokeWidth={1.2} />
      <rect x={x + 1.5} y={down ? 62 : 33.5} width={w - 3} height={28.5} rx={3} fill="#cfd0c8" />
      <rect x={x + 1.5} y={down ? 33.5 : 62} width={w - 3} height={28.5} rx={3} fill="#ffffff" />
      <rect x={x + w / 2 - 4} y={down ? 40 : 82} width={8} height={2.5} rx={1} fill={down ? "#e23b2e" : "#b5b6ae"} />
    </Tog>
  );
}

function Lamp({ comp, reading }: { comp: Comp; reading: CompReading | null }) {
  const b = comp.burned || !reading || comp.power <= 0 ? 0 : Math.min(reading.p / comp.power, 1.25);
  const lit = b > 0.02;
  const kind = comp.type;
  const glow = kind === "lamp_led" ? "url(#glow-led)" : kind === "lamp_hal" ? "url(#glow-hal)" : "url(#glow-inc)";
  const hot = kind === "lamp_led" ? "#f4faff" : kind === "lamp_hal" ? "#fff6d8" : "#ffd98a";
  return (
    <g>
      {lit && <circle cx={45} cy={96} r={40 + 60 * Math.min(b, 1)} fill={glow} opacity={Math.min(b, 1)} />}
      <rect x={12} y={0} width={66} height={26} rx={5} fill="#f6f6f2" stroke="#b9bab2" strokeWidth={1.5} />
      <rect x={34} y={26} width={22} height={10} fill="#2c2d30" />
      <rect x={35} y={36} width={20} height={16} rx={2} fill="#b9b39a" stroke="#7d7862" strokeWidth={1} />
      <path d="M35 40h20M35 44h20M35 48h20" stroke="#7d7862" strokeWidth={1} />
      {kind === "lamp_inc" && (
        <g>
          <path
            d="M37 52 C37 62 17 72 17 94 A28 28 0 0 0 73 94 C73 72 53 62 53 52 Z"
            fill={lit ? hot : comp.burned ? "#5b5a55" : "#eef3f4"}
            fillOpacity={lit ? 0.55 + 0.4 * Math.min(b, 1) : comp.burned ? 0.75 : 0.55}
            stroke="#9aa3a6"
            strokeWidth={1.5}
          />
          <path d="M41 54 L41 82 M49 54 L49 82" stroke="#8b8f92" strokeWidth={1.2} />
          <path
            d={comp.burned ? "M41 82 l3 -4 l3 4 M51 82 l-2 -3" : "M41 82 l2 -5 l2 5 l2 -5 l2 5"}
            fill="none"
            stroke={lit ? "#fff" : "#6c6f72"}
            strokeWidth={lit ? 2.2 : 1.2}
          />
        </g>
      )}
      {kind === "lamp_hal" && (
        <g>
          <path
            d="M36 52 L36 62 C28 68 25 78 25 90 A20 20 0 0 0 65 90 C65 78 62 68 54 62 L54 52 Z"
            fill={lit ? hot : comp.burned ? "#5b5a55" : "#f0f4f5"}
            fillOpacity={lit ? 0.5 + 0.45 * Math.min(b, 1) : comp.burned ? 0.75 : 0.5}
            stroke="#9aa3a6"
            strokeWidth={1.5}
          />
          <rect
            x={39}
            y={62}
            width={12}
            height={30}
            rx={6}
            fill={lit ? "#ffffff" : "#dfe6e8"}
            fillOpacity={0.85}
            stroke="#8b9498"
            strokeWidth={1}
          />
          <path d="M45 66 V88" stroke={lit ? "#ffb300" : "#6c6f72"} strokeWidth={lit ? 2.4 : 1.2} />
        </g>
      )}
      {kind === "lamp_led" && (
        <g>
          <path d="M35 52 H55 L62 80 H28 Z" fill="#f2f2ee" stroke="#b5b6ae" strokeWidth={1.2} />
          <path d="M33 60 H57 M31 68 H59 M29 76 H61" stroke="#cfd0c8" strokeWidth={1} />
          <path
            d="M28 80 H62 V86 A17 22 0 0 1 28 86 Z"
            fill={lit ? hot : comp.burned ? "#6b6a66" : "#fbfbf9"}
            stroke="#b5b6ae"
            strokeWidth={1.2}
          />
        </g>
      )}
      {comp.burned && (
        <path d="M33 80 L57 104 M57 80 L33 104" stroke="#e23b2e" strokeWidth={4} strokeLinecap="round" />
      )}
    </g>
  );
}

export function CompArt({ comp, reading, onAction }: { comp: Comp; reading: CompReading | null; onAction: Act }) {
  const d = DEFS[comp.type];
  const live = (reading?.i ?? 0) > 0.001;
  switch (comp.type) {
    case "fonte":
      return (
        <g>
          <rect x={0} y={0} width={200} height={110} rx={8} fill="#3d434b" stroke="#22262b" strokeWidth={2} />
          <rect x={10} y={10} width={112} height={50} rx={4} fill="#0d2417" stroke="#0a0a0a" strokeWidth={1.5} />
          <text x={66} y={32} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={17} fontWeight={700} fill={comp.on ? "#7dffa6" : "#2d5a3d"}>
            {comp.on ? `${Math.round(reading?.v ?? comp.volt)} V` : "— V"}
          </text>
          <text x={66} y={51} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={12} fill={comp.on ? "#7dffa6" : "#2d5a3d"}>
            {comp.on ? `${(reading?.i ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} A · 60 Hz` : "desligada"}
          </text>
          <Tog label="Chave geral" action="toggle" onAction={onAction}>
            <rect x={134} y={10} width={54} height={50} rx={5} fill="#22262b" />
            <rect x={139} y={comp.on ? 14 : 36} width={44} height={20} rx={3} fill={comp.on ? "#2ea44f" : "#d33"} />
            <text x={161} y={comp.on ? 28 : 50} textAnchor="middle" fontSize={10} fontWeight={800} fill="#fff">
              {comp.on ? "LIGADA" : "DESL."}
            </text>
          </Tog>
          <rect x={8} y={74} width={184} height={32} rx={4} fill="#2b3036" />
        </g>
      );
    case "barra_n":
    case "barra_pe": {
      const base = comp.type === "barra_n" ? "#3aa3ea" : "#1f9d4a";
      return (
        <g>
          <rect x={0} y={0} width={180} height={36} rx={5} fill={base} stroke="#1b1b1b" strokeOpacity={0.35} strokeWidth={1.5} />
          <rect x={8} y={8} width={164} height={20} rx={3} fill="#d9b24a" stroke="#8a6c1c" strokeWidth={1} />
        </g>
      );
    }
    case "disj1":
      return (
        <DinBody w={54}>
          <Handle x={15} w={20} on={comp.on} tripped={comp.tripped} label={`Alavanca do disjuntor C${comp.rating}`} onAction={onAction} />
          <text x={27} y={95} textAnchor="middle" fontSize={11} fontWeight={800} fill="#22262b">
            C{comp.rating}
          </text>
        </DinBody>
      );
    case "disj2":
      return (
        <DinBody w={90}>
          <path d="M45 3 V127" stroke="#c9cac2" strokeWidth={1} />
          <Handle x={25} w={36} on={comp.on} tripped={comp.tripped} label={`Alavanca do disjuntor bipolar C${comp.rating}`} onAction={onAction} />
          <text x={45} y={95} textAnchor="middle" fontSize={11} fontWeight={800} fill="#22262b">
            C{comp.rating} · 2P
          </text>
        </DinBody>
      );
    case "dr":
      return (
        <DinBody w={90}>
          <Handle x={12} w={30} on={comp.on} tripped={comp.tripped} label="Alavanca do DR" onAction={onAction} />
          <Tog label="Botão de teste do DR" action="test" onAction={onAction}>
            <rect x={60} y={42} width={22} height={18} rx={3} fill="#f2c318" stroke="#8a6c1c" strokeWidth={1} />
            <text x={71} y={55} textAnchor="middle" fontSize={11} fontWeight={800} fill="#3a2d00">
              T
            </text>
          </Tog>
          <text x={71} y={76} textAnchor="middle" fontSize={9} fontWeight={700} fill="#22262b">
            30 mA
          </text>
          <text x={45} y={95} textAnchor="middle" fontSize={11} fontWeight={800} fill="#22262b">
            DR {comp.rating} A
          </text>
        </DinBody>
      );
    case "dps":
      return (
        <DinBody w={54}>
          <rect x={12} y={40} width={30} height={34} rx={3} fill="#e9e9e3" stroke="#b5b6ae" strokeWidth={1} />
          <rect x={19} y={46} width={16} height={10} rx={2} fill={(reading?.v ?? 0) > 10 ? "#2ea44f" : "#9a9b94"} />
          <path d="M29 59 l-6 7 h5 l-3 7" fill="none" stroke="#e08a00" strokeWidth={1.8} strokeLinejoin="round" />
          <text x={27} y={93} textAnchor="middle" fontSize={11} fontWeight={800} fill="#22262b">
            DPS
          </text>
        </DinBody>
      );
    case "lamp_inc":
    case "lamp_hal":
    case "lamp_led":
      return <Lamp comp={comp} reading={reading} />;
    case "int_simples":
      return (
        <Plate>
          <Rocker x={27} w={30} down={comp.on} label="Tecla do interruptor simples" action="toggle" onAction={onAction} />
        </Plate>
      );
    case "int_duplo":
      return (
        <Plate>
          <Rocker x={13} w={26} down={comp.on} label="Tecla 1 do interruptor duplo" action="toggle" onAction={onAction} />
          <Rocker x={45} w={26} down={comp.on2} label="Tecla 2 do interruptor duplo" action="toggle2" onAction={onAction} />
        </Plate>
      );
    case "int_paralelo":
      return (
        <Plate>
          <Rocker x={27} w={30} down={comp.pos === 1} label="Tecla do interruptor paralelo" action="pos" onAction={onAction} />
          <path d="M62 52 l6 5 l-6 5 M72 62 l-6 5 l6 5" fill="none" stroke="#9a9b94" strokeWidth={1.6} />
        </Plate>
      );
    case "int_inter":
      return (
        <Plate>
          <Rocker x={27} w={30} down={comp.pos === 1} label="Tecla do interruptor intermediário" action="pos" onAction={onAction} />
          <path d="M63 54 l10 16 M73 54 l-10 16" stroke="#9a9b94" strokeWidth={1.8} strokeLinecap="round" />
        </Plate>
      );
    case "sensor": {
      const working = (reading?.v ?? 0) >= comp.volt * 0.5;
      return (
        <Plate>
          {comp.on && <circle cx={42} cy={54} r={34} fill="#ff5a4d" opacity={0.18} />}
          <circle cx={42} cy={54} r={22} fill="#eeeee8" stroke="#aeb0a8" strokeWidth={1.4} />
          <path d="M22 54 A20 20 0 0 1 62 54 Z" fill="#ffffff" stroke="#c9cac2" strokeWidth={1} />
          <path d="M28 54 V42 M35 54 V37 M42 54 V35 M49 54 V37 M56 54 V42 M24 47 H60" stroke="#d6d7cf" strokeWidth={1} />
          <circle cx={42} cy={64} r={3.2} fill={!working ? "#9a9b94" : comp.on ? "#e23b2e" : "#2ea44f"} />
          <Tog label="Pessoa passando na frente do sensor" action="toggle" onAction={onAction}>
            <rect x={14} y={82} width={56} height={22} rx={11} fill={comp.on ? "#2f7fe0" : "#ecece6"} stroke={comp.on ? "#1c5fb5" : "#aeb0a8"} strokeWidth={1.2} />
            <g fill={comp.on ? "#ffffff" : "#8b8c85"} stroke={comp.on ? "#ffffff" : "#8b8c85"}>
              <circle cx={30} cy={88} r={2.6} stroke="none" />
              <path d="M30 91 V97 M30 93 L26 96 M30 93 L34 95 M30 97 L27 102 M30 97 L33 102" fill="none" strokeWidth={1.8} strokeLinecap="round" />
              <path d="M42 89 q5 4 0 8 M48 87 q8 6 0 12 M54 85 q11 8 0 16" fill="none" strokeWidth={1.5} strokeLinecap="round" opacity={comp.on ? 1 : 0.45} />
            </g>
          </Tog>
        </Plate>
      );
    }
    case "rele_foto": {
      const working = (reading?.v ?? 0) >= comp.volt * 0.5;
      return (
        <g>
          <rect x={0} y={0} width={84} height={124} rx={9} fill={comp.on ? "#1d2740" : "#bfe3fb"} stroke="#8f959c" strokeWidth={1.5} />
          <Tog label="Dia ou noite no relé fotoelétrico" action="toggle" onAction={onAction}>
            <rect x={6} y={6} width={72} height={26} rx={13} fill={comp.on ? "#0f1629" : "#ffffff"} fillOpacity={0.85} stroke={comp.on ? "#4a5a85" : "#8fc4ea"} strokeWidth={1.2} />
            {comp.on ? (
              <g>
                <path d="M30 11 a8.5 8.5 0 1 0 8 12 a7 7 0 0 1 -8 -12 Z" fill="#f4e7a1" />
                <path d="M52 13 v4 M50 15 h4 M62 21 v4 M60 23 h4" stroke="#f4e7a1" strokeWidth={1.4} strokeLinecap="round" />
              </g>
            ) : (
              <g>
                <circle cx={42} cy={19} r={5.5} fill="#f5b301" />
                <path d="M42 9 v2.5 M42 26.5 v2.5 M32 19 h2.5 M49.5 19 h2.5 M35 12 l1.8 1.8 M47.2 24.2 l1.8 1.8 M49 12 l-1.8 1.8 M36.8 24.2 l-1.8 1.8" stroke="#f5b301" strokeWidth={1.6} strokeLinecap="round" />
              </g>
            )}
          </Tog>
          <path d="M24 40 H60 L64 82 H20 Z" fill="#6f7780" stroke="#4b5158" strokeWidth={1.5} />
          <rect x={18} y={80} width={48} height={7} rx={2} fill="#4b5158" />
          <rect x={6} y={90} width={72} height={30} rx={6} fill="#f3f3ee" stroke="#a9aaa3" strokeWidth={1.2} />
          <path d="M28 40 A14 7 0 0 1 56 40 Z" fill="#8d959e" stroke="#4b5158" strokeWidth={1.2} />
          <rect x={31} y={47} width={22} height={16} rx={3} fill="#e8f4fb" stroke="#4b5158" strokeWidth={1.2} />
          <path d="M34 51 h16 M34 55 h16 M34 59 h16" stroke="#9fb3c0" strokeWidth={1} />
          <circle cx={42} cy={72} r={3.2} fill={!working ? "#3a3f45" : comp.on ? "#e23b2e" : "#2ea44f"} />
        </g>
      );
    }
    case "tomada": {
      const r = comp.rating >= 20 ? 4.6 : 3.6;
      return (
        <Plate>
          <path d="M24 46 H60 L70 62 L60 78 H24 L14 62 Z" fill="#eeeee8" stroke="#aeb0a8" strokeWidth={1.4} />
          {comp.power > 0 ? (
            <g>
              <path d="M56 62 C80 62 92 84 92 128" fill="none" stroke="#1c1c1e" strokeWidth={6} strokeLinecap="round" />
              <rect x={24} y={48} width={36} height={28} rx={8} fill="#2b2d31" stroke="#111" strokeWidth={1} />
              <circle cx={42} cy={62} r={4} fill={live ? "#39d98a" : "#55595f"} />
            </g>
          ) : (
            <g fill="#26282b">
              <circle cx={30} cy={60} r={r} />
              <circle cx={54} cy={60} r={r} />
              <circle cx={42} cy={66} r={r} />
            </g>
          )}
          <text x={42} y={96} textAnchor="middle" fontSize={9} fontWeight={700} fill="#8b8c85">
            {comp.rating} A
          </text>
        </Plate>
      );
    }
    case "chuveiro":
      return (
        <g>
          <rect x={10} y={0} width={100} height={26} rx={5} fill="#f6f6f2" stroke="#b9bab2" strokeWidth={1.5} />
          <rect x={52} y={26} width={16} height={22} fill="#dcdcd5" stroke="#b5b6ae" strokeWidth={1} />
          <path d="M22 48 H98 L108 82 H12 Z" fill="#fbfbf8" stroke="#b5b6ae" strokeWidth={1.5} />
          <rect x={12} y={82} width={96} height={8} rx={3} fill="#c9cac2" />
          <circle cx={60} cy={65} r={7} fill={live ? "#ff7a3d" : "#d6d7cf"} stroke="#9a9b94" strokeWidth={1} />
          {live && (
            <path
              d="M22 94 l-4 30 M36 94 l-2 32 M48 94 l-1 34 M60 94 v34 M72 94 l1 34 M84 94 l2 32 M98 94 l4 30"
              stroke="#5ab8f5"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeDasharray="6 5"
            />
          )}
        </g>
      );
    default:
      return <rect width={d.w} height={d.h} fill="#ccc" />;
  }
}
