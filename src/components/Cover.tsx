import type { CSSProperties, ReactNode } from "react";

/**
 * Cover art for each project, drawn in code from what the project does: uddhar's rescue map,
 * khichuri's tagged words, jukto's conjunct checks and so on. Colours come from the theme, so
 * the covers follow light and dark mode. Decorative: the card's text says the same things.
 */
export default function Cover({ slug, className = "" }: { slug: string; className?: string }) {
  const art = COVERS[slug];
  if (!art) return null;
  return (
    <svg viewBox="0 0 480 270" className={className} aria-hidden="true" focusable="false" role="presentation">
      {art()}
    </svg>
  );
}

export const hasCover = (slug: string) => slug in COVERS;

/** Small deterministic random numbers, so every build draws the same cover. */
function seeded(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1_103_515_245 + 12_345) % 2_147_483_648;
    return x / 2_147_483_648;
  };
}

/** Full class names, so Tailwind finds them in the source. */
const TONE = {
  green: { soft: "fill-green", strong: "fill-green" },
  accent: { soft: "fill-accent", strong: "fill-accent" },
  blue: { soft: "fill-blue", strong: "fill-blue" },
  red: { soft: "fill-red", strong: "fill-red" },
} as const;
type Tone = keyof typeof TONE;

const cell = (i: number): CSSProperties => ({ "--i": i }) as CSSProperties;
const line = (len: number): CSSProperties => ({ "--len": len }) as CSSProperties;

function Label({ x, y, children, anchor = "start", className = "fill-muted", fillOpacity }: {
  x: number;
  y: number;
  children: ReactNode;
  anchor?: "start" | "middle" | "end";
  className?: string;
  fillOpacity?: number;
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} className={`font-mono text-[11px] ${className}`} fillOpacity={fillOpacity}>
      {children}
    </text>
  );
}

function Uddhar() {
  const cols = 32;
  const rows = 10;
  const size = 11;
  const gap = 3;
  const x0 = (480 - cols * (size + gap) + gap) / 2;
  const y0 = 58;
  const rand = seeded(7);
  const cells = [];
  for (let i = 0; i < cols * rows; i++) {
    const r = rand();
    let [tone, opacity] = ["fill-green", 0.75];
    if ((i >= 118 && i < 141) || r < 0.03) [tone, opacity] = ["fill-red", 1];
    else if (i > 290 && r < 0.55) [tone, opacity] = ["fill-muted", 0.25];
    cells.push(
      <g key={i} className="cover-cell" style={cell(i)}>
        <rect
          className={tone}
          fillOpacity={opacity}
          x={x0 + (i % cols) * (size + gap)}
          y={y0 + Math.floor(i / cols) * (size + gap)}
          width={size}
          height={size}
          rx={2}
        />
      </g>,
    );
  }
  return (
    <>
      <Label x={x0} y={40}>card.map</Label>
      <Label x={480 - x0} y={40} anchor="end" className="fill-accent">
        95.1% rescued · 99% of it in 1 m 43 s
      </Label>
      {cells}
      <g transform={`translate(${x0} 228)`}>
        <rect width={10} height={10} rx={2} className="fill-green" fillOpacity={0.75} />
        <Label x={16} y={9}>read</Label>
        <rect x={70} width={10} height={10} rx={2} className="fill-red" />
        <Label x={86} y={9}>unreadable</Label>
        <rect x={180} width={10} height={10} rx={2} className="fill-muted" fillOpacity={0.25} />
        <Label x={196} y={9}>not tried yet</Label>
      </g>
    </>
  );
}

function Chip({ x, y, text, tone }: { x: number; y: number; text: string; tone: "bn" | "rom" | "en" }) {
  const width = text.length * 10.5 + 22;
  const colour = TONE[({ bn: "green", rom: "accent", en: "blue" } as const)[tone]];
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width={width} height={34} rx={8} className={colour.soft} fillOpacity={0.15} />
      <text x={width / 2} y={23} textAnchor="middle" className={`${colour.strong} text-[17px] font-medium`}>
        {text}
      </text>
    </g>
  );
}

function Khichuri() {
  const words: [string, "rom" | "en"][] = [["ami", "rom"], ["office", "en"], ["e", "rom"], ["jabo", "rom"]];
  let x = 72;
  const chips = words.map(([w, tone]) => {
    const chip = <Chip key={w} x={x} y={44} text={w} tone={tone} />;
    x += w.length * 10.5 + 34;
    return chip;
  });
  const sounds = ["a", "m", "i", "·", "o", "f", "i", "s", "·", "e", "·", "j", "a", "b", "o"];
  return (
    <>
      {chips}
      <path d="M240 90 v34" className="stroke-border" strokeWidth={2} />
      <path d="M233 118 l7 9 l7 -9" className="fill-none stroke-border" strokeWidth={2} />
      <text x={240} y={172} textAnchor="middle" className="font-bangla text-[34px]" lang="bn">
        <tspan className="fill-green">আমি</tspan> <tspan className="fill-blue">office</tspan>{" "}
        <tspan className="fill-green">এ যাবো</tspan>
      </text>
      <g transform="translate(76 202)">
        {sounds.map((s, i) =>
          s === "·" ? (
            <circle key={i} cx={i * 22 + 9} cy={13} r={2} className="fill-muted" />
          ) : (
            <g key={i} className="cover-cell" style={cell(i * 3)}>
              <rect x={i * 22} width={18} height={26} rx={4} className="fill-surface stroke-border" />
              <text x={i * 22 + 9} y={18} textAnchor="middle" className="fill-text font-mono text-[12px]">
                {s}
              </text>
            </g>
          ),
        )}
      </g>
      <Label x={240} y={258} anchor="middle">language · Bangla script · sound</Label>
    </>
  );
}

function Jukto() {
  const rand = seeded(11);
  const cells = [];
  for (let r = 0; r < 7; r++) {
    for (let c = 0; c < 9; c++) {
      const p = rand();
      const [tone, opacity] =
        p < 0.02 + r * 0.03 ? ["fill-red", 1] : p < 0.05 + r * 0.05 ? ["fill-accent", 0.7] : ["fill-green", 0.7];
      cells.push(
        <g key={`${r}-${c}`} className="cover-cell" style={cell(r * 9 + c)}>
          <rect className={tone} fillOpacity={opacity} x={238 + c * 23} y={52 + r * 23} width={19} height={19} rx={4} />
        </g>,
      );
    }
  }
  return (
    <>
      <text x={118} y={176} textAnchor="middle" className="fill-text font-bangla text-[124px]" lang="bn">
        ক্ষ
      </text>
      <Label x={118} y={230} anchor="middle">1 of 335 conjuncts</Label>
      {cells}
      <Label x={238} y={40}>14 fonts × conjuncts</Label>
      <Label x={238} y={234}>renders · half form · broken</Label>
    </>
  );
}

function HyperCopy() {
  const fast = "M40 222 C 52 96, 66 84, 84 86 L 150 82 C 156 82, 158 160, 160 222";
  const slow = "M40 222 C 60 176, 82 170, 104 172 L 428 168 C 434 168, 437 200, 440 222";
  return (
    <>
      <path d="M40 222 H452" className="stroke-border" strokeWidth={1.5} />
      <path d={`${fast} Z`} className="fill-accent" fillOpacity={0.12} />
      <g style={line(560)}><path d={slow} className="cover-draw fill-none stroke-muted" strokeWidth={2.5} /></g>
      <g style={line(420)}><path d={fast} className="cover-draw fill-none stroke-accent" strokeWidth={3} /></g>
      <Label x={168} y={78} className="fill-accent">HyperCopy · 106 s</Label>
      <Label x={440} y={158} anchor="end">Explorer · 362 s</Label>
      <Label x={40} y={244}>160,998 files · 23.96 GB</Label>
      <Label x={452} y={244} anchor="end">time →</Label>
      <text x={300} y={112} textAnchor="middle" className="fill-accent font-mono text-[44px] font-medium">
        3.4×
      </text>
    </>
  );
}

function BanglaGuard() {
  const rows: [string, Tone, number][] = [
    ["Not abusive", "green", 0.72],
    ["Political", "accent", 0.55],
    ["Individual", "red", 0.64],
  ];
  return (
    <>
      {rows.map(([label, colour, w], i) => (
        <g key={label} transform={`translate(40 ${34 + i * 58})`} className="cover-cell" style={cell(i * 12)}>
          <rect width={400} height={46} rx={10} className="fill-surface stroke-border" />
          <rect x={16} y={14} width={230 * w} height={7} rx={3.5} className="fill-muted" fillOpacity={0.35} />
          <rect x={16} y={27} width={170 * w} height={7} rx={3.5} className="fill-muted" fillOpacity={0.2} />
          <rect x={282} y={11} width={104} height={24} rx={12} className={TONE[colour].soft} fillOpacity={0.15} />
          <text x={334} y={27} textAnchor="middle" className={`${TONE[colour].strong} text-[12px] font-medium`}>
            {label}
          </text>
        </g>
      ))}
      <rect x={40} y={218} width={400} height={8} rx={4} className="fill-border" />
      <rect x={40} y={218} width={292} height={8} rx={4} className="fill-accent" />
      <Label x={40} y={250}>107,417 comments · 3 annotators</Label>
      <Label x={440} y={250} anchor="end">labelled 73%</Label>
    </>
  );
}

function Advising() {
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu"];
  const blocks: [number, number, string][] = [
    [0, 0, "CSE370"],
    [2, 0, "CSE370"],
    [1, 1, "MAT215"],
    [3, 1, "MAT215"],
    [0, 2, "CSE321"],
    [4, 3, "ENG101"],
  ];
  return (
    <>
      {days.map((d, i) => (
        <Label key={d} x={86 + i * 78} y={42} anchor="middle">
          {d}
        </Label>
      ))}
      {[0, 1, 2, 3].map((r) =>
        days.map((_, c) => (
          <rect
            key={`${r}${c}`}
            x={50 + c * 78}
            y={54 + r * 44}
            width={72}
            height={38}
            rx={6}
            className="fill-none stroke-border"
          />
        )),
      )}
      {blocks.map(([c, r, code], i) => (
        <g key={i} className="cover-cell" style={cell(i * 10)}>
          <rect x={52 + c * 78} y={56 + r * 44} width={68} height={34} rx={5} className="fill-accent" fillOpacity={0.18} />
          <text x={86 + c * 78} y={78 + r * 44} textAnchor="middle" className="fill-accent font-mono text-[11px]">
            {code}
          </text>
        </g>
      ))}
      <rect x={208} y={188} width={68} height={34} rx={5} className="fill-red stroke-red" fillOpacity={0.12} strokeWidth={1.5} />
      <text x={242} y={210} textAnchor="middle" className="fill-red font-mono text-[11px]">
        clash
      </text>
      <Label x={50} y={252}>prerequisites · time clashes · seats taken in one statement</Label>
    </>
  );
}

function StartSmart() {
  return (
    <>
      <path d="M50 226 H450 M50 226 V36" className="stroke-border" strokeWidth={1.5} />
      <path d="M50 160 L170 120 L50 226 Z" className="fill-red" fillOpacity={0.1} />
      <path d="M170 120 L440 30 L440 66 Z" className="fill-green" fillOpacity={0.12} />
      <path d="M50 160 H440" className="stroke-muted" strokeOpacity={0.6} strokeWidth={1.5} strokeDasharray="5 5" />
      <g style={line(420)}><path d="M50 160 L440 66" className="cover-draw fill-none stroke-muted" strokeWidth={2.5} /></g>
      <g style={line(450)}><path d="M50 226 L440 30" className="cover-draw fill-none stroke-accent" strokeWidth={3} /></g>
      <circle cx={170} cy={120} r={6} className="fill-accent" />
      <Label x={182} y={110} className="fill-accent">break-even</Label>
      <Label x={440} y={24} anchor="end">revenue</Label>
      <Label x={440} y={86} anchor="end">total cost</Label>
      <Label x={56} y={152}>fixed cost</Label>
      <Label x={50} y={252}>budget · break-even · risk · SWOT · roadmap · plan export</Label>
    </>
  );
}

function RoadLedger() {
  const days = [
    [62, 18],
    [44, 22],
    [70, 16],
    [38, 30],
    [80, 20],
    [56, 14],
    [74, 24],
  ];
  return (
    <>
      <g style={line(200)}><path d="M58 196 C 90 120, 120 160, 150 84" className="cover-draw fill-none stroke-accent" strokeWidth={2.5} /></g>
      <circle cx={58} cy={196} r={6} className="fill-accent" />
      <circle cx={150} cy={84} r={6} className="fill-green" />
      <Label x={58} y={222} anchor="middle">Uttara</Label>
      <Label x={150} y={70} anchor="middle">Gazipur</Label>
      <rect x={196} y={18} width={150} height={236} rx={22} className="fill-surface stroke-border" strokeWidth={2} />
      <text x={214} y={50} className="fill-text text-[13px] font-medium">
        Noah · MPV
      </text>
      <Label x={214} y={66}>this week</Label>
      {days.map(([earn, spend], i) => (
        <g key={i} className="cover-cell" style={cell(i * 8)}>
          <rect x={216 + i * 17} y={176 - earn} width={7} height={earn} rx={2} className="fill-green" fillOpacity={0.75} />
          <rect x={224 + i * 17} y={176 - spend} width={5} height={spend} rx={2} className="fill-red" fillOpacity={0.7} />
        </g>
      ))}
      <path d="M212 178 H330" className="stroke-border" />
      <text x={214} y={212} className="fill-green font-mono text-[20px] font-medium">
        +৳3,800
      </text>
      <Label x={214} y={230}>net today</Label>
      <Label x={378} y={120}>offline</Label>
      <Label x={378} y={138}>no server</Label>
      <Label x={378} y={156}>backup</Label>
    </>
  );
}

function Nishipoddo() {
  const petals = Array.from({ length: 8 }, (_, i) => i * 22.5 - 78.75);
  return (
    <>
      <rect width={480} height={270} className="fill-text" />
      <circle cx={392} cy={62} r={26} className="fill-accent" fillOpacity={0.8} />
      <circle cx={404} cy={54} r={24} className="fill-text" />
      {[0, 1, 2, 3].map((i) => (
        <g key={i} className="cover-cell" style={cell(i * 14)}>
          <circle cx={240} cy={182} r={58 + i * 22} className="fill-none stroke-accent" strokeOpacity={0.35 - i * 0.08} />
        </g>
      ))}
      {petals.map((angle, i) => (
        <ellipse
          key={i}
          cx={240}
          cy={150}
          rx={13}
          ry={40}
          transform={`rotate(${angle} 240 186)`}
          className="fill-accent-soft stroke-accent" fillOpacity={0.9}
          strokeWidth={1}
        />
      ))}
      <ellipse cx={240} cy={188} rx={70} ry={12} className="fill-green" fillOpacity={0.6} />
      <text x={36} y={236} className="fill-accent font-bangla text-[22px]" lang="bn">
        নিশিপদ্ম
      </text>
      <Label x={36} y={254} className="fill-bg" fillOpacity={0.7}>13 scenes · music-reactive</Label>
    </>
  );
}

const COVERS: Record<string, () => ReactNode> = {
  uddhar: Uddhar,
  khichuri: Khichuri,
  jukto: Jukto,
  hypercopy: HyperCopy,
  banglaguard: BanglaGuard,
  "advising-system": Advising,
  startsmart: StartSmart,
  roadledger: RoadLedger,
  nishipoddo: Nishipoddo,
};
